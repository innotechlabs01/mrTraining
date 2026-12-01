// Package middleware provides Fiber HTTP middleware for cross-cutting concerns.
package middleware

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"sync"
	"time"

	"firebase.google.com/go/v4/auth"
	"github.com/clerk/clerk-sdk-go/v2"
	"github.com/clerk/clerk-sdk-go/v2/jwt"
	"github.com/clerk/clerk-sdk-go/v2/user"
	"github.com/gofiber/fiber/v2"
	"go.uber.org/zap"

	apperrors "github.com/innotechlabs01/mr-training-api/internal/errors"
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
	// FirebaseIdentityKey is the context key for the verified Firebase
	// identity (claims) when authentication used a Firebase ID token.
	// Nil/absent for Clerk-authenticated requests.
	FirebaseIdentityKey contextKey = "firebase_identity"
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
	firebaseAuthClient FirebaseVerifier
	// userResolver resuelve una identidad Firebase verificada a (userID, role)
	// consultando la BD; aplica just-in-time provisioning si no existe users.
	userResolver func(ctx context.Context, identity FirebaseIdentity) (userID, role string, err error)
)

// FirebaseVerifier verifies Firebase Auth ID tokens AND checks revocation.
// Satisfied by *firebase auth.Client; abstracted for testing.
type FirebaseVerifier interface {
	VerifyIDTokenAndCheckRevoked(ctx context.Context, idToken string) (*auth.Token, error)
}

// FirebaseIdentity carries the verified claims from a Firebase ID token
// relevant for user resolution and just-in-time provisioning.
type FirebaseIdentity struct {
	// FirebaseUID is the Firebase Auth UID (`sub`/`uid` claim).
	FirebaseUID string
	// Email is the `email` claim; empty when the provider issues none.
	Email string
	// Name is the `name` claim; empty when the provider issues none.
	Name string
	// EmailVerified mirrors the `email_verified` claim.
	EmailVerified bool
	// Provider is the raw Firebase `firebase.sign_in_provider`
	// (e.g. "password", "google.com", "apple.com").
	Provider string
	// ProviderID is the provider-specific account identifier from
	// `firebase.identities`; empty when not present.
	ProviderID string
}

// SetFirebaseAuth inicializa el verificador de Firebase Auth para verificar ID tokens
// de mobile. Llamar desde cmd/api/main.go tras inicializar la app de Firebase.
func SetFirebaseAuth(client FirebaseVerifier) {
	firebaseAuthClient = client
}

// SetUserResolver registra una función para resolver una identidad Firebase
// verificada a (userID, role) consultando la base de datos. Llamar desde
// cmd/api/main.go. La función debe aplicar just-in-time provisioning para
// usuarios Firebase nuevos (no devolver 401 "user not found").
func SetUserResolver(fn func(ctx context.Context, identity FirebaseIdentity) (userID, role string, err error)) {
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

// clerkActiveChecker verifies a Clerk-authenticated user is active
// (users.is_active = 1) before allowing the request through RequireAuth.
var clerkActiveChecker func(ctx context.Context, userID string) (bool, error)

// SetClerkActiveChecker registers a DB-backed check for Clerk user active
// status. Enforced in the Clerk fallback path of RequireAuth (T-001.21 item 2).
func SetClerkActiveChecker(fn func(ctx context.Context, userID string) (bool, error)) {
	clerkActiveChecker = fn
}

// currentUserIDSetter sets app.current_user_id in the Postgres session for
// RLS enforcement on user_identities and other RLS-protected tables.
var currentUserIDSetter func(ctx context.Context, userID string) error

// SetCurrentUserIDSetter registers a function that sets the RLS user context
// for the current request. Called from RequireAuth after successful auth
// (T-001.21 item 3).
func SetCurrentUserIDSetter(fn func(ctx context.Context, userID string) error) {
	currentUserIDSetter = fn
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
		if err := Authenticate(c, clerkSecretKey); err != nil {
			return err
		}
		return c.Next()
	}
}

// OptionalAuth attempts authentication when a token is present but never
// rejects the request: handlers downstream see populated context values when
// the token verifies, and an unauthenticated request otherwise. Used by public
// endpoints that have an extra capability for authenticated callers.
func OptionalAuth(clerkSecretKey string) fiber.Handler {
	if clerkSecretKey != "" {
		clerk.SetKey(clerkSecretKey)
	}

	return func(c *fiber.Ctx) error {
		if c.Get("Authorization") != "" || c.Query("token") != "" {
			_ = Authenticate(c, clerkSecretKey) // best-effort; never rejects
		}
		return c.Next()
	}
}

