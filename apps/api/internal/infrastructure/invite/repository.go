package invite

import (
	"context"
	"database/sql"
	"fmt"
	"strconv"
	"strings"
	"time"

	"github.com/innotechlabs01/mr-training-api/internal/domain/invite"
	"github.com/innotechlabs01/mr-training-api/internal/infrastructure/database"
)

// Repository implements invite.Repository using database/sql with Turso.
type Repository struct {
	db   *sql.DB
	exec database.Executor
}

// NewRepository creates a new invite repository.
// By default, all queries run against the connection pool. Use SetExecutor to
// inject a *sql.Tx for transactional operations within a UnitOfWork.
func NewRepository(db *sql.DB) *Repository {
	return &Repository{db: db, exec: db}
}

// SetExecutor injects a SQL executor (typically *sql.Tx from a UnitOfWork).
func (r *Repository) SetExecutor(exec database.Executor) {
	r.exec = exec
}

// WithExecutor returns a new Repository instance sharing the same connection
// pool but using the given executor for all queries.
func (r *Repository) WithExecutor(exec database.Executor) invite.Repository {
	return &Repository{
		db:   r.db,
		exec: exec,
	}
}

// isTx reports whether the current executor is a *sql.Tx.
func (r *Repository) isTx() bool {
	_, ok := r.exec.(*sql.Tx)
	return ok
}

// GetByCode finds an active coach by invite code.
func (r *Repository) GetByCode(ctx context.Context, code string) (*invite.Invite, error) {
	normalized := strings.ToUpper(strings.TrimSpace(code))
	// The invite IS the coach: the coach code is the invite code, so the
	// coach id answers both the invite id and the coach id. (The previous
	// query read a `user_id` column that the coaches table does not have,
	// which made every athlete sign-up with a coach code fail.)
	row := r.exec.QueryRowContext(ctx,
		`SELECT id, id, coach_code, 'active', created_at
		 FROM coaches WHERE UPPER(coach_code) = $1 AND is_active = 1`, normalized)

	inv := &invite.Invite{}
	err := row.Scan(&inv.ID, &inv.CoachID, &inv.Code, &inv.Status, &inv.CreatedAt)
	if err == sql.ErrNoRows {
		return nil, fmt.Errorf("invalid or inactive coach code")
	}
	if err != nil {
		return nil, fmt.Errorf("failed to get invite: %w", err)
	}
	return inv, nil
}

// AcceptInvite links an athlete to the coach referenced by the code.
func (r *Repository) AcceptInvite(ctx context.Context, code, athleteID string) (*invite.AcceptResult, error) {
	inv, err := r.GetByCode(ctx, code)
	if err != nil {
		return nil, err
	}

	// The link table is tenant scoped: the insert passes when the athlete is
	// the acting user. The context is set inside a transaction because
	// set_config(..., true) is transaction local.
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, fmt.Errorf("failed to link athlete: begin tx: %w", err)
	}
	defer tx.Rollback()

	if _, err := tx.ExecContext(ctx,
		`SELECT set_config('app.current_user_id', $1, true)`, athleteID); err != nil {
		return nil, fmt.Errorf("failed to link athlete: set rls context: %w", err)
	}

	// Link coach-athlete (idempotent)
	_, err = tx.ExecContext(ctx,
		`INSERT INTO coach_athlete_links (coach_id, athlete_id, status, is_primary, assigned_at)
		 VALUES ($1, $2, 'active', 0, NOW())
		 ON CONFLICT(coach_id, athlete_id) DO UPDATE SET status='active'`,
		inv.CoachID, athleteID)
	if err != nil {
		return nil, fmt.Errorf("failed to link athlete: %w", err)
	}

	if err := tx.Commit(); err != nil {
		return nil, fmt.Errorf("failed to link athlete: commit: %w", err)
	}

	// Resolve coach name for the response
	var coachName string
	_ = r.exec.QueryRowContext(ctx, `SELECT name FROM coaches WHERE id = $1`, inv.CoachID).Scan(&coachName)

	return &invite.AcceptResult{Success: true, CoachID: inv.CoachID, CoachName: coachName}, nil
}

