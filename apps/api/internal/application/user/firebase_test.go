package user

import (
	"context"
	"errors"
	"testing"

	userdomain "github.com/innotechlabs01/mr-training-api/internal/domain/user"
)

func TestServiceResolveFirebaseUser_DelegatesToRepository(t *testing.T) {
	mock := &mockRepository{resolveFirebaseUserID: "user-9", resolveFirebaseUserRole: "athlete"}
	svc := NewService(mock, nil)

	profile := userdomain.FirebaseProfile{FirebaseUID: "fb-1", Email: "a@example.com", Name: "A", Provider: "password"}
	userID, role, err := svc.ResolveFirebaseUser(context.Background(), profile)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if userID != "user-9" || role != "athlete" {
		t.Fatalf("got (%q, %q), want (user-9, athlete)", userID, role)
	}
}

func TestServiceResolveFirebaseUser_WrapsRepositoryError(t *testing.T) {
	mock := &mockRepository{resolveFirebaseUserErr: errors.New("db down")}
	svc := NewService(mock, nil)

	_, _, err := svc.ResolveFirebaseUser(context.Background(), userdomain.FirebaseProfile{FirebaseUID: "fb-1"})
	if err == nil {
		t.Fatal("expected error")
	}
}
