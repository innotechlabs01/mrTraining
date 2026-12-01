package handlers

import (
	"context"
	"errors"
	"io"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gofiber/fiber/v2"

	"github.com/innotechlabs01/mr-training-api/internal/application/authregister"
	apperrors "github.com/innotechlabs01/mr-training-api/internal/errors"
	"github.com/innotechlabs01/mr-training-api/internal/middleware"
)

type stubRegisterService struct {
	gotCmd authregister.Command
	result *authregister.Result
	err    error
}

func (s *stubRegisterService) RegisterWithCode(_ context.Context, cmd authregister.Command) (*authregister.Result, error) {
	s.gotCmd = cmd
	if s.err != nil {
		return nil, s.err
	}
	return s.result, nil
}

// newRegisterApp mounts the handler. When identity != nil it simulates a
// verified Firebase identity injected by middleware.RequireAuth.
func newRegisterApp(svc registerWithCodeService, identity *middleware.FirebaseIdentity, authUserID string) *fiber.App {
	app := fiber.New()
	h := NewRegisterWithCodeHandler(svc)
	app.Post("/api/v1/auth/register-with-code", func(c *fiber.Ctx) error {
		if identity != nil {
			c.Locals(string(middleware.FirebaseIdentityKey), *identity)
		}
		if authUserID != "" {
			c.Locals(string(middleware.UserIDKey), authUserID)
		}
		return h.RegisterWithCode(c)
	})
	return app
}

func verifiedIdentity() *middleware.FirebaseIdentity {
	return &middleware.FirebaseIdentity{
		FirebaseUID:   "fb-1",
		Email:         "a@example.com",
		Name:          "A",
		EmailVerified: true,
		Provider:      "password",
		ProviderID:    "a@example.com",
	}
}

func doRequest(t *testing.T, app *fiber.App, body string) (int, string) {
	t.Helper()
	req := httptest.NewRequest("POST", "/api/v1/auth/register-with-code", strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	resp, err := app.Test(req)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = resp.Body.Close() }()
	raw, _ := io.ReadAll(resp.Body)
	return resp.StatusCode, string(raw)
}

func TestRegisterWithCode_Handler_MapsBodyAndAuth(t *testing.T) {
	coachID := "coach-9"
	svc := &stubRegisterService{result: &authregister.Result{UserID: "u1", Role: "athlete", CoachID: &coachID, CoachCodeValid: true}}
	app := newRegisterApp(svc, verifiedIdentity(), "fb-1")

	body := `{"display_name":"A","coach_code":"MR-X"}`
	status, raw := doRequest(t, app, body)

	if status != fiber.StatusOK {
		t.Fatalf("status=%d", status)
	}
	if !strings.Contains(raw, `"userId":"u1"`) || !strings.Contains(raw, `"coachCodeValid":true`) || !strings.Contains(raw, `"coachId":"coach-9"`) || !strings.Contains(raw, `"role":"athlete"`) {
		t.Fatalf("unexpected body: %s", raw)
	}
	// identity derived from verified token, not body
	if svc.gotCmd.FirebaseUID != "fb-1" || svc.gotCmd.Email != "a@example.com" || !svc.gotCmd.EmailVerified {
		t.Fatalf("unexpected command: %+v", svc.gotCmd)
	}
	if svc.gotCmd.DisplayName != "A" || svc.gotCmd.CoachCode != "MR-X" {
		t.Fatalf("unexpected command: %+v", svc.gotCmd)
	}
	if svc.gotCmd.AuthenticatedCoachID != "fb-1" {
		t.Fatalf("authenticated caller id not propagated: %+v", svc.gotCmd)
	}
}