// GetCoachIDByAthleteID resolves the coach linked to an athlete via coach_athlete_links.
func (r *Repository) GetCoachIDByAthleteID(ctx context.Context, athleteID string) (string, error) {
	var coachID string
	err := r.exec.QueryRowContext(ctx,
		`SELECT coach_id FROM coach_athlete_links WHERE athlete_id = $1 AND status = 'active'`,
		athleteID).Scan(&coachID)
	if err == sql.ErrNoRows {
		return "", fmt.Errorf("no active coach link found for athlete")
	}
	if err != nil {
		return "", fmt.Errorf("failed to get coach link: %w", err)
	}
	return coachID, nil
}

// ValidateCode checks whether a coach code exists and is active.
func (r *Repository) ValidateCode(ctx context.Context, code string) (bool, error) {
	normalized := strings.ToUpper(strings.TrimSpace(code))
	var one int
	err := r.exec.QueryRowContext(ctx,
		`SELECT 1 FROM coaches WHERE UPPER(coach_code) = $1 AND is_active = 1`, normalized).Scan(&one)
	if err == sql.ErrNoRows {
		return false, nil
	}
	if err != nil {
		return false, fmt.Errorf("failed to validate code: %w", err)
	}
	return true, nil
}

// CreatePendingInvite stores a clerk-issued invitation for a coach.
func (r *Repository) CreatePendingInvite(ctx context.Context, inv *invite.PendingInvite) error {
	_, err := r.exec.ExecContext(ctx,
		`INSERT INTO pending_invites (id, coach_id, email, clerk_invitation_id, status, expires_at, created_at)
		 VALUES ($1, $2, $3, $4, $5, $6, NOW())`,
		inv.ID, inv.CoachID, inv.Email, inv.ClerkInvitationID, inv.Status, inv.ExpiresAt)
	if err != nil {
		return fmt.Errorf("create pending invite: %w", err)
	}
	return nil
}

// UpsertCoachCodeInvite stores a link-only pending invite keyed by coach_code.
// Re-generating the link resets status to 'pending' and refreshes expiry.
// email is stored empty: pending_invites.email is NOT NULL but a web link has
// no target address. No Clerk invitation is created.
func (r *Repository) UpsertCoachCodeInvite(ctx context.Context, inv *invite.PendingInvite) error {
	coachCode := strings.ToUpper(strings.TrimSpace(inv.CoachCode))
	if inv.ID == "" || inv.CoachID == "" || coachCode == "" {
		return fmt.Errorf("upsert coach-code invite: id, coach_id and coach_code are required")
	}
	status := inv.Status
	if status == "" {
		status = "pending"
	}
	_, err := r.exec.ExecContext(ctx,
		`INSERT INTO pending_invites (id, coach_id, email, clerk_invitation_id, status, expires_at, created_at, coach_code)
		 VALUES ($1, $2, '', NULL, $3, $4, NOW(), $5)
		 ON CONFLICT (coach_code) DO UPDATE SET
			coach_id = EXCLUDED.coach_id,
			status = EXCLUDED.status,
			expires_at = EXCLUDED.expires_at,
			email = ''`,
		inv.ID, inv.CoachID, status, inv.ExpiresAt, coachCode)
	if err != nil {
		return fmt.Errorf("upsert coach-code invite: %w", err)
	}
	return nil
}

