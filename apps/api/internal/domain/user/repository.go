package user

import "context"

// Repository defines the data access interface for the user domain.
// Implementations can use any data store (Turso, Postgres, in-memory, etc.).
type Repository interface {
	// GetByID retrieves a user by their unique identifier.
	// Returns ErrNotFound if no user exists with the given ID.
	GetByID(ctx context.Context, id string) (*User, error)

	// GetByEmail retrieves a user by their email address.
	// Returns ErrNotFound if no user exists with the given email.
	GetByEmail(ctx context.Context, email string) (*User, error)

	// Create inserts a new user record.
	// Returns an error if the user already exists or on database failure.
	Create(ctx context.Context, user *User) error

	// Update modifies an existing user record.
	// Returns an error if the user does not exist or on database failure.
	Update(ctx context.Context, user *User) error

	// GetCoach retrieves the coach profile for a user.
	// Returns ErrNotFound if the user does not have a coach profile.
	GetCoach(ctx context.Context, userID string) (*Coach, error)

	// GetAthleteProfile retrieves the athlete profile for a user.
	// Returns ErrNotFound if the user does not have an athlete profile.
	GetAthleteProfile(ctx context.Context, userID string) (*AthleteProfile, error)

	// ListCoaches retrieves all active coaches.
	// Returns an empty slice (not nil) if no coaches exist.
	ListCoaches(ctx context.Context) ([]*Coach, error)

	// ListAthletesByCoach retrieves all athletes linked to a specific coach.
	// Returns an empty slice (not nil) if no athletes are linked.
	ListAthletesByCoach(ctx context.Context, coachID string) ([]*AthleteProfile, error)

	// UpdateAthleteProfile updates the athlete's extended profile fields.
	// Returns ErrNotFound if the profile does not exist.
	UpdateAthleteProfile(ctx context.Context, userID string, profile *AthleteProfile) error

	// UpdateCoachOnboarding persists the answers collected by the coach
	// onboarding flow. Returns ErrNotFound if the coach profile does not exist.
	UpdateCoachOnboarding(ctx context.Context, userID string, coach *Coach) error

	// EnsureUser idempotently creates the base users row if missing.
	// Used for auto-provisioning when the Clerk webhook missed user.created.
	EnsureUser(ctx context.Context, id, email, name, role string) error

	// UpsertUserIdentity inserts or updates an external authentication identity
	// in public.user_identities for an existing users row. Called after the
	// users row has been upserted. The uniqueness key is (firebase_uid, provider).
	// Returns an error if the identity is invalid or on database failure.
	UpsertUserIdentity(ctx context.Context, identity UserIdentity) error

	// ResolveFirebaseUser maps a verified Firebase identity to (userID, role).
	// If no users row matches firebase_uid, it just-in-time provisions one
	// (role='athlete', is_active=1, firebase_uid=...) and then, in the same
	// transaction, upserts the user_identities row via UpsertUserIdentity
	// (users upsert before user_identities). Returns error on database failure.
	ResolveFirebaseUser(ctx context.Context, profile FirebaseProfile) (userID, role string, err error)

	// EnsureCoach idempotently creates the coaches profile row with a
	// generated coach_code.
	EnsureCoach(ctx context.Context, userID, email, name string) error

	// EnsureAthleteProfile idempotently creates the athlete_profiles row.
	EnsureAthleteProfile(ctx context.Context, userID, email, name string) error

	// CoachExists reports whether the coach profile row exists.
	CoachExists(ctx context.Context, userID string) (bool, error)

	// AthleteProfileExists reports whether the athlete profile row exists.
	AthleteProfileExists(ctx context.Context, userID string) (bool, error)

	// SoftDeleteUser marks the user and their coach profile as inactive.
	SoftDeleteUser(ctx context.Context, userID string) error
}