// F1: body-supplied firebase_uid/email (and athlete_id) are IGNORED; identity
// comes from the verified Firebase token.
func TestRegisterWithCode_Handler_IgnoresBodyIdentity(t *testing.T) {
	svc := &stubRegisterService{result: &authregister.Result{UserID: "u1", Role: "athlete"}}
	app := newRegisterApp(svc, verifiedIdentity(), "fb-1")

	body := `{"firebase_uid":"attacker-uid","email":"attacker@evil.com","athlete_id":"victim","user_id":"victim","display_name":"A","coach_code":"MR-X"}`
	status, _ := doRequest(t, app, body)

	if status != fiber.StatusOK {
		t.Fatalf("status=%d", status)
	}
	if svc.gotCmd.FirebaseUID != "fb-1" {
		t.Fatalf("body firebase_uid must be ignored, got %q", svc.gotCmd.FirebaseUID)
	}
	if svc.gotCmd.Email != "a@example.com" {
		t.Fatalf("body email must be ignored, got %q", svc.gotCmd.Email)
	}
	if svc.gotCmd.AuthenticatedCoachID != "fb-1" {
		t.Fatalf("caller id must be token-derived, got %q", svc.gotCmd.AuthenticatedCoachID)
	}
}

// F1: no verified Firebase identity -> 401 (RequireAuth contract).
func TestRegisterWithCode_Handler_RequiresFirebaseIdentity(t *testing.T) {
	svc := &stubRegisterService{result: &authregister.Result{}}
	app := newRegisterApp(svc, nil, "")

	status, _ := doRequest(t, app, `{"coach_code":"MR-X"}`)
	if status != fiber.StatusUnauthorized {
		t.Fatalf("status=%d, want 401", status)
	}
	if svc.gotCmd.FirebaseUID != "" {
		t.Fatal("service must not be called without verified identity")
	}
}

// F1: unverified email -> 403.
func TestRegisterWithCode_Handler_RequiresVerifiedEmail(t *testing.T) {
	svc := &stubRegisterService{result: &authregister.Result{}}
	id := verifiedIdentity()
	id.EmailVerified = false
	app := newRegisterApp(svc, id, "fb-1")

	status, _ := doRequest(t, app, `{"coach_code":"MR-X"}`)
	if status != fiber.StatusForbidden {
		t.Fatalf("status=%d, want 403", status)
	}
	if svc.gotCmd.FirebaseUID != "" {
		t.Fatal("service must not be called for unverified email")
	}
}

// F1: missing email claim -> 403.
func TestRegisterWithCode_Handler_RequiresEmailClaim(t *testing.T) {
	svc := &stubRegisterService{result: &authregister.Result{}}
	id := verifiedIdentity()
	id.Email = "  "
	app := newRegisterApp(svc, id, "fb-1")

	status, _ := doRequest(t, app, `{"coach_code":"MR-X"}`)
	if status != fiber.StatusForbidden {
		t.Fatalf("status=%d, want 403", status)
	}
}

func TestRegisterWithCode_Handler_InvalidJSON(t *testing.T) {
	app := newRegisterApp(&stubRegisterService{}, verifiedIdentity(), "fb-1")
	status, _ := doRequest(t, app, `{not json`)
	if status != fiber.StatusBadRequest {
		t.Fatalf("status=%d", status)
	}
}

func TestRegisterWithCode_Handler_AppErrorStatus(t *testing.T) {
	svc := &stubRegisterService{err: apperrors.BadRequest("coach_code is required")}
	app := newRegisterApp(svc, verifiedIdentity(), "fb-1")
	status, raw := doRequest(t, app, `{}`)
	if status != fiber.StatusBadRequest {
		t.Fatalf("status=%d", status)
	}
	if !strings.Contains(raw, "coach_code is required") {
		t.Fatalf("unexpected body: %s", raw)
	}
}

func TestRegisterWithCode_Handler_InternalError(t *testing.T) {
	svc := &stubRegisterService{err: errors.New("db down")}
	app := newRegisterApp(svc, verifiedIdentity(), "fb-1")
	status, raw := doRequest(t, app, `{}`)
	if status != fiber.StatusInternalServerError {
		t.Fatalf("status=%d", status)
	}
	if strings.Contains(raw, "db down") {
		t.Fatalf("internal detail leaked: %s", raw)
	}
}
