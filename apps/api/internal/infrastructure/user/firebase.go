package user

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strings"

	"github.com/google/uuid"

	apperrors "github.com/innotechlabs01/mr-training-api/internal/errors"
	domainuser "github.com/innotechlabs01/mr-training-api/internal/domain/user"
)

// jitAthleteRole is the role assigned to users created by just-in-time
// provisioning for Firebase-authed athletes. See T-001.11.
const jitAthleteRole = "athlete"

// upsertFirebaseUserSQL inserts a new users row for a Firebase-authed user.
// role is always 'athlete'; is_active is always true for provisioned users.
// On a (firebase_uid) conflict — e.g. a concurrent first request — the
// existing row wins and its id/role are returned. Ordering: this users
// upsert MUST run before any user_identities insert, because
// user_identities.user_id references users(id).
const upsertFirebaseUserSQL = `
INSERT INTO users (id, email, name, role, is_active, firebase_uid, created_at, updated_at)
VALUES ($1, $2, $3, '` + jitAthleteRole + `', 1::boolean, $4, NOW(), NOW())
ON CONFLICT (firebase_uid) DO UPDATE SET updated_at = NOW()
RETURNING id, role`

// ResolveFirebaseUser maps a verified Firebase identity to (userID, role),
// applying just-in-time provisioning (T-001.11):
//
//   - If a users row already matches firebase_uid, it is returned unchanged.
//   - Otherwise, in one transaction: upsert users
//     (id, email, name, role='athlete', is_active=1, firebase_uid=...)
//     FIRST, then reuse UpsertUserIdentity (T-001.10) to populate
//     user_identities for the provisioned user.
//
// A Firebase-authed new user therefore never hits "user not found".
func (r *Repository) ResolveFirebaseUser(ctx context.Context, profile domainuser.FirebaseProfile) (string, string, error) {
	firebaseUID := strings.TrimSpace(profile.FirebaseUID)
	if firebaseUID == "" {
		return "", "", fmt.Errorf("firebase uid is required")
	}

	userID, role, isActive, err := r.userByFirebaseUID(ctx, firebaseUID)
	if err != nil {
		return "", "", err
	}
	if userID != "" {
		if !isActive {
			// User exists but is deactivated: reject with 403, do not provision.
			return "", "", apperrors.Forbidden("user is not active")
		}
		return userID, role, nil
	}

	return r.provisionFirebaseUser(ctx, profile, firebaseUID)
}

// userByFirebaseUID returns (userID, role, isActive) for an existing users row,
// or empty values when no row matches firebase_uid. Only active users (is_active=1)
// are returned; inactive users are treated as not-found so callers can
// distinguish "not provisioned yet" from "provisioned but deactivated".
func (r *Repository) userByFirebaseUID(ctx context.Context, firebaseUID string) (string, string, bool, error) {
	var userID, role string
	var isActive bool
	err := r.db.QueryRowContext(ctx,
		`SELECT id, role, is_active FROM users WHERE firebase_uid = $1`, firebaseUID).Scan(&userID, &role, &isActive)
	if errors.Is(err, sql.ErrNoRows) {
		return "", "", false, nil
	}
	if err != nil {
		return "", "", false, fmt.Errorf("resolve firebase user: %w", err)
	}
	return userID, role, isActive, nil
}

// provisionFirebaseUser creates the users row and then the user_identities
// row in a single transaction, preserving users-before-user_identities
// ordering.
func (r *Repository) provisionFirebaseUser(ctx context.Context, profile domainuser.FirebaseProfile, firebaseUID string) (string, string, error) {
	email := strings.TrimSpace(profile.Email)
	if email == "" {
		// users.email and user_identities.email are NOT NULL; fall back to
		// the Firebase UID when the provider issues no email claim.
		email = firebaseUID
	}
	name := strings.TrimSpace(profile.Name)
	if name == "" {
		name = email
	}

	provider := domainuser.ParseFirebaseProvider(profile.Provider)
	providerID := strings.TrimSpace(profile.ProviderID)
	if providerID == "" {
		providerID = email
	}

	newUserID := uuid.NewString()

	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return "", "", fmt.Errorf("provision firebase user: begin tx: %w", err)
	}
	defer tx.Rollback()

	// Bypass RLS for this system operation while provisioning.
	if _, err = tx.ExecContext(ctx, `SELECT set_config('app.current_user_id', $1, true)`, newUserID); err != nil {
		return "", "", fmt.Errorf("provision firebase user: set rls context: %w", err)
	}

	// 1) users upsert BEFORE user_identities.
	var userID, role string
	err = tx.QueryRowContext(ctx, upsertFirebaseUserSQL,
		newUserID, email, name, firebaseUID).Scan(&userID, &role)
	if err != nil {
		return "", "", fmt.Errorf("provision firebase user: upsert users: %w", err)
	}

	// 2) user_identities upsert reusing UpsertUserIdentity (T-001.10),
	// inside the same transaction (users row exists at this point).
	identity := domainuser.UserIdentity{
		UserID:        userID,
		FirebaseUID:   firebaseUID,
		Provider:      provider,
		ProviderID:    providerID,
		Email:         email,
		EmailVerified: profile.EmailVerified,
	}
	if err = r.WithExecutor(tx).UpsertUserIdentity(ctx, identity); err != nil {
		return "", "", fmt.Errorf("provision firebase user: %w", err)
	}

	if err = tx.Commit(); err != nil {
		return "", "", fmt.Errorf("provision firebase user: commit: %w", err)
	}

	return userID, role, nil
}
