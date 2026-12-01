package user

import (
	"context"
	"errors"
	"regexp"
	"strings"
	"testing"

	"github.com/DATA-DOG/go-sqlmock"

	apperrors "github.com/innotechlabs01/mr-training-api/internal/errors"
	domainuser "github.com/innotechlabs01/mr-training-api/internal/domain/user"
)

func newFirebaseProfile() domainuser.FirebaseProfile {
	return domainuser.FirebaseProfile{
		FirebaseUID:   "fb-uid-new",
		Email:         "new.athlete@example.com",
		Name:          "New Athlete",
		EmailVerified: true,
		Provider:      "password",
		ProviderID:    "new.athlete@example.com",
	}
}

func TestResolveFirebaseUser_ExistingUserByFirebaseUID(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("sqlmock: %v", err)
	}
	defer db.Close()

	mock.ExpectQuery(regexp.QuoteMeta(`SELECT id, role, is_active FROM users WHERE firebase_uid = $1`)).
		WithArgs("fb-uid-existing").
		WillReturnRows(sqlmock.NewRows([]string{"id", "role", "is_active"}).AddRow("user-1", "coach", true))

	repo := NewRepository(db)
	userID, role, err := repo.ResolveFirebaseUser(context.Background(), domainuser.FirebaseProfile{FirebaseUID: "fb-uid-existing"})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if userID != "user-1" || role != "coach" {
		t.Fatalf("got (%q, %q), want (user-1, coach)", userID, role)
	}
	// No provisioning transaction for an existing user.
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("unmet expectations: %v", err)
	}
}

func TestResolveFirebaseUser_JITProvisionsUserThenIdentity(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("sqlmock: %v", err)
	}
	defer db.Close()

	profile := newFirebaseProfile()

	// No users row matches firebase_uid.
	mock.ExpectQuery(regexp.QuoteMeta(`SELECT id, role, is_active FROM users WHERE firebase_uid = $1`)).
		WithArgs(profile.FirebaseUID).
		WillReturnRows(sqlmock.NewRows([]string{"id", "role", "is_active"}))

	mock.ExpectBegin()
	mock.ExpectExec(regexp.QuoteMeta(`SELECT set_config('app.current_user_id', $1, true)`)).
		WithArgs(sqlmock.AnyArg()).
		WillReturnResult(sqlmock.NewResult(0, 1))

	// (1) users upsert FIRST: role='athlete', is_active=1, firebase_uid=..., email, name.
	mock.ExpectQuery(regexp.QuoteMeta(upsertFirebaseUserSQL)).
		WithArgs(sqlmock.AnyArg(), profile.Email, profile.Name, profile.FirebaseUID).
		WillReturnRows(sqlmock.NewRows([]string{"id", "role"}).AddRow("user-new", jitAthleteRole))

	// (2) user_identities upsert SECOND, reusing UpsertUserIdentity (T-001.10).
	mock.ExpectExec(regexp.QuoteMeta(upsertUserIdentitySQL)).
		WithArgs("user-new", profile.FirebaseUID, "email", profile.ProviderID, profile.Email, profile.EmailVerified).
		WillReturnResult(sqlmock.NewResult(1, 1))

	mock.ExpectCommit()

	repo := NewRepository(db)
	userID, role, err := repo.ResolveFirebaseUser(context.Background(), profile)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if userID != "user-new" {
		t.Fatalf("got userID %q, want user-new", userID)
	}
	if role != "athlete" {
		t.Fatalf("got role %q, want athlete", role)
	}
	// Ordered expectations prove users upsert ran before user_identities.
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("unmet expectations: %v", err)
	}
}

func TestResolveFirebaseUser_UpsertFirebaseUserSQLContract(t *testing.T) {
	if !regexp.MustCompile(`INSERT INTO users \(id, email, name, role, is_active, firebase_uid, created_at, updated_at\)`).MatchString(upsertFirebaseUserSQL) {
		t.Fatalf("column list mismatch: %s", upsertFirebaseUserSQL)
	}
	for _, fragment := range []string{
		"'athlete'",                            // role='athlete'
		"is_active",                            // is_active=1 for provisioned users
		"1::boolean",                           // PostgreSQL boolean form of is_active=1
		"firebase_uid",                         // firebase_uid=...
		"ON CONFLICT (firebase_uid) DO UPDATE", // users upsert semantics
		"RETURNING id, role",
	} {
		if !strings.Contains(upsertFirebaseUserSQL, fragment) {
			t.Fatalf("missing fragment %q in: %s", fragment, upsertFirebaseUserSQL)
		}
	}
}

