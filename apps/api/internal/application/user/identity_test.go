package user

import (
	"context"
	"errors"
	"strings"
	"testing"

	userdomain "github.com/innotechlabs01/mr-training-api/internal/domain/user"
)

func validUserIdentity() userdomain.UserIdentity {
	return userdomain.UserIdentity{
		UserID:        "user-1",
		FirebaseUID:   "fb-uid-1",
		Provider:      userdomain.IdentityProviderGoogle,
		ProviderID:    "google-account-1",
		Email:         "athlete@example.com",
		EmailVerified: true,
	}
}

func TestServiceUpsertUserIdentity_DelegatesToRepository(t *testing.T) {
	identity := validUserIdentity()
	var got userdomain.UserIdentity
	mock := &mockRepository{
		upsertUserIdentityFn: func(_ context.Context, i userdomain.UserIdentity) error {
			got = i
			return nil
		},
	}
	svc := NewService(mock, nil)

	if err := svc.UpsertUserIdentity(context.Background(), identity); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got != identity {
		t.Fatalf("repository received %+v, want %+v", got, identity)
	}
}

func TestServiceUpsertUserIdentity_WrapsRepositoryError(t *testing.T) {
	mock := &mockRepository{
		upsertUserIdentityFn: func(_ context.Context, _ userdomain.UserIdentity) error {
			return errors.New("db down")
		},
	}
	svc := NewService(mock, nil)

	err := svc.UpsertUserIdentity(context.Background(), validUserIdentity())
	if err == nil {
		t.Fatal("expected error")
	}
	if !strings.Contains(err.Error(), "db down") {
		t.Fatalf("expected wrapped repository error, got %v", err)
	}
}
