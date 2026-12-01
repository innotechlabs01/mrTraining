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

func newRegisterApp(svc registerWithCodeService, authUserID string) *fiber.App {
	app := fiber.New()
	h := NewRegisterWithCodeHandler(svc)
	app.Post("/api/v1/auth/register-with-code", func(c *fiber.Ctx) error {
		if authUserID != "" {
			c.Locals(string(middleware.UserIDKey), authUserID)
		}
		return h.RegisterWithCode(c)
	})
	return app
}

func TestRegisterWithCode_Handler_MapsBodyAndAuth(t *testing.T) {
	coachID := "coach-9"
	svc := &stubRegisterService{result: &authregister.Result{UserID: "u1", Role: "athlete", CoachID: &coachID, CoachCodeValid: true}}
	app := newRegisterApp(svc, "coach-9")

	body := `{"firebase_uid":"fb-1","email":"a@example.com","display_name":"A","coach_code":"MR-X"}`
	req := httptest.NewRequest("POST", "/api/v1/auth/register-with-code", strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")

	resp, err := app.Test(req)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = resp.Body.Close() }()

	if resp.StatusCode != fiber.StatusOK {
		t.Fatalf("status=%d", resp.StatusCode)
	}
	raw, _ := io.ReadAll(resp.Body)
	if !strings.Contains(string(raw), `"userId":"u1"`) || !strings.Contains(string(raw), `"coachCodeValid":true`) || !strings.Contains(string(raw), `"coachId":"coach-9"`) || !strings.Contains(string(raw), `"role":"athlete"`) {
		t.Fatalf("unexpected body: %s", raw)
	}
	if svc.gotCmd.FirebaseUID != "fb-1" || svc.gotCmd.Email != "a@example.com" || svc.gotCmd.DisplayName != "A" || svc.gotCmd.CoachCode != "MR-X" {
		t.Fatalf("unexpected command: %+v", svc.gotCmd)
	}
	if svc.gotCmd.AuthenticatedCoachID != "coach-9" {
		t.Fatalf("authenticated coach id not propagated: %+v", svc.gotCmd)
	}
}

func TestRegisterWithCode_Handler_InvalidJSON(t *testing.T) {
	app := newRegisterApp(&stubRegisterService{}, "")
	req := httptest.NewRequest("POST", "/api/v1/auth/register-with-code", strings.NewReader(`{not json`))
	req.Header.Set("Content-Type", "application/json")
	resp, err := app.Test(req)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = resp.Body.Close() }()
	if resp.StatusCode != fiber.StatusBadRequest {
		t.Fatalf("status=%d", resp.StatusCode)
	}
}

func TestRegisterWithCode_Handler_AppErrorStatus(t *testing.T) {
	svc := &stubRegisterService{err: apperrors.BadRequest("coach_code is required")}
	app := newRegisterApp(svc, "")
	req := httptest.NewRequest("POST", "/api/v1/auth/register-with-code", strings.NewReader(`{}`))
	req.Header.Set("Content-Type", "application/json")
	resp, err := app.Test(req)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = resp.Body.Close() }()
	if resp.StatusCode != fiber.StatusBadRequest {
		t.Fatalf("status=%d", resp.StatusCode)
	}
	raw, _ := io.ReadAll(resp.Body)
	if !strings.Contains(string(raw), "coach_code is required") {
		t.Fatalf("unexpected body: %s", raw)
	}
}

func TestRegisterWithCode_Handler_InternalError(t *testing.T) {
	svc := &stubRegisterService{err: errors.New("db down")}
	app := newRegisterApp(svc, "")
	req := httptest.NewRequest("POST", "/api/v1/auth/register-with-code", strings.NewReader(`{}`))
	req.Header.Set("Content-Type", "application/json")
	resp, err := app.Test(req)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = resp.Body.Close() }()
	if resp.StatusCode != fiber.StatusInternalServerError {
		t.Fatalf("status=%d", resp.StatusCode)
	}
	raw, _ := io.ReadAll(resp.Body)
	if strings.Contains(string(raw), "db down") {
		t.Fatalf("internal detail leaked: %s", raw)
	}
}
