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
type Command struct {
	// FirebaseUID is the new athlete's Firebase Auth UID.
	FirebaseUID string
	// Email is the new athlete's email.
	Email string
	// DisplayName is the new athlete's display name.
	DisplayName string
	// CoachCode is the coach invitation code to validate.
	CoachCode string
	// AuthenticatedCoachID is the caller's user id when the request is made by
	// an already-authenticated coach; empty for unauthenticated callers.
	AuthenticatedCoachID string
	// Provider is the optional Firebase sign-in provider; defaults to email.
	Provider string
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
// reported via CoachCodeValid=false and no link is created.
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
	if coachCode == "" {
		return nil, apperrors.BadRequest("coach_code is required")
	}

	provider := domainuser.ParseFirebaseProvider(cmd.Provider)

	// 1) Ensure users row + firebase_uid, reusing just-in-time provisioning
	//    (T-001.11). The users upsert runs before user_identities inserts.
	userID, role, err := s.users.ResolveFirebaseUser(ctx, domainuser.FirebaseProfile{
		FirebaseUID: firebaseUID,
		Email:       email,
		Name:        displayName,
		Provider:    strings.TrimSpace(cmd.Provider),
	})
	if err != nil {
		return nil, fmt.Errorf("provision user: %w", err)
	}

	// 2) Ensure user_identities row, reusing UpsertUserIdentity (T-001.10).
	//    provider_id falls back to email; validate() requires both non-empty.
	providerID := email
	if providerID == "" {
		providerID = firebaseUID
	}
	if err := s.users.UpsertUserIdentity(ctx, domainuser.UserIdentity{
		UserID:      userID,
		FirebaseUID: firebaseUID,
		Provider:    provider,
		ProviderID:  providerID,
		Email:       email,
	}); err != nil {
		return nil, fmt.Errorf("upsert user identity: %w", err)
	}

	// 3) Ensure athlete profile: coach_athlete_links.athlete_id references
	//    athlete_profiles(id).
	if err := s.users.EnsureAthleteProfile(ctx, userID, email, displayName); err != nil {
		return nil, fmt.Errorf("ensure athlete profile: %w", err)
	}

	// 4) Validate coach_code: a pending, not-expired invite, OR an
	//    authenticated coach. Then find the coach.
	coachID, acceptedInviteID, valid, err := s.resolveCoach(ctx, coachCode, strings.TrimSpace(cmd.AuthenticatedCoachID))
	if err != nil {
		return nil, err
	}

	// 5) Link athlete to coach and accept the pending invite, atomically.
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
func (s *Service) resolveCoach(ctx context.Context, coachCode, authenticatedCoachID string) (string, string, bool, error) {
	// Pending invite path: coach_code + status='pending' + not expired.
	inv, err := s.invites.FindPendingInviteByCoachCode(ctx, coachCode)
	if err != nil {
		return "", "", false, fmt.Errorf("find pending invite: %w", err)
	}
	if inv != nil && strings.TrimSpace(inv.CoachID) != "" {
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

// isActiveCoach reports whether coachID names an existing, active coach.
func (s *Service) isActiveCoach(ctx context.Context, coachID string) bool {
	coach, err := s.users.GetCoach(ctx, coachID)
	if err != nil || coach == nil {
		return false
	}
	return coach.IsActive
}