// Authenticate verifies the request token (Firebase first, then Clerk JWT) and
// populates the Fiber context (user_id, user_role, session_claims, ...). It
// does NOT advance the handler chain. Returns an error when unauthenticated.
func Authenticate(c *fiber.Ctx, clerkSecretKey string) error {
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
		tokenInfo, verr := firebaseAuthClient.VerifyIDTokenAndCheckRevoked(jwtCtx, token)
		cancel()
		if verr == nil {
			identity := firebaseIdentityFromToken(tokenInfo)
			// Security: require verified email BEFORE just-in-time provisioning.
			// An unverified email must return 403 without creating users/user_identities rows.
			if !identity.EmailVerified {
				return fiber.NewError(fiber.StatusForbidden, "email not verified")
			}
			userID, role, rerr := userResolver(reqCtx, identity)
			if rerr != nil {
				// Distinguish inactive-user (403) from not-found (401).
				var appErr *apperrors.AppError
				if errors.As(rerr, &appErr) && appErr.Status == fiber.StatusForbidden {
					return fiber.NewError(fiber.StatusForbidden, appErr.Message)
				}
				return fiber.NewError(fiber.StatusUnauthorized, "user not found")
			}
			if userID == "" {
				return fiber.NewError(fiber.StatusUnauthorized, "user not found")
			}
			c.Locals(string(UserIDKey), userID)
			c.Locals(string(AthleteIDKey), userID)
			c.Locals(string(UserRoleKey), role)
			// Expose the verified Firebase claims so handlers can derive
			// identity (Firebase UID, verified email) from the token rather
			// than trusting request bodies. session_claims (Clerk) not
			// populated for Firebase; leave nil.
			c.Locals(string(FirebaseIdentityKey), identity)
			if identity.Email != "" {
				c.Locals(string(UserEmailKey), identity.Email)
			}
			// RLS FORCED: set app.current_user_id so RLS on user_identities and
			// other RLS-protected tables is enforced for this request
			// (T-001.21 item 3).
			if currentUserIDSetter != nil {
				if rerr := currentUserIDSetter(reqCtx, userID); rerr != nil {
					return fiber.NewError(fiber.StatusInternalServerError, "failed to set user context")
				}
			}
			return nil
		}
		// Firebase verification failed. A revoked ID token must be rejected
		// (401) rather than falling through to Clerk (T-001.21 item 1).
		// The Firebase Admin SDK returns an error whose message contains
		// "revoked" for revoked/disabled ID tokens.
		if verr != nil && strings.Contains(verr.Error(), "revoked") {
			return fiber.NewError(fiber.StatusUnauthorized, "firebase id token revoked")
		}
		// Any other Firebase verification failure — fall through to Clerk below.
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

	// Clerk: enforce users.is_active = 1. Inactive Clerk users are rejected
	// (T-001.21 item 2). Clerk users with is_active = 1 remain supported.
	if clerkActiveChecker != nil {
		active, err := clerkActiveChecker(reqCtx, userID)
		if err != nil {
			return fiber.NewError(fiber.StatusInternalServerError, "failed to verify user status")
		}
		if !active {
			return fiber.NewError(fiber.StatusForbidden, "user is not active")
		}
	}

	// RLS FORCED: set app.current_user_id so RLS on user_identities and other
	// RLS-protected tables is enforced for this request (T-001.21 item 3).
	if currentUserIDSetter != nil {
		if rerr := currentUserIDSetter(reqCtx, userID); rerr != nil {
			return fiber.NewError(fiber.StatusInternalServerError, "failed to set user context")
		}
	}

	return nil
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

// GetFirebaseIdentity returns the verified Firebase identity populated when
// authentication used a verified Firebase ID token. Returns nil for
// Clerk-authenticated requests or unauthenticated callers. The returned value
// is a copy; callers must not mutate shared middleware state.
func GetFirebaseIdentity(c *fiber.Ctx) *FirebaseIdentity {
	identity, ok := c.Locals(string(FirebaseIdentityKey)).(FirebaseIdentity)
	if !ok {
		return nil
	}
	return &identity
}

// GetSessionClaims extracts the full Clerk session claims from Fiber context.
// Returns nil if not set.
func GetSessionClaims(c *fiber.Ctx) *clerk.SessionClaims {
	claims, _ := c.Locals(string(SessionClaimsKey)).(*clerk.SessionClaims)
	return claims
}

// firebaseIdentityFromToken extracts user-resolution claims from a verified
// Firebase ID token. Standard claims (email, name, email_verified) live in
// token.Claims; provider data lives in token.Firebase.
func firebaseIdentityFromToken(token *auth.Token) FirebaseIdentity {
	identity := FirebaseIdentity{
		FirebaseUID: token.UID,
		Provider:    token.Firebase.SignInProvider,
	}
	if identity.FirebaseUID == "" {
		identity.FirebaseUID = token.Subject
	}
	if email, ok := token.Claims["email"].(string); ok {
		identity.Email = email
	}
	if name, ok := token.Claims["name"].(string); ok {
		identity.Name = name
	}
	if verified, ok := token.Claims["email_verified"].(bool); ok {
		identity.EmailVerified = verified
	}
	identity.ProviderID = firebaseProviderID(token, identity.Provider, identity.Email, identity.FirebaseUID)
	return identity
}

// firebaseProviderID returns the provider-specific account identifier from
// token.Firebase.Identities (e.g. identities["google.com"][0]), falling back
// to email, then to the Firebase UID.
func firebaseProviderID(token *auth.Token, provider, email, firebaseUID string) string {
	if raw, ok := token.Firebase.Identities[provider]; ok {
		if list, ok := raw.([]interface{}); ok && len(list) > 0 {
			if id, ok := list[0].(string); ok && id != "" {
				return id
			}
		}
	}
	if email != "" {
		return email
	}
	return firebaseUID
}

func min(a, b int) int {
	if a < b {
		return a
	}
	return b
}
