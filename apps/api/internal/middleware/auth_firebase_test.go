package middleware_test

import (
	"context"
	"errors"
	"io"
	"net/http/httptest"
	"strings"
	"testing"

	"firebase.google.com/go/v4/auth"
	"github.com/gofiber/fiber/v2"

	apperrors "github.com/innotechlabs01/mr-training-api/internal/errors"
	"github.com/innotechlabs01/mr-training-api/internal/middleware"
)

// fakeFirebaseVerifier is a FirebaseVerifier test double.
type fakeFirebaseVerifier struct {
	token *auth.Token
	err   error
}

func (f fakeFirebaseVerifier) VerifyIDTokenAndCheckRevoked(ctx context.Context, idToken string) (*auth.Token, error) {
	if f.err != nil {
		return nil, f.err
	}
	return f.token, nil
}

func setupFirebaseAuthApp() *fiber.App {
	app := fiber.New()
	app.Use(middleware.RequireAuth("clerk-secret-key"))
	app.Get("/protected", func(c *fiber.Ctx) error {
		return c.JSON(fiber.Map{
			"user_id":   middleware.GetUserID(c),
			"user_role": middleware.GetUserRole(c),
		})
	})
	return app
}

func resetFirebaseAuth() {
	middleware.SetFirebaseAuth(nil)
	middleware.SetUserResolver(nil)
}

// T-001.11: a Firebase-authed NEW user (no users row yet) must NOT get a 401.
// The verified token is handed to the resolver, which provisions the user;
// the request succeeds with the provisioned identity.
func TestRequireAuth_FirebaseNewUserNotRejected(t *testing.T) {
	t.Cleanup(resetFirebaseAuth)

	middleware.SetFirebaseAuth(fakeFirebaseVerifier{token: &auth.Token{
		UID:     "fb-uid-new",
		Subject: "fb-uid-new",
		Firebase: auth.FirebaseInfo{
			SignInProvider: "password",
			Identities:     map[string]interface{}{"email": []interface{}{"new@example.com"}},
		},
		Claims: map[string]interface{}{
			"email":          "new@example.com",
			"name":           "New Athlete",
			"email_verified": true,
		},
	}})

	var gotIdentity middleware.FirebaseIdentity
	middleware.SetUserResolver(func(ctx context.Context, identity middleware.FirebaseIdentity) (string, string, error) {
		gotIdentity = identity
		// Simulate just-in-time provisioning: user did not exist; it was
		// created and is returned with a fresh internal id.
		return "provisioned-user-1", "athlete", nil
	})

	app := setupFirebaseAuthApp()
	req := httptest.NewRequest("GET", "/protected", nil)
	req.Header.Set("Authorization", "Bearer firebase-id-token")

	resp, err := app.Test(req)
	if err != nil {
		t.Fatalf("app.Test: %v", err)
	}
	defer func() { _ = resp.Body.Close() }()

	if resp.StatusCode != fiber.StatusOK {
		body, _ := io.ReadAll(resp.Body)
		t.Fatalf("status = %d, want 200 (no 401 user not found); body=%s", resp.StatusCode, body)
	}

	if gotIdentity.FirebaseUID != "fb-uid-new" {
		t.Fatalf("resolver got firebase uid %q, want fb-uid-new", gotIdentity.FirebaseUID)
	}
	if gotIdentity.Email != "new@example.com" {
		t.Fatalf("resolver got email %q, want new@example.com", gotIdentity.Email)
	}
	if gotIdentity.Name != "New Athlete" {
		t.Fatalf("resolver got name %q, want New Athlete", gotIdentity.Name)
	}
	if !gotIdentity.EmailVerified {
		t.Fatal("resolver got emailVerified=false, want true")
	}
	if gotIdentity.Provider != "password" {
		t.Fatalf("resolver got provider %q, want password", gotIdentity.Provider)
	}
	if gotIdentity.ProviderID != "new@example.com" {
		t.Fatalf("resolver got providerID %q, want new@example.com", gotIdentity.ProviderID)
	}

	body, _ := io.ReadAll(resp.Body)
	if want := `"user_id":"provisioned-user-1"`; !strings.Contains(string(body), want) {
		t.Fatalf("body %s missing %s", body, want)
	}
	if want := `"user_role":"athlete"`; !strings.Contains(string(body), want) {
		t.Fatalf("body %s missing %s", body, want)
	}
}

