package routes_test

import (
	"context"
	"io"
	"net/http/httptest"
	"strings"
	"testing"

	"firebase.google.com/go/v4/auth"
	"github.com/gofiber/fiber/v2"

	"github.com/innotechlabs01/mr-training-api/internal/application/authregister"
	"github.com/innotechlabs01/mr-training-api/internal/interfaces/http/handlers"
	"github.com/innotechlabs01/mr-training-api/internal/interfaces/http/routes"
	"github.com/innotechlabs01/mr-training-api/internal/middleware"
)

type routeFakeFirebase struct{ token *auth.Token }

func (f routeFakeFirebase) VerifyIDTokenAndCheckRevoked(ctx context.Context, idToken string) (*auth.Token, error) {
	return f.token, nil
}

type captureRegisterService struct{ got authregister.Command }

func (s *captureRegisterService) RegisterWithCode(_ context.Context, cmd authregister.Command) (*authregister.Result, error) {
	s.got = cmd
	return &authregister.Result{UserID: "user-1", Role: "athlete", CoachCodeValid: false}, nil
}

func setupRegisterRoute(t *testing.T, svc *captureRegisterService) *fiber.App {
	t.Helper()
	middleware.SetFirebaseAuth(routeFakeFirebase{token: &auth.Token{
		UID:      "fb-token-uid",
		Subject:  "fb-token-uid",
		Firebase: auth.FirebaseInfo{SignInProvider: "password"},
		Claims: map[string]interface{}{
			"email":          "verified@example.com",
			"email_verified": true,
		},
	}})
	middleware.SetUserResolver(func(ctx context.Context, identity middleware.FirebaseIdentity) (string, string, error) {
		return "user-1", "athlete", nil
	})
	t.Cleanup(func() { middleware.SetFirebaseAuth(nil); middleware.SetUserResolver(nil) })

	app := fiber.New()
	routes.RegisterPublicAuthRoutes(app, handlers.NewRegisterWithCodeHandler(svc), "clerk-secret")
	return app
}

// F1: route requires a verified token (RequireAuth, not OptionalAuth).
func TestRegisterWithCodeRoute_RequiresVerifiedFirebaseToken(t *testing.T) {
	svc := &captureRegisterService{}
	app := setupRegisterRoute(t, svc)

	// no token -> 401
	req := httptest.NewRequest("POST", "/api/v1/auth/register-with-code", strings.NewReader(`{"coach_code":"X"}`))
	req.Header.Set("Content-Type", "application/json")
	resp, err := app.Test(req)
	if err != nil {
		t.Fatal(err)
	}
	_ = resp.Body.Close()
	if resp.StatusCode != fiber.StatusUnauthorized {
		t.Fatalf("no token status=%d, want 401", resp.StatusCode)
	}
	if svc.got.FirebaseUID != "" {
		t.Fatal("service must not run without verified token")
	}

	// verified Firebase token + attacker body identity -> token wins
	body := `{"firebase_uid":"attacker","email":"attacker@evil.com","athlete_id":"victim","display_name":"A","coach_code":"X"}`
	req2 := httptest.NewRequest("POST", "/api/v1/auth/register-with-code", strings.NewReader(body))
	req2.Header.Set("Content-Type", "application/json")
	req2.Header.Set("Authorization", "Bearer firebase-id-token")
	resp2, err := app.Test(req2)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = resp2.Body.Close() }()
	if resp2.StatusCode != fiber.StatusOK {
		raw, _ := io.ReadAll(resp2.Body)
		t.Fatalf("verified token status=%d body=%s", resp2.StatusCode, raw)
	}
	if svc.got.FirebaseUID != "fb-token-uid" {
		t.Fatalf("athlete id must come from token, got %q", svc.got.FirebaseUID)
	}
	if svc.got.Email != "verified@example.com" {
		t.Fatalf("email must come from token, got %q", svc.got.Email)
	}
	if svc.got.AuthenticatedCoachID != "user-1" {
		t.Fatalf("caller id must be token-derived, got %q", svc.got.AuthenticatedCoachID)
	}
	if !svc.got.EmailVerified {
		t.Fatal("email_verified claim must propagate")
	}
}
