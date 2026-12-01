// Package middleware provides Fiber HTTP middleware for cross-cutting concerns.
package middleware

import (
	"context"
	"encoding/json"
	"strings"
	"sync"
	"time"

	"github.com/clerk/clerk-sdk-go/v2"
	"github.com/clerk/clerk-sdk-go/v2/jwt"
	"github.com/clerk/clerk-sdk-go/v2/user"
	"github.com/gofiber/fiber/v2"
	"firebase.google.com/go/v4/auth"
	"go.uber.org/zap"

	"github.com/innotechlabs01/mr-training-api/internal/infrastructure/cache"
	"github.com/innotechlabs01/mr-training-api/internal/logger"
	"github.com/innotechlabs01/mr-training-api/pkg/resilience"
)

// contextKey type for context values to avoid collisions.
type contextKey string

const (
	// UserIDKey is the context key for the authenticated user's ID.
	UserIDKey contextKey = "user_id"
	// AthleteIDKey is the context key for the authenticated athlete's ID.
	// Memberships are keyed by the same ID as the user, so athlete_id mirrors user_id.
	AthleteIDKey contextKey = "athlete_id"
	// UserEmailKey is the context key for the authenticated user's email.
	UserEmailKey contextKey = "user_email"
	// UserRoleKey is the context key for the authenticated user's role.
	UserRoleKey contextKey = "user_role"
	// SessionClaimsKey is the context key for the full Clerk session claims.
	SessionClaimsKey contextKey = "session_claims"
)

// roleCache caches Clerk user roles to avoid API calls on every request.
var (
	roleCacheMu      sync.RWMutex
	roleCache        = make(map[string]roleCacheEntry)
	distRoleCache    cache.Cache
	roleFallbackMu   sync.RWMutex
	roleFallbackFn   func(context.Context, string) string
	roleFetchFlight  = resilience.NewFlight[string](4 * time.Second)
	clerkRoleBreaker = resilience.RegisterBreaker(resilience.NewCircuitBreaker(resilience.CircuitBreakerConfig{
		Name:             "clerk_role",
		FailureThreshold: 5,
		ResetTimeout:     20 * time.Second,
	}))

	// firebaseAuthClient verifica ID tokens de Firebase Auth (mobile).
	firebaseAuthClient *auth.Client
	// userResolver resuelve un firebase_uid a (userID, role) consultando la BD.
	userResolver func(ctx context.Context, firebaseUID string) (userID, role string, err error)
)

// SetFirebaseAuth inicializa el cliente de Firebase Auth para verificar ID tokens
// de mobile. Llamar desde cmd/api/main.go tras inicializar la app de Firebase.
func SetFirebaseAuth(client *auth.Client) {
	firebaseAuthClient = client
}

// SetUserResolver registra una función para resolver firebase_uid a (userID, role)
// consultando la base de datos. Llamar desde cmd/api/main.go.
func SetUserResolver(fn func(ctx context.Context, firebaseUID string) (userID, role string, err error)) {
	userResolver = fn
}

// SetRoleCache attaches a distributed cache (e.g. Redis) for role lookups.
func SetRoleCache(c cache.Cache) {
	roleCacheMu.Lock()
	defer roleCacheMu.Unlock()
	distRoleCache = c
}

// SetRoleFallback registers a DB-backed fallback resolver used when Clerk is slow
// or its circuit breaker is open.
func SetRoleFallback(fn func(ctx context.Context, userID string) string) {
	roleFallbackMu.Lock()
	defer roleFallbackMu.Unlock()
	roleFallbackFn = fn
}

type roleCacheEntry struct {
	role      string
	expiresAt time.Time
}

const roleCacheTTL = 5 * time.Minute

func getCachedRole(ctx context.Context, userID string) (string, bool) {
	roleCacheMu.RLock()
	entry, ok := roleCache[userID]
	dc := distRoleCache
	roleCacheMu.RUnlock()
	if ok && time.Now().Before(entry.expiresAt) {
		return entry.role, true
	}
	if dc != nil {
		rcCtx, cancel := context.WithTimeout(ctx, 400*time.Millisecond)
		defer cancel()
		if raw, hit := dc.Get(rcCtx, "role:v1:"+userID); hit && len(raw) > 0 {
			r := string(raw)
			setLocalCachedRole(userID, r)
			return r, true
		}
	}
	return "", false
}