// FindPendingInviteByCoachCode returns the pending, not-expired invite for a
// coach code (case-insensitive) whose coach is active (is_active=1).
// Returns (nil, nil) when no pending invite matches, it has expired, or the
// coach is not active. expires_at is stored as text; expiry is evaluated in Go
// so a malformed timestamp is treated as expired rather than failing the query.
func (r *Repository) FindPendingInviteByCoachCode(ctx context.Context, coachCode string) (*invite.PendingInvite, error) {
	normalized := strings.ToUpper(strings.TrimSpace(coachCode))
	if normalized == "" {
		return nil, nil
	}

	rows, err := r.exec.QueryContext(ctx,
		`SELECT pi.id, pi.coach_id, pi.email, COALESCE(pi.clerk_invitation_id, ''), pi.status, pi.created_at, pi.expires_at, COALESCE(pi.coach_code, '')
		 FROM pending_invites pi
		 INNER JOIN coaches c ON c.id = pi.coach_id AND c.is_active = 1
		 WHERE UPPER(pi.coach_code) = $1 AND pi.status = 'pending'`, normalized)
	if err != nil {
		return nil, fmt.Errorf("find pending invite by coach code: %w", err)
	}
	defer func() { _ = rows.Close() }()

	now := time.Now()
	for rows.Next() {
		var inv invite.PendingInvite
		var createdAt time.Time
		var expiresAt string
		if err := rows.Scan(&inv.ID, &inv.CoachID, &inv.Email, &inv.ClerkInvitationID, &inv.Status, &createdAt, &expiresAt, &inv.CoachCode); err != nil {
			return nil, fmt.Errorf("find pending invite by coach code: scan: %w", err)
		}
		if !inviteNotExpired(expiresAt, now) {
			continue
		}
		inv.CreatedAt = createdAt.UTC().Format(time.RFC3339)
		inv.ExpiresAt = expiresAt
		return &inv, nil
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("find pending invite by coach code: %w", err)
	}
	return nil, nil
}

// inviteNotExpired reports whether expiresAt is a parseable timestamp in the
// future. Unparseable or empty timestamps are treated as expired.
func inviteNotExpired(expiresAt string, now time.Time) bool {
	s := strings.TrimSpace(expiresAt)
	if s == "" {
		return false
	}
	layouts := []string{
		time.RFC3339Nano,
		time.RFC3339,
		"2006-01-02 15:04:05.999999999 -0700 MST",
		"2006-01-02 15:04:05.999999999Z07:00",
		"2006-01-02 15:04:05",
		"2006-01-02",
	}
	for _, layout := range layouts {
		if t, err := time.Parse(layout, s); err == nil {
			return t.After(now)
		}
	}
	// Unix epoch milliseconds (Clerk invitation expiry format).
	if ms, err := strconv.ParseInt(s, 10, 64); err == nil {
		return time.UnixMilli(ms).After(now)
	}
	return false
}

// LinkAthleteToCoach atomically links athleteID to coachID
// (status='active', is_primary=1, assigned_at=NOW(), ON CONFLICT DO NOTHING)
// and marks acceptedInviteID accepted when non-empty.
func (r *Repository) LinkAthleteToCoach(ctx context.Context, coachID, athleteID, acceptedInviteID string) error {
	if strings.TrimSpace(coachID) == "" {
		return fmt.Errorf("coach id is required")
	}
	if strings.TrimSpace(athleteID) == "" {
		return fmt.Errorf("athlete id is required")
	}

	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("link athlete to coach: begin tx: %w", err)
	}
	defer func() { _ = tx.Rollback() }()

	// RLS context: athlete may write own link; coach may write own tenant.
	if _, err := tx.ExecContext(ctx, `SELECT set_config('app.current_user_id', $1, true)`, athleteID); err != nil {
		return fmt.Errorf("link athlete to coach: set user rls context: %w", err)
	}
	if _, err := tx.ExecContext(ctx, `SELECT set_config('app.current_coach_id', $1, true)`, coachID); err != nil {
		return fmt.Errorf("link athlete to coach: set coach rls context: %w", err)
	}

	if _, err := tx.ExecContext(ctx,
		`INSERT INTO coach_athlete_links (coach_id, athlete_id, status, is_primary, assigned_at)
		 VALUES ($1, $2, 'active', 1, NOW())
		 ON CONFLICT (coach_id, athlete_id) DO NOTHING`,
		coachID, athleteID); err != nil {
		return fmt.Errorf("link athlete to coach: insert link: %w", err)
	}

	if strings.TrimSpace(acceptedInviteID) != "" {
		if _, err := tx.ExecContext(ctx,
			`UPDATE pending_invites SET status = 'accepted' WHERE id = $1 AND coach_id = $2 AND status = 'pending'`,
			acceptedInviteID, coachID); err != nil {
			return fmt.Errorf("link athlete to coach: accept invite: %w", err)
		}
	}

	if err := tx.Commit(); err != nil {
		return fmt.Errorf("link athlete to coach: commit: %w", err)
	}
	return nil
}
