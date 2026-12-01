package handlers

import (
	"context"
	"errors"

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
type registerWithCodeRequest struct {
	FirebaseUID string `json:"firebase_uid"`
	Email       string `json:"email"`
	DisplayName string `json:"display_name"`
	CoachCode   string `json:"coach_code"`
}

// RegisterWithCode registers (or re-registers) an athlete with a coach code.
// Authentication is optional: an authenticated coach caller satisfies coach
// validation without a pending invite (middleware.OptionalAuth).
func (h *RegisterWithCodeHandler) RegisterWithCode(c *fiber.Ctx) error {
	var req registerWithCodeRequest
	if err := c.BodyParser(&req); err != nil {
		return appresponse.Error(c, fiber.StatusBadRequest, "invalid request body")
	}

	result, err := h.service.RegisterWithCode(middleware.RequestContext(c), authregister.Command{
		FirebaseUID:          req.FirebaseUID,
		Email:                req.Email,
		DisplayName:          req.DisplayName,
		CoachCode:            req.CoachCode,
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