func TestResolveFirebaseUser_JITIdentityUsesFirebaseProviderMapping(t *testing.T) {
	tests := []struct {
		name           string
		provider       string
		providerID     string
		email          string
		wantProvider   string
		wantProviderID string
		wantEmail      string
	}{
		{name: "google", provider: "google.com", providerID: "google-sub-1", email: "g@example.com", wantProvider: "google", wantProviderID: "google-sub-1", wantEmail: "g@example.com"},
		{name: "apple", provider: "apple.com", providerID: "apple-sub-1", email: "a@example.com", wantProvider: "apple", wantProviderID: "apple-sub-1", wantEmail: "a@example.com"},
		{name: "password", provider: "password", providerID: "p@example.com", email: "p@example.com", wantProvider: "email", wantProviderID: "p@example.com", wantEmail: "p@example.com"},
		{name: "emailLink", provider: "emailLink", providerID: "e@example.com", email: "e@example.com", wantProvider: "email", wantProviderID: "e@example.com", wantEmail: "e@example.com"},
		{name: "unknown provider falls back to email", provider: "phone", providerID: "+123", email: "x@example.com", wantProvider: "email", wantProviderID: "+123", wantEmail: "x@example.com"},
		{name: "empty providerID falls back to email", provider: "google.com", providerID: "", email: "g2@example.com", wantProvider: "google", wantProviderID: "g2@example.com", wantEmail: "g2@example.com"},
		{name: "empty email falls back to firebase uid", provider: "password", providerID: "", email: "", wantProvider: "email", wantProviderID: "fb-uid-new", wantEmail: "fb-uid-new"},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			db, mock, err := sqlmock.New()
			if err != nil {
				t.Fatalf("sqlmock: %v", err)
			}
			defer db.Close()

			mock.ExpectQuery(`SELECT id, role, is_active FROM users WHERE firebase_uid`).
				WillReturnRows(sqlmock.NewRows([]string{"id", "role", "is_active"}))
			mock.ExpectBegin()
			mock.ExpectExec(`set_config`).WillReturnResult(sqlmock.NewResult(0, 1))
			mock.ExpectQuery(`INSERT INTO users`).
				WithArgs(sqlmock.AnyArg(), tt.wantEmail, sqlmock.AnyArg(), sqlmock.AnyArg()).
				WillReturnRows(sqlmock.NewRows([]string{"id", "role"}).AddRow("user-new", "athlete"))
			mock.ExpectExec(regexp.QuoteMeta(upsertUserIdentitySQL)).
				WithArgs("user-new", "fb-uid-new", tt.wantProvider, tt.wantProviderID, tt.wantEmail, false).
				WillReturnResult(sqlmock.NewResult(1, 1))
			mock.ExpectCommit()

			repo := NewRepository(db)
			_, _, err = repo.ResolveFirebaseUser(context.Background(), domainuser.FirebaseProfile{
				FirebaseUID: "fb-uid-new",
				Email:       tt.email,
				Provider:    tt.provider,
				ProviderID:  tt.providerID,
			})
			if err != nil {
				t.Fatalf("unexpected error: %v", err)
			}
			if err := mock.ExpectationsWereMet(); err != nil {
				t.Fatalf("unmet expectations: %v", err)
			}
		})
	}
}

func TestResolveFirebaseUser_JITDefaultsNameAndEmail(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("sqlmock: %v", err)
	}
	defer db.Close()

	mock.ExpectQuery(`SELECT id, role, is_active FROM users WHERE firebase_uid`).
		WillReturnRows(sqlmock.NewRows([]string{"id", "role", "is_active"}))
	mock.ExpectBegin()
	mock.ExpectExec(`set_config`).WillReturnResult(sqlmock.NewResult(0, 1))
	// no email/name claims: email falls back to firebase_uid, name to email.
	mock.ExpectQuery(`INSERT INTO users`).
		WithArgs(sqlmock.AnyArg(), "fb-uid-new", "fb-uid-new", "fb-uid-new").
		WillReturnRows(sqlmock.NewRows([]string{"id", "role"}).AddRow("user-new", "athlete"))
	mock.ExpectExec(`INSERT INTO public.user_identities`).WillReturnResult(sqlmock.NewResult(1, 1))
	mock.ExpectCommit()

	repo := NewRepository(db)
	_, _, err = repo.ResolveFirebaseUser(context.Background(), domainuser.FirebaseProfile{FirebaseUID: "fb-uid-new"})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("unmet expectations: %v", err)
	}
}

func TestResolveFirebaseUser_EmptyFirebaseUIDRejected(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("sqlmock: %v", err)
	}
	defer db.Close()

	repo := NewRepository(db)
	if _, _, err := repo.ResolveFirebaseUser(context.Background(), domainuser.FirebaseProfile{FirebaseUID: "  "}); err == nil {
		t.Fatal("expected error for empty firebase uid")
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("unmet expectations: %v", err)
	}
}

func TestResolveFirebaseUser_RollsBackWhenIdentityUpsertFails(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("sqlmock: %v", err)
	}
	defer db.Close()

	mock.ExpectQuery(`SELECT id, role, is_active FROM users WHERE firebase_uid`).
		WillReturnRows(sqlmock.NewRows([]string{"id", "role", "is_active"}))
	mock.ExpectBegin()
	mock.ExpectExec(`set_config`).WillReturnResult(sqlmock.NewResult(0, 1))
	mock.ExpectQuery(`INSERT INTO users`).
		WillReturnRows(sqlmock.NewRows([]string{"id", "role"}).AddRow("user-new", "athlete"))
	mock.ExpectExec(`INSERT INTO public.user_identities`).WillReturnError(context.DeadlineExceeded)
	mock.ExpectRollback()

	repo := NewRepository(db)
	if _, _, err := repo.ResolveFirebaseUser(context.Background(), newFirebaseProfile()); err == nil {
		t.Fatal("expected error when identity upsert fails")
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("unmet expectations: %v", err)
	}
}

// Security: existing but inactive user (is_active=0) is rejected with Forbidden,
// not provisioned.
func TestResolveFirebaseUser_InactiveUserRejected(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("sqlmock: %v", err)
	}
	defer db.Close()

	// User exists but is_active=0.
	mock.ExpectQuery(`SELECT id, role, is_active FROM users WHERE firebase_uid`).
		WillReturnRows(sqlmock.NewRows([]string{"id", "role", "is_active"}).AddRow("user-inactive", "coach", false))

	repo := NewRepository(db)
	_, _, err = repo.ResolveFirebaseUser(context.Background(), domainuser.FirebaseProfile{FirebaseUID: "fb-uid-inactive"})
	if err == nil {
		t.Fatal("expected Forbidden error for inactive user")
	}
	var appErr *apperrors.AppError
	if !errors.As(err, &appErr) || appErr.Status != 403 {
		t.Fatalf("expected 403 Forbidden for inactive user, got %v", err)
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("unmet expectations: %v", err)
	}
}
