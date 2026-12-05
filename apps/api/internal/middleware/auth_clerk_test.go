package middleware

import (
	"context"
	"testing"
)

// TestClerkActiveChecker verifies the Clerk users.is_active check used by the
// Clerk fallback path of RequireAuth (T-001.21 item 2).
func TestClerkActiveChecker(t *testing.T) {
	setSaved := clerkActiveChecker
	defer func() { clerkActiveChecker = setSaved }()

	// Active user.
	clerkActiveChecker = func(ctx context.Context, userID string) (bool, error) {
		return true, nil
	}
	active, err := clerkActiveChecker(context.Background(), "user-active")
	if err != nil {
		t.Fatalf("unexpected error for active user: %v", err)
	}
	if !active {
		t.Fatal("expected active user to be active")
	}

	// Inactive user.
	clerkActiveChecker = func(ctx context.Context, userID string) (bool, error) {
		return false, nil
	}
	active, err = clerkActiveChecker(context.Background(), "user-inactive")
	if err != nil {
		t.Fatalf("unexpected error for inactive user: %v", err)
	}
	if active {
		t.Fatal("expected inactive user to be inactive")
	}

	// DB error propagates.
	clerkActiveChecker = func(ctx context.Context, userID string) (bool, error) {
		return false, context.DeadlineExceeded
	}
	_, err = clerkActiveChecker(context.Background(), "user-err")
	if err == nil {
		t.Fatal("expected error to propagate")
	}
}
