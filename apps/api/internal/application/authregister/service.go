// Package authregister implements registration with a coach code (T-001.12):
// provision the athlete (JIT T-001.11 + UpsertUserIdentity T-001.10), validate
// coach_code against pending_invites or an authenticated coach, link
// coach_athlete_links, and accept the pending invite.
package authregister

import (
	"context"
	"fmt"
	"strings"

	apperrors "github.com/innotechlabs01/mr-training-api/internal/errors"

	domaininvite "github.com/innotechlabs01/mr-training-api/internal/domain/invite"
	domainuser "github.com/innotechlabs01/mr-training-api/internal/domain/user"
)

// Command is the input to RegisterWithCode.
//
// Identity fields (FirebaseUID, Email, EmailVerified, Provider, ProviderID)
// MUST come from a verified Firebase ID token; never from an untrusted
// request body. There is no athlete-id field: the athlete id is always
// derived from the token.
type Command struct {
	// FirebaseUID is the athlete's Firebase Auth UID (`sub`/`uid` claim).
	FirebaseUID string
	// Email is the athlete's email (`email` claim); must be verified.
	Email string
	// EmailVerified mirrors the verified `email_verified` claim; required.
	EmailVerified bool
	// DisplayName is the athlete's display name (non-security body field).
	DisplayName string
	// CoachCode is the coach invitation code to validate.
	CoachCode string
	// AuthenticatedCoachID is the token-derived caller user id; used only to
	// check whether the caller is an active coach. Never an athlete id source.
	AuthenticatedCoachID string
	// Provider is the optional Firebase sign-in provider; defaults to email.
	Provider string
	// ProviderID is the provider-specific account id from Firebase claims;
	// falls back to email.
	ProviderID string
}

// Result is the response payload of POST /api/v1/auth/register-with-code.
type Result struct {
	UserID         string  `json:"userId"`
	Role           string  `json:"role"`
	CoachID        *string `json:"coachId"`
	CoachCodeValid bool    `json:"coachCodeValid"`
}

// Service orchestrates registration-with-code. It depends only on domain ports.
type Service struct {
	users   domainuser.Repository
	invites domaininvite.Repository
}

// NewService creates a registration service with the given repositories.
func NewService(users domainuser.Repository, invites domaininvite.Repository) *Service {
	return &Service{users: users, invites: invites}
}

// NormalizeCoachCode trims surrounding whitespace and upper-cases the code.
func NormalizeCoachCode(code string) string {
	return strings.ToUpper(strings.TrimSpace(code))
}

