package handlers

import (
	"context"
	"errors"
	"strings"

	"github.com/gofiber/fiber/v2"

	"github.com/innotechlabs01/mr-training-api/internal/application/authregister"
	apperrors "github.com/innotechlabs01/mr-training-api/internal/errors"
	"github.com/innotechlabs01/mr-training-api/internal/middleware"
	appresponse "github.com/innotechlabs01/mr-training-api/pkg/response"
)

// RegisterWithCodeHandler serves POST /api/v1/auth/register-with-code (T-001.12).
type RegisterWithCodeHandler struct {
	service registerWithCodeService
}

// registerWithCodeService is the application-layer contract; satisfied by
// authregister.Service.
type registerWithCodeService interface {
	RegisterWithCode(ctx context.Context, cmd authregister.Command) (*authregister.Result, error)
}

// NewRegisterWithCodeHandler creates the handler with the registration service.
func NewRegisterWithCodeHandler(service registerWithCodeService) *RegisterWithCodeHandler {
	return &RegisterWithCodeHandler{service: service}
}

// registerWithCodeRequest is the JSON body of POST /api/v1/auth/register-with-code.
//
// Identity fields are deliberately absent: athlete id (Firebase UID) and
// email are derived from the verified Firebase ID token, never from the
// request body. Clients may still send firebase_uid/email; they are ignored.
type registerWithCodeRequest struct {
	DisplayName string `json:"display_name"`
	CoachCode   string `json:"coach_code"`
}

// RegisterWithCode registers (or re-registers) an athlete with a coach code.
//
// Security (F1): requires a verified Firebase ID token (middleware.RequireAuth);
// athlete id + email come from verified Firebase claims; the email must be
// verified. Body-supplied firebase_uid/email/athlete id are ignored.
//
// Security (F2): coach_code is validated against pending_invites with the
// pending invite email matched to the authenticated email, or a token-derived
// authenticated coach; the coach link always uses the token-derived athlete
// id. An invalid coach code is non-blocking only.
func (h *RegisterWithCodeHandler) RegisterWithCode(c *fiber.Ctx) error {
	// F1: require a verified Firebase ID token; reject Clerk-only callers.
	identity := middleware.GetFirebaseIdentity(c)
	if identity == nil {
		return appresponse.Error(c, fiber.StatusUnauthorized, "verified Firebase ID token required")
	}

	email := strings.TrimSpace(identity.Email)
	if email == "" {
		return appresponse.Error(c, fiber.StatusForbidden, "verified email claim required")
	}
	if !identity.EmailVerified {
		return appresponse.Error(c, fiber.StatusForbidden, "email not verified")
	}

	var req registerWithCodeRequest
	if err := c.BodyParser(&req); err != nil {
		return appresponse.Error(c, fiber.StatusBadRequest, "invalid request body")
	}

	result, err := h.service.RegisterWithCode(middleware.RequestContext(c), authregister.Command{
		// Token-derived athlete identity (never from request body).
		FirebaseUID: strings.TrimSpace(identity.FirebaseUID),
		Email:       email,
		// F1: email already verified above; propagate for defense in depth.
		EmailVerified: true,
		DisplayName:   strings.TrimSpace(req.DisplayName),
		CoachCode:     req.CoachCode,
		Provider:      strings.TrimSpace(identity.Provider),
		ProviderID:    strings.TrimSpace(identity.ProviderID),
		// F2: token-derived caller id; never accept an athlete id from body.
		AuthenticatedCoachID: middleware.GetUserID(c),
	})
	if err != nil {
		var appErr *apperrors.AppError
		if errors.As(err, &appErr) {
			return appresponse.Error(c, appErr.Status, appErr.Message)
		}
		return appresponse.Error(c, fiber.StatusInternalServerError, "failed to register with code")
	}

	return appresponse.Success(c, result)
}
