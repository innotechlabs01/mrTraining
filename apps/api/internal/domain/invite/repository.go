package invite

import "context"

// Repository defines data access for coach invitations.
type Repository interface {
	// GetByCode finds an active invite by its coach code.
	GetByCode(ctx context.Context, code string) (*Invite, error)
	// AcceptInvite links the athlete to the coach referenced by the code.
	AcceptInvite(ctx context.Context, code, athleteID string) (*AcceptResult, error)
	// ValidateCode checks whether a code is valid without consuming it.
	ValidateCode(ctx context.Context, code string) (bool, error)
	// GetCoachIDByAthleteID resolves the coach linked to an athlete via coach_athlete_links.
	GetCoachIDByAthleteID(ctx context.Context, athleteID string) (string, error)
	// CreatePendingInvite stores a clerk-issued invitation for a coach.
	CreatePendingInvite(ctx context.Context, inv *PendingInvite) error
	// UpsertCoachCodeInvite stores a link-only pending invite keyed by
	// coach_code (T-001.4 web download link). Re-generating the link resets
	// status to 'pending' and refreshes expiry. No Clerk invitation, no email.
	UpsertCoachCodeInvite(ctx context.Context, inv *PendingInvite) error
	// FindPendingInviteByCoachCode returns the pending, not-expired invite
	// matching coach_code (case-insensitive). Returns (nil, nil) when no
	// pending invite matches or it has expired.
	FindPendingInviteByCoachCode(ctx context.Context, coachCode string) (*PendingInvite, error)
	// LinkAthleteToCoach atomically inserts an active primary
	// coach_athlete_links row (ON CONFLICT (coach_id, athlete_id) DO NOTHING)
	// and, when acceptedInviteID is non-empty, marks that pending invite
	// accepted. Runs in a single transaction.
	LinkAthleteToCoach(ctx context.Context, coachID, athleteID, acceptedInviteID string) error
}