func setLocalCachedRole(userID, role string) {
	roleCacheMu.Lock()
	roleCache[userID] = roleCacheEntry{
		role:      role,
		expiresAt: time.Now().Add(roleCacheTTL),
	}
	roleCacheMu.Unlock()
}

func setCachedRole(ctx context.Context, userID, role string) {
	roleCacheMu.Lock()
	roleCache[userID] = roleCacheEntry{
		role:      role,
		expiresAt: time.Now().Add(roleCacheTTL),
	}
	dc := distRoleCache
	roleCacheMu.Unlock()

	if dc != nil && role != "" {
		rcCtx, cancel := context.WithTimeout(ctx, 400*time.Millisecond)
		defer cancel()
		_ = dc.Set(rcCtx, "role:v1:"+userID, []byte(role), roleCacheTTL)
	}
}

// InvalidateRoleCache drops the cached role for a user.
//
// It MUST be called whenever the role is written (coach activation, Clerk
// webhook) so the next request does not keep resolving the stale role for up
// to roleCacheTTL.
func InvalidateRoleCache(userID string) {
	if userID == "" {
		return
	}
	roleCacheMu.Lock()
	delete(roleCache, userID)
	dc := distRoleCache
	roleCacheMu.Unlock()

	if dc != nil {
		ctx, cancel := context.WithTimeout(context.Background(), 400*time.Millisecond)
		defer cancel()
		_ = dc.Del(ctx, "role:v1:"+userID)
	}
}

// fetchUserRole fetches the user's role from Clerk Backend API with
// singleflight coalescing, bounded timeout, circuit breaker, and DB fallback.
func fetchUserRole(ctx context.Context, userID string) string {
	role, _, err := roleFetchFlight.Do(ctx, "clerk-role:"+userID, func(inner context.Context) (string, error) {
		res, cbErr := resilience.ExecuteVal(inner, clerkRoleBreaker, func(cbCtx context.Context) (string, error) {
			apiCtx, cancel := context.WithTimeout(cbCtx, 3*time.Second)
			defer cancel()
			u, getErr := user.Get(apiCtx, userID)
			if getErr != nil {
				return "", getErr
			}
			if u.PublicMetadata != nil {
				var metadata map[string]interface{}
				if jerr := json.Unmarshal(u.PublicMetadata, &metadata); jerr == nil {
					if r, ok := metadata["role"].(string); ok && r != "" {
						return r, nil
					}
				}
			}
			return "athlete", nil
		})
		if cbErr != nil {
			roleFallbackMu.RLock()
			fb := roleFallbackFn
			roleFallbackMu.RUnlock()
			if fb != nil {
				if fbRole := fb(inner, userID); fbRole != "" {
					return fbRole, nil
				}
			}
			return "", cbErr
		}
		return res, nil
	})
	if err == nil && role != "" {
		setCachedRole(ctx, userID, role)
		return role
	}
	return "athlete"
}

