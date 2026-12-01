package middleware_test

import (
	"context"
	"io"
	"net/http/httptest"
	"strings"
	"testing"

	"firebase.google.com/go/v4/auth"
	"github.com/gofiber/fiber/v2"

	"github.com/innotechlabs01/mr-training-api/internal/middleware"
)

func TestGetFirebaseIdentity_PopulatedOnVerifiedFirebaseToken(t *testing.T) {
	t.Cleanup(resetFirebaseAuth)

	middleware.SetFirebaseAuth(fakeFirebaseVerifier{token: &auth.Token{
		UID:     "fb-uid-1",
		Subject: "fb-uid-1",
		Firebase: auth.FirebaseInfo{
			SignInProvider: "password",
			Identities:     map[string]interface{}{"email": []interface{}{"a@example.com"}},
		},
		Claims: map[string]interface{}{
			"email":          "a@example.com",
			"name":           "Athlete",
			"email_verified": true,
		},
	}})
	middleware.SetUserResolver(func(ctx context.Context, identity middleware.FirebaseIdentity) (string, string, error) {
		return "user-1", "athlete", nil
	})

	app := fiber.New()
	app.Use(middleware.RequireAuth("clerk-secret"))
	app.Get("/x", func(c *fiber.Ctx) error {
		id := middleware.GetFirebaseIdentity(c)
		if id == nil {
			return c.SendStatus(fiber.StatusNoContent)
		}
		return c.JSON(fiber.Map{
			"firebase_uid":   id.FirebaseUID,
			"email":          id.Email,
			"email_verified": id.EmailVerified,
			"provider":       id.Provider,
			"user_email":     middleware.GetUserEmail(c),
		})
	})

	req := httptest.NewRequest("GET", "/x", nil)
	req.Header.Set("Authorization", "Bearer firebase-id-token")
	resp, err := app.Test(req)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = resp.Body.Close() }()

	if resp.StatusCode != fiber.StatusOK {
		t.Fatalf("status=%d", resp.StatusCode)
	}
	raw, _ := io.ReadAll(resp.Body)
	body := string(raw)
	for _, want := range []string{`"firebase_uid":"fb-uid-1"`, `"email":"a@example.com"`, `"email_verified":true`, `"provider":"password"`, `"user_email":"a@example.com"`} {
		if !strings.Contains(body, want) {
			t.Fatalf("body %s missing %s", body, want)
		}
	}
}

func TestGetFirebaseIdentity_NilWhenAbsent(t *testing.T) {
	app := fiber.New()
	app.Get("/x", func(c *fiber.Ctx) error {
		if middleware.GetFirebaseIdentity(c) != nil {
			return c.SendStatus(fiber.StatusInternalServerError)
		}
		return c.SendStatus(fiber.StatusOK)
	})
	resp, err := app.Test(httptest.NewRequest("GET", "/x", nil))
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = resp.Body.Close() }()
	if resp.StatusCode != fiber.StatusOK {
		t.Fatalf("status=%d", resp.StatusCode)
	}
}