// RegisterWithCode provisions the athlete, validates the coach code, and links
// athlete to coach. An invalid coach code never blocks registration; it is
// reported via CoachCodeValid=false and no link is created (invalid-code
// non-blocking is the only lenient path).
//
// Security F1: requires a verified token identity; email must be verified.
// Security F2: a pending invite is accepted only when its email matches the
// authenticated verified email; the athlete id linked is always the
// token-derived id, never caller-supplied.
func (s *Service) RegisterWithCode(ctx context.Context, cmd Command) (*Result, error) {
	firebaseUID := strings.TrimSpace(cmd.FirebaseUID)
	email := strings.TrimSpace(cmd.Email)
	displayName := strings.TrimSpace(cmd.DisplayName)
	coachCode := NormalizeCoachCode(cmd.CoachCode)

	if firebaseUID == "" {
		return nil, apperrors.BadRequest("firebase_uid is required")
	}
	if email == "" {
		return nil, apperrors.BadRequest("email is required")
	}
	if !cmd.EmailVerified {
		return nil, apperrors.Forbidden("email not verified")
	}

	provider := domainuser.ParseFirebaseProvider(cmd.Provider)

	// 1) Ensure users row + firebase_uid, reusing just-in-time provisioning
	//    (T-001.11). The users upsert runs before user_identities inserts.
	userID, role, err := s.users.ResolveFirebaseUser(ctx, domainuser.FirebaseProfile{
		FirebaseUID:   firebaseUID,
		Email:         email,
		Name:          displayName,
		EmailVerified: cmd.EmailVerified,
		Provider:      strings.TrimSpace(cmd.Provider),
		ProviderID:    strings.TrimSpace(cmd.ProviderID),
	})
	if err != nil {
		return nil, fmt.Errorf("provision user: %w", err)
	}

	// 2) Ensure user_identities row, reusing UpsertUserIdentity (T-001.10).
	//    provider_id falls back to email; validate() requires both non-empty.
	providerID := strings.TrimSpace(cmd.ProviderID)
	if providerID == "" {
		providerID = email
	}
	if err := s.users.UpsertUserIdentity(ctx, domainuser.UserIdentity{
		UserID:        userID,
		FirebaseUID:   firebaseUID,
		Provider:      provider,
		ProviderID:    providerID,
		Email:         email,
		EmailVerified: cmd.EmailVerified,
	}); err != nil {
		return nil, fmt.Errorf("upsert user identity: %w", err)
	}

	// 3) Ensure athlete profile: coach_athlete_links.athlete_id references
	//    athlete_profiles(id).
	if err := s.users.EnsureAthleteProfile(ctx, userID, email, displayName); err != nil {
		return nil, fmt.Errorf("ensure athlete profile: %w", err)
	}

	// 4) Validate coach_code: a pending, not-expired invite whose email
	//    matches the authenticated verified email, OR an authenticated coach.
	//    Then find the coach. An invalid code is non-blocking only.
	coachID, acceptedInviteID, valid, err := s.resolveCoach(ctx, coachCode, strings.TrimSpace(cmd.AuthenticatedCoachID), email)
	if err != nil {
		return nil, err
	}

	// 5) Link athlete to coach and accept the pending invite, atomically.
	//    F2: athlete id is always the token-derived id (never arbitrary).
	if valid {
		if err := s.invites.LinkAthleteToCoach(ctx, coachID, userID, acceptedInviteID); err != nil {
			return nil, fmt.Errorf("link athlete to coach: %w", err)
		}
	}

	result := &Result{
		UserID:         userID,
		Role:           role,
		CoachCodeValid: valid,
	}
	if valid {
		coachIDCopy := coachID
		result.CoachID = &coachIDCopy
	}
	return result, nil
}

// resolveCoach validates coachCode. It returns (coachID, acceptedInviteID,
// valid). acceptedInviteID is set only when a pending invite matched.
//
// Security F2: a pending invite only matches when its email matches the
// authenticated verified email (case-insensitive). Link-only invites with no
// email are not email-bound. A pending invite is accepted only after this
// check; an invalid/mismatched code never links and is non-blocking.
func (s *Service) resolveCoach(ctx context.Context, coachCode, authenticatedCoachID, authenticatedEmail string) (string, string, bool, error) {
	// Pending invite path: coach_code + status='pending' + not expired +
	// invite email match.
	inv, err := s.invites.FindPendingInviteByCoachCode(ctx, coachCode)
	if err != nil {
		return "", "", false, fmt.Errorf("find pending invite: %w", err)
	}
	if inv != nil && strings.TrimSpace(inv.CoachID) != "" && inviteEmailMatches(inv.Email, authenticatedEmail) {
		if s.isActiveCoach(ctx, inv.CoachID) {
			return inv.CoachID, inv.ID, true, nil
		}
	}

	// Authenticated coach path: an active coach caller needs no pending invite.
	if authenticatedCoachID != "" && s.isActiveCoach(ctx, authenticatedCoachID) {
		return authenticatedCoachID, "", true, nil
	}

	return "", "", false, nil
}

// inviteEmailMatches reports whether a pending invite's email matches the
// authenticated verified email. Invites with no email (link-only coach-code
// invites) are not email-bound. Comparison is case-insensitive; the
// authenticated email is required.
func inviteEmailMatches(inviteEmail, authenticatedEmail string) bool {
	auth := strings.TrimSpace(authenticatedEmail)
	if auth == "" {
		return false
	}
	inv := strings.TrimSpace(inviteEmail)
	if inv == "" {
		return true
	}
	return strings.EqualFold(inv, auth)
}

// isActiveCoach reports whether coachID names an existing, active coach.
func (s *Service) isActiveCoach(ctx context.Context, coachID string) bool {
	coach, err := s.users.GetCoach(ctx, coachID)
	if err != nil || coach == nil {
		return false
	}
	return coach.IsActive
}
