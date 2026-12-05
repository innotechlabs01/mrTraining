package user

import (
	"context"
	"fmt"

	domainuser "github.com/innotechlabs01/mr-training-api/internal/domain/user"
)

// upsertUserIdentitySQL inserts or updates one row in public.user_identities.
// Conflicts are resolved on the (firebase_uid, provider) unique constraint;
// provider_id, email, email_verified are refreshed and updated_at is bumped.
const upsertUserIdentitySQL = `
INSERT INTO public.user_identities (user_id, firebase_uid, provider, provider_id, email, email_verified, updated_at)
VALUES ($1, $2, $3, $4, $5, $6, NOW())
ON CONFLICT (firebase_uid, provider) DO UPDATE SET
	provider_id = EXCLUDED.provider_id,
	email = EXCLUDED.email,
	email_verified = EXCLUDED.email_verified,
	updated_at = NOW()`

// UpsertUserIdentity inserts or updates an external authentication identity in
// public.user_identities for an existing users row. Called after the users row
// has been upserted. Works both on the base pool and inside a transaction
// (see SetExecutor / WithExecutor).
func (r *Repository) UpsertUserIdentity(ctx context.Context, identity domainuser.UserIdentity) error {
	if err := identity.Validate(); err != nil {
		return fmt.Errorf("invalid user identity: %w", err)
	}
	_, err := r.exec.ExecContext(ctx, upsertUserIdentitySQL,
		identity.UserID,
		identity.FirebaseUID,
		identity.Provider.String(),
		identity.ProviderID,
		identity.Email,
		identity.EmailVerified,
	)
	if err != nil {
		return fmt.Errorf("upsert user identity: %w", err)
	}
	return nil
}