// RequireAuth returns Fiber middleware that validates authentication tokens.
// It tries Firebase Auth first (mobile clients), then falls back to Clerk JWT
// (web clients). It extracts the Bearer token from the Authorization header,
// verifies it, and stores user claims in the Fiber context.
//
// The middleware sets the following context values via c.Locals():
//   - user_id: The authenticated user's ID (internal users.id)
//   - user_role: The user's role (defaults to "athlete")
//   - session_claims: The full *clerk.SessionClaims object (nil for Firebase users)
//
// Note: Email is not available in JWT claims. Use the Clerk Backend API or
// Firebase Admin SDK to fetch email when needed.
func RequireAuth(clerkSecretKey string) fiber.Handler {
	// Set the Clerk key globally for JWT verification (used as fallback for web).
	if clerkSecretKey != "" {
		clerk.SetKey(clerkSecretKey)
	}

	return func(c *fiber.Ctx) error {
		// Extract Bearer token from Authorization header, falling back to ?token=
		// query parameter. (Firebase ID tokens are sent via Authorization header;
		// Clerk __session cookie is not supported for Firebase.)
		var token string
		authHeader := c.Get("Authorization")
		if authHeader != "" {
			token = strings.TrimPrefix(authHeader, "Bearer ")
			if token == authHeader {
				// No "Bearer " prefix found — format is invalid
				return fiber.NewError(fiber.StatusUnauthorized, "invalid authorization format, expected 'Bearer <token>'")
			}
		} else {
			token = c.Query("token")
			if token == "" {
				return fiber.NewError(fiber.StatusUnauthorized, "missing authorization header")
			}
		}

		reqCtx := RequestContext(c)

		// Try Firebase Auth first (mobile clients with email/password, Google, Apple).
		if firebaseAuthClient != nil && userResolver != nil {
			jwtCtx, cancel := context.WithTimeout(reqCtx, 3*time.Second)
			tokenInfo, verr := firebaseAuthClient.VerifyIDToken(jwtCtx, token)
			cancel()
			if verr == nil {
				firebaseUID := tokenInfo.UID
				userID, role, rerr := userResolver(reqCtx, firebaseUID)
				if rerr != nil || userID == "" {
					return fiber.NewError(fiber.StatusUnauthorized, "user not found")
				}
				c.Locals(string(UserIDKey), userID)
				c.Locals(string(AthleteIDKey), userID)
				c.Locals(string(UserRoleKey), role)
				// session_claims not populated for Firebase; leave nil.
				return c.Next()
			}
			// Firebase verification failed — fall through to Clerk below.
		}

		// Fall back to Clerk JWT verification (web clients).
		if clerkSecretKey == "" {
			return fiber.NewError(fiber.StatusUnauthorized, "no auth provider configured")
		}

		// Verify the JWT using Clerk's JWKS-based verification
		jwtCtx, cancel := context.WithTimeout(reqCtx, 3*time.Second)
		claims, err := jwt.Verify(jwtCtx, &jwt.VerifyParams{
			Token: token,
		})
		cancel()
		if err != nil {
			log := logger.L()
			log.Error("JWT verification failed", zap.Error(err), zap.String("token_preview", token[:min(20, len(token))]+"..."))
			return fiber.NewError(fiber.StatusUnauthorized, "invalid or expired token")
		}

		// Extract user ID from the subject claim
		userID := claims.Subject
		if userID == "" {
			return fiber.NewError(fiber.StatusUnauthorized, "token missing subject claim")
		}

		// Extract role: prefer organization role, fall back to custom claims, then Clerk API
		role := "athlete" // default role
		if claims.ActiveOrganizationRole != "" {
			// Clerk org roles are prefixed with "org:", strip it for app use
			role = strings.TrimPrefix(claims.ActiveOrganizationRole, "org:")
		} else if claims.Custom != nil {
			// Check custom claims for a role (set via Clerk public metadata in JWT)
			if customMap, ok := claims.Custom.(map[string]interface{}); ok {
				if metadata, ok := customMap["publicMetadata"].(map[string]interface{}); ok {
					if r, ok := metadata["role"].(string); ok && r != "" {
						role = r
					}
				}
			}
		}

		// If role is still default, try cache then Clerk API
		if role == "athlete" {
			if cached, ok := getCachedRole(reqCtx, userID); ok {
				role = cached
			} else {
				role = fetchUserRole(reqCtx, userID)
			}
		}

		// Store values in Fiber context for downstream handlers
		c.Locals(string(UserIDKey), userID)
		c.Locals(string(AthleteIDKey), userID)
		c.Locals(string(UserRoleKey), role)
		c.Locals(string(SessionClaimsKey), claims)

		return c.Next()
	}
}

// GetUserID extracts the authenticated user's ID from Fiber context.
// Returns empty string if not set (caller should check RequireAuth ran first).
func GetUserID(c *fiber.Ctx) string {
	id, _ := c.Locals(string(UserIDKey)).(string)
	return id
}

// GetUserEmail extracts the authenticated user's email from Fiber context.
// Returns empty string if not set. Note: email is not extracted from JWT claims;
// use the Clerk Backend API to fetch it.
func GetUserEmail(c *fiber.Ctx) string {
	email, _ := c.Locals(string(UserEmailKey)).(string)
	return email
}

// GetUserRole extracts the authenticated user's role from Fiber context.
// Returns empty string if not set.
func GetUserRole(c *fiber.Ctx) string {
	role, _ := c.Locals(string(UserRoleKey)).(string)
	return role
}

// GetSessionClaims extracts the full Clerk session claims from Fiber context.
// Returns nil if not set.
func GetSessionClaims(c *fiber.Ctx) *clerk.SessionClaims {
	claims, _ := c.Locals(string(SessionClaimsKey)).(*clerk.SessionClaims)
	return claims
}

func min(a, b int) int {
	if a < b {
		return a
	}
	return b
}
