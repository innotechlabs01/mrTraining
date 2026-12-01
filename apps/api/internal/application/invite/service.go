// Package invite provides the application service layer for the invite domain.
package invite

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/innotechlabs01/mr-training-api/internal/domain/invite"
	"github.com/innotechlabs01/mr-training-api/internal/errors"
)

// Service implements invite-related business operations.
type Service struct {
	repo invite.Repository
}

// NewService creates a new invite application service with the given repository.
func NewService(repo invite.Repository) *Service {
	return &Service{repo: repo}
}

// GetByCode retrieves an invite by its code.
func (s *Service) GetByCode(ctx context.Context, code string) (*invite.Invite, error) {
	if strings.TrimSpace(code) == "" {
		return nil, errors.BadRequest("code is required")
	}

	inv, err := s.repo.GetByCode(ctx, code)
	if err != nil {
		return nil, fmt.Errorf("get invite by code: %w", err)
	}
	return inv, nil
}

// ValidateCode checks whether the given invite code is valid and active.
func (s *Service) ValidateCode(ctx context.Context, code string) (bool, error) {
	if strings.TrimSpace(code) == "" {
		return false, errors.BadRequest("code is required")
	}

	valid, err := s.repo.ValidateCode(ctx, code)
	if err != nil {
		return false, fmt.Errorf("validate invite code: %w", err)
	}
	return valid, nil
}

// AcceptInvite validates the code and links an athlete to the coach.
//
// Security (F2): the pending invite is accepted only when its email matches
// the authenticated verified email (case-insensitive), the invite is pending
// and not expired, and the coach is active. The athlete id is always the
// token-derived id (never caller-supplied). Invalid/expired/mismatched invites
// are non-blocking: returns AcceptResult{Success: false} with no error.
func (s *Service) AcceptInvite(ctx context.Context, code, athleteID, authenticatedEmail string) (*invite.AcceptResult, error) {
	if strings.TrimSpace(code) == "" {
		return nil, errors.BadRequest("code is required")
	}
	if strings.TrimSpace(athleteID) == "" {
		return nil, errors.BadRequest("athlete_id is required")
	}
	authEmail := strings.TrimSpace(authenticatedEmail)
	if authEmail == "" {
		return nil, errors.BadRequest("authenticated email is required")
	}

	// Find a pending, not-expired invite for an active coach. The JOIN with
	// coaches filters out invites whose coach is not active.
	inv, err := s.repo.FindPendingInviteByCoachCode(ctx, code)
	if err != nil {
		return nil, fmt.Errorf("find pending invite: %w", err)
	}
	if inv == nil {
		// Invalid, unknown, or expired invite — non-blocking.
		return &invite.AcceptResult{Success: false}, nil
	}

	// Email match: case-insensitive comparison against the invite email.
	if !inviteEmailMatches(inv.Email, authEmail) {
		// Email mismatch — non-blocking, no link, no acceptance.
		return &invite.AcceptResult{Success: false}, nil
	}

	// Link athlete to coach (idempotent) and mark the pending invite accepted.
	// The athlete id is always the token-derived id.
	if err := s.repo.LinkAthleteToCoach(ctx, inv.CoachID, athleteID, inv.ID); err != nil {
		return nil, fmt.Errorf("link athlete to coach: %w", err)
	}

	return &invite.AcceptResult{Success: true, CoachID: inv.CoachID}, nil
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

// GetCoachIDByAthleteID resolves the coach linked to an athlete via coach_athlete_links.
func (s *Service) GetCoachIDByAthleteID(ctx context.Context, athleteID string) (string, error) {
	if strings.TrimSpace(athleteID) == "" {
		return "", errors.BadRequest("athlete_id is required")
	}
	return s.repo.GetCoachIDByAthleteID(ctx, athleteID)
}

// CreateCoachCodeInvite stores a link-only pending invite for a coach's
// shareable download link (`download?coachCode=`). coachCode is normalized to
// upper case. No Clerk invitation, no email. Status 'pending', expiry applied.
func (s *Service) CreateCoachCodeInvite(ctx context.Context, coachID, coachCode string, expiresAt string) error {
	if strings.TrimSpace(coachID) == "" || strings.TrimSpace(coachCode) == "" {
		return errors.BadRequest("coach_id and coach_code are required")
	}
	if expiresAt == "" {
		expiresAt = time.Now().Add(7 * 24 * time.Hour).Format(time.RFC3339)
	}
	inv := &invite.PendingInvite{
		ID:        uuid.NewString(),
		CoachID:   strings.TrimSpace(coachID),
		CoachCode: strings.ToUpper(strings.TrimSpace(coachCode)),
		Status:    "pending",
		ExpiresAt: expiresAt,
		CreatedAt: time.Now().Format(time.RFC3339),
	}
	if err := s.repo.UpsertCoachCodeInvite(ctx, inv); err != nil {
		return fmt.Errorf("create coach-code invite: %w", err)
	}
	return nil
}

// CreatePendingInvite stores a clerk-issued invitation for a coach.
func (s *Service) CreatePendingInvite(ctx context.Context, inv *invite.PendingInvite) error {
	if inv.ID == "" || inv.CoachID == "" || inv.Email == "" {
		return errors.BadRequest("id, coach_id and email are required")
	}
	if inv.Status == "" {
		inv.Status = "pending"
	}
	if inv.ExpiresAt == "" {
		inv.ExpiresAt = time.Now().Add(7 * 24 * time.Hour).Format(time.RFC3339)
	}
	if inv.CreatedAt == "" {
		inv.CreatedAt = time.Now().Format(time.RFC3339)
	}
	if err := s.repo.CreatePendingInvite(ctx, inv); err != nil {
		return fmt.Errorf("create pending invite: %w", err)
	}
	return nil
}
