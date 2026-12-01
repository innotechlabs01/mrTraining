package user

import (
	"context"
	"errors"
	"regexp"
	"testing"

	"github.com/DATA-DOG/go-sqlmock"

	domainuser "github.com/innotechlabs01/mr-training-api/internal/domain/user"
)

func validIdentity(provider domainuser.IdentityProvider) domainuser.UserIdentity {
	return domainuser.UserIdentity{
		UserID:        "user-1",
		FirebaseUID:   "fb-uid-1",
		Provider:      provider,
		ProviderID:    "provider-account-1",
		Email:         "athlete@example.com",
		EmailVerified: true,
	}
}

func TestUpsertUserIdentity_IssuesPostgresUpsert(t *testing.T) {
	// The SQL contract required for public.user_identities population.
	if !regexp.MustCompile(`INSERT INTO public\.user_identities \(user_id, firebase_uid, provider, provider_id, email, email_verified, updated_at\)`).MatchString(upsertUserIdentitySQL) {
		t.Fatalf("insert column list mismatch: %s", upsertUserIdentitySQL)
	}
	if !regexp.MustCompile(`VALUES \(\$1, \$2, \$3, \$4, \$5, \$6, NOW\(\)\)`).MatchString(upsertUserIdentitySQL) {
		t.Fatalf("values clause mismatch: %s", upsertUserIdentitySQL)
	}
	if !regexp.MustCompile(`ON CONFLICT \(firebase_uid, provider\) DO UPDATE SET`).MatchString(upsertUserIdentitySQL) {
		t.Fatalf("conflict target mismatch: %s", upsertUserIdentitySQL)
	}
	for _, fragment := range []string{
		"provider_id = EXCLUDED.provider_id",
		"email = EXCLUDED.email",
		"email_verified = EXCLUDED.email_verified",
		"updated_at = NOW()",
	} {
		if !regexp.MustCompile(regexp.QuoteMeta(fragment)).MatchString(upsertUserIdentitySQL) {
			t.Fatalf("missing update fragment %q in: %s", fragment, upsertUserIdentitySQL)
		}
	}

	providers := []domainuser.IdentityProvider{
		domainuser.IdentityProviderEmail,
		domainuser.IdentityProviderGoogle,
		domainuser.IdentityProviderApple,
	}
	for _, provider := range providers {
		t.Run("provider "+provider.String(), func(t *testing.T) {
			db, mock, err := sqlmock.New()
			if err != nil {
				t.Fatalf("sqlmock: %v", err)
			}
			defer db.Close()

			identity := validIdentity(provider)
			mock.ExpectExec(regexp.QuoteMeta(upsertUserIdentitySQL)).
				WithArgs(
					identity.UserID,
					identity.FirebaseUID,
					provider.String(),
					identity.ProviderID,
					identity.Email,
					identity.EmailVerified,
				).
				WillReturnResult(sqlmock.NewResult(1, 1))

			repo := NewRepository(db)
			if err := repo.UpsertUserIdentity(context.Background(), identity); err != nil {
				t.Fatalf("unexpected error: %v", err)
			}
			if err := mock.ExpectationsWereMet(); err != nil {
				t.Fatalf("unmet expectations: %v", err)
			}
		})
	}
}

func TestUpsertUserIdentity_EmailVerifiedFalse(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("sqlmock: %v", err)
	}
	defer db.Close()

	identity := validIdentity(domainuser.IdentityProviderEmail)
	identity.EmailVerified = false

	mock.ExpectExec(regexp.QuoteMeta(upsertUserIdentitySQL)).
		WithArgs(
			identity.UserID,
			identity.FirebaseUID,
			"email",
			identity.ProviderID,
			identity.Email,
			false,
		).
		WillReturnResult(sqlmock.NewResult(1, 1))

	repo := NewRepository(db)
	if err := repo.UpsertUserIdentity(context.Background(), identity); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("unmet expectations: %v", err)
	}
}

func TestUpsertUserIdentity_InvalidIdentityRejectedBeforeDB(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("sqlmock: %v", err)
	}
	defer db.Close()

	tests := []struct {
		name   string
		mutate func(i *domainuser.UserIdentity)
	}{
		{"missing user id", func(i *domainuser.UserIdentity) { i.UserID = "" }},
		{"missing firebase uid", func(i *domainuser.UserIdentity) { i.FirebaseUID = "" }},
		{"invalid provider", func(i *domainuser.UserIdentity) { i.Provider = "facebook" }},
		{"missing provider id", func(i *domainuser.UserIdentity) { i.ProviderID = "" }},
		{"missing email", func(i *domainuser.UserIdentity) { i.Email = "" }},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			identity := validIdentity(domainuser.IdentityProviderGoogle)
			tt.mutate(&identity)
			repo := NewRepository(db)
			if err := repo.UpsertUserIdentity(context.Background(), identity); err == nil {
				t.Fatalf("expected validation error when %s", tt.name)
			}
		})
	}
	// No SQL should have been executed for invalid identities.
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("unmet expectations: %v", err)
	}
}

func TestUpsertUserIdentity_PropagatesDatabaseError(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("sqlmock: %v", err)
	}
	defer db.Close()

	mock.ExpectExec(regexp.QuoteMeta(upsertUserIdentitySQL)).
		WillReturnError(errors.New("connection reset"))

	repo := NewRepository(db)
	if err := repo.UpsertUserIdentity(context.Background(), validIdentity(domainuser.IdentityProviderApple)); err == nil {
		t.Fatal("expected database error to propagate")
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("unmet expectations: %v", err)
	}
}

func TestUpsertUserIdentity_UsesTransactionExecutorWhenSet(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("sqlmock: %v", err)
	}
	defer db.Close()

	mock.ExpectBegin()
	mock.ExpectExec(regexp.QuoteMeta(upsertUserIdentitySQL)).
		WillReturnResult(sqlmock.NewResult(1, 1))
	mock.ExpectCommit()

	tx, err := db.Begin()
	if err != nil {
		t.Fatalf("begin: %v", err)
	}
	repo := NewRepository(db).WithExecutor(tx)
	if err := repo.UpsertUserIdentity(context.Background(), validIdentity(domainuser.IdentityProviderEmail)); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if err := tx.Commit(); err != nil {
		t.Fatalf("commit: %v", err)
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("unmet expectations: %v", err)
	}
}