// Firebase provider-specific identities populate ProviderID (e.g. google.com).
func TestRequireAuth_FirebaseGoogleProviderID(t *testing.T) {
	t.Cleanup(resetFirebaseAuth)

	middleware.SetFirebaseAuth(fakeFirebaseVerifier{token: &auth.Token{
		UID:      "fb-uid-g",
		Firebase: auth.FirebaseInfo{SignInProvider: "google.com", Identities: map[string]interface{}{"google.com": []interface{}{"google-sub-123"}}},
		Claims:   map[string]interface{}{"email": "g@example.com", "email_verified": true},
	}})

	var gotIdentity middleware.FirebaseIdentity
	middleware.SetUserResolver(func(ctx context.Context, identity middleware.FirebaseIdentity) (string, string, error) {
		gotIdentity = identity
		return "user-g", "athlete", nil
	})

	app := setupFirebaseAuthApp()
	req := httptest.NewRequest("GET", "/protected", nil)
	req.Header.Set("Authorization", "Bearer firebase-id-token")

	resp, err := app.Test(req)
	if err != nil {
		t.Fatalf("app.Test: %v", err)
	}
	if err := resp.Body.Close(); err != nil {
		t.Fatalf("close body: %v", err)
	}

	if resp.StatusCode != fiber.StatusOK {
		t.Fatalf("status = %d, want 200", resp.StatusCode)
	}
	if gotIdentity.Provider != "google.com" {
		t.Fatalf("provider %q, want google.com", gotIdentity.Provider)
	}
	if gotIdentity.ProviderID != "google-sub-123" {
		t.Fatalf("providerID %q, want google-sub-123", gotIdentity.ProviderID)
	}
}

// Clerk fallback is preserved: when Firebase verification FAILS, the middleware
// falls through to Clerk JWT verification; the Firebase resolver is not called.
func TestRequireAuth_FirebaseFailureFallsThroughToClerk(t *testing.T) {
	t.Cleanup(resetFirebaseAuth)

	middleware.SetFirebaseAuth(fakeFirebaseVerifier{err: errors.New("not a firebase token")})

	resolverCalled := false
	middleware.SetUserResolver(func(ctx context.Context, identity middleware.FirebaseIdentity) (string, string, error) {
		resolverCalled = true
		return "user", "athlete", nil
	})

	app := setupFirebaseAuthApp()
	req := httptest.NewRequest("GET", "/protected", nil)
	req.Header.Set("Authorization", "Bearer not-a-firebase-token")

	resp, err := app.Test(req)
	if err != nil {
		t.Fatalf("app.Test: %v", err)
	}
	defer func() { _ = resp.Body.Close() }()

	if resolverCalled {
		t.Fatal("firebase resolver must not be called when Firebase verification fails")
	}
	// Falls through to Clerk verification, which rejects a non-Clerk token.
	if resp.StatusCode != fiber.StatusUnauthorized {
		t.Fatalf("status = %d, want 401 from Clerk fallback", resp.StatusCode)
	}
	body, _ := io.ReadAll(resp.Body)
	if strings.Contains(string(body), "user not found") {
		t.Fatalf("Clerk fallback must not return user-not-found; body=%s", body)
	}
}

// Security: unverified email returns 403 BEFORE just-in-time provisioning.
// The resolver must NOT be called for unverified emails (no shadow users).
func TestRequireAuth_FirebaseUnverifiedEmailRejectedBeforeProvisioning(t *testing.T) {
	t.Cleanup(resetFirebaseAuth)

	middleware.SetFirebaseAuth(fakeFirebaseVerifier{token: &auth.Token{
		UID:     "fb-uid-unverified",
		Subject: "fb-uid-unverified",
		Firebase: auth.FirebaseInfo{
			SignInProvider: "password",
			Identities:     map[string]interface{}{"email": []interface{}{"unverified@example.com"}},
		},
		Claims: map[string]interface{}{
			"email":          "unverified@example.com",
			"name":           "Unverified User",
			"email_verified": false,
		},
	}})

	resolverCalled := false
	middleware.SetUserResolver(func(ctx context.Context, identity middleware.FirebaseIdentity) (string, string, error) {
		resolverCalled = true
		return "should-not-provision", "athlete", nil
	})

	app := setupFirebaseAuthApp()
	req := httptest.NewRequest("GET", "/protected", nil)
	req.Header.Set("Authorization", "Bearer firebase-id-token")

	resp, err := app.Test(req)
	if err != nil {
		t.Fatalf("app.Test: %v", err)
	}
	defer func() { _ = resp.Body.Close() }()

	if resp.StatusCode != fiber.StatusForbidden {
		body, _ := io.ReadAll(resp.Body)
		t.Fatalf("status = %d, want 403 (email not verified, no provisioning); body=%s", resp.StatusCode, body)
	}
	if resolverCalled {
		t.Fatal("resolver must not be called for unverified email (no JIT provisioning)")
	}
}

