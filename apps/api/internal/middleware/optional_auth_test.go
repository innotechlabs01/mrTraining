package middleware_test

import (
	"net/http/httptest"
	"testing"

	"github.com/gofiber/fiber/v2"

	"github.com/innotechlabs01/mr-training-api/internal/middleware"
)

// OptionalAuth must never reject a request, and must populate auth context
// when a valid Firebase token is present.
func TestOptionalAuth_NoTokenProceedsUnauthenticated(t *testing.T) {
	t.Cleanup(resetFirebaseAuth)
	middleware.SetFirebaseAuth(nil)
	middleware.SetUserResolver(nil)

	app := fiber.New()
	app.Use(middleware.OptionalAuth(""))
	app.Post("/x", func(c *fiber.Ctx) error {
		return c.JSON(fiber.Map{"user_id": middleware.GetUserID(c)})
	})

	resp, err := app.Test(httptest.NewRequest("POST", "/x", nil))
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = resp.Body.Close() }()
	if resp.StatusCode != fiber.StatusOK {
		t.Fatalf("status=%d", resp.StatusCode)
	}
}

func TestOptionalAuth_InvalidTokenProceedsUnauthenticated(t *testing.T) {
	t.Cleanup(resetFirebaseAuth)
	// no firebase verifier + no clerk key => token cannot verify, but request proceeds
	middleware.SetFirebaseAuth(nil)
	middleware.SetUserResolver(nil)

	app := fiber.New()
	app.Use(middleware.OptionalAuth(""))
	app.Post("/x", func(c *fiber.Ctx) error {
		return c.JSON(fiber.Map{"user_id": middleware.GetUserID(c)})
	})

	req := httptest.NewRequest("POST", "/x", nil)
	req.Header.Set("Authorization", "Bearer garbage")
	resp, err := app.Test(req)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = resp.Body.Close() }()
	if resp.StatusCode != fiber.StatusOK {
		t.Fatalf("status=%d", resp.StatusCode)
	}
}

func TestOptionalAuth_RequireAuthStillRejects(t *testing.T) {
	t.Cleanup(resetFirebaseAuth)
	middleware.SetFirebaseAuth(nil)
	middleware.SetUserResolver(nil)

	app := fiber.New()
	app.Use(middleware.RequireAuth(""))
	app.Post("/x", func(c *fiber.Ctx) error { return c.SendString("ok") })

	resp, err := app.Test(httptest.NewRequest("POST", "/x", nil))
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = resp.Body.Close() }()
	if resp.StatusCode != fiber.StatusUnauthorized {
		t.Fatalf("RequireAuth must still reject unauthenticated, status=%d", resp.StatusCode)
	}
}