// Security: inactive user (is_active=0) returns 403 from the middleware.
func TestRequireAuth_FirebaseInactiveUserRejected(t *testing.T) {
	t.Cleanup(resetFirebaseAuth)

	middleware.SetFirebaseAuth(fakeFirebaseVerifier{token: &auth.Token{
		UID:     "fb-uid-inactive",
		Subject: "fb-uid-inactive",
		Firebase: auth.FirebaseInfo{
			SignInProvider: "password",
			Identities:     map[string]interface{}{"email": []interface{}{"inactive@example.com"}},
		},
		Claims: map[string]interface{}{
			"email":          "inactive@example.com",
			"name":           "Inactive User",
			"email_verified": true,
		},
	}})

	middleware.SetUserResolver(func(ctx context.Context, identity middleware.FirebaseIdentity) (string, string, error) {
		return "", "", apperrors.Forbidden("user is not active")
	})

	app := setupFirebaseAuthApp()
	req := httptest.NewRequest("GET", "/protected", nil)
	req.Header.Set("Authorization", "Bearer firebase-id-token")

	resp, err := app.Test(req)
	if err != nil {
		t.Fatalf("app.Test: %v", err)
	}
	defer func() { _ = resp.Body.Close() }()

	if resp.StatusCode != fiber.StatusForbidden {
		body, _ := io.ReadAll(resp.Body)
		t.Fatalf("status = %d, want 403 (user is not active); body=%s", resp.StatusCode, body)
	}
}

// Security: revoked Firebase ID token is rejected 401 and never falls through
// to Clerk (the resolver must not be called).
func TestRequireAuth_FirebaseRevokedTokenRejected(t *testing.T) {
	t.Cleanup(resetFirebaseAuth)

	middleware.SetFirebaseAuth(fakeFirebaseVerifier{
		token: &auth.Token{UID: "fb-uid-revoked"},
		err:   errors.New("ID token has been revoked"),
	})

	resolverCalled := false
	middleware.SetUserResolver(func(ctx context.Context, identity middleware.FirebaseIdentity) (string, string, error) {
		resolverCalled = true
		return "should-not-be-called", "athlete", nil
	})

	app := setupFirebaseAuthApp()
	req := httptest.NewRequest("GET", "/protected", nil)
	req.Header.Set("Authorization", "Bearer firebase-id-token")

	resp, err := app.Test(req)
	if err != nil {
		t.Fatalf("app.Test: %v", err)
	}
	defer func() { _ = resp.Body.Close() }()

	if resp.StatusCode != fiber.StatusUnauthorized {
		body, _ := io.ReadAll(resp.Body)
		t.Fatalf("status = %d, want 401 (revoked token); body=%s", resp.StatusCode, body)
	}
	if resolverCalled {
		t.Fatal("resolver must not be called for a revoked token")
	}
}

// Security: RequireAuth sets app.current_user_id via the registered setter for
// both Firebase and Clerk-authenticated requests (RLS FORCED).
func TestRequireAuth_SetsCurrentUserIDForRLS(t *testing.T) {
	t.Cleanup(resetFirebaseAuth)

	middleware.SetFirebaseAuth(fakeFirebaseVerifier{token: &auth.Token{
		UID:     "fb-uid-rls",
		Subject: "fb-uid-rls",
		Firebase: auth.FirebaseInfo{
			SignInProvider: "password",
			Identities:     map[string]interface{}{"email": []interface{}{"rls@example.com"}},
		},
		Claims: map[string]interface{}{
			"email":          "rls@example.com",
			"email_verified": true,
		},
	}})
	middleware.SetUserResolver(func(ctx context.Context, identity middleware.FirebaseIdentity) (string, string, error) {
		return "user-rls", "athlete", nil
	})

	var setUserID string
	middleware.SetCurrentUserIDSetter(func(ctx context.Context, userID string) error {
		setUserID = userID
		return nil
	})

	app := setupFirebaseAuthApp()
	req := httptest.NewRequest("GET", "/protected", nil)
	req.Header.Set("Authorization", "Bearer firebase-id-token")

	resp, err := app.Test(req)
	if err != nil {
		t.Fatalf("app.Test: %v", err)
	}
	defer func() { _ = resp.Body.Close() }()

	if resp.StatusCode != fiber.StatusOK {
		body, _ := io.ReadAll(resp.Body)
		t.Fatalf("status = %d, want 200; body=%s", resp.StatusCode, body)
	}
	if setUserID != "user-rls" {
		t.Fatalf("current_user_id setter got %q, want user-rls", setUserID)
	}
}
