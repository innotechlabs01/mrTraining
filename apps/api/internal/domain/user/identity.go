// Package user defines the core user domain entities for the MR Training API.
// This file holds the external-identity value object stored in user_identities.
package user

import (
	"fmt"
	"strings"
)

// IdentityProvider identifies the authentication provider that issued a user identity.
// Valid providers match the user_identities.provider CHECK constraint.
type IdentityProvider string

const (
	// IdentityProviderEmail is email/password authentication (Firebase "password"/"emailLink").
	IdentityProviderEmail IdentityProvider = "email"
	// IdentityProviderGoogle is Google OAuth authentication (Firebase "google.com").
	IdentityProviderGoogle IdentityProvider = "google"
	// IdentityProviderApple is Sign in with Apple authentication (Firebase "apple.com").
	IdentityProviderApple IdentityProvider = "apple"
)

// validIdentityProviders lists all permitted provider values.
var validIdentityProviders = map[IdentityProvider]struct{}{
	IdentityProviderEmail:  {},
	IdentityProviderGoogle: {},
	IdentityProviderApple:  {},
}

// ParseIdentityProvider validates and returns an IdentityProvider.
func ParseIdentityProvider(s string) (IdentityProvider, error) {
	p := IdentityProvider(strings.TrimSpace(strings.ToLower(s)))
	if _, ok := validIdentityProviders[p]; !ok {
		return "", fmt.Errorf("invalid identity provider: %q (must be email, google, or apple)", s)
	}
	return p, nil
}

// String returns the provider value.
func (p IdentityProvider) String() string { return string(p) }

// UserIdentity links an internal user to an external authentication identity.
// It maps 1:1 to a row in public.user_identities.
type UserIdentity struct {
	UserID        string           // internal users.id
	FirebaseUID   string           // Firebase Auth UID
	Provider      IdentityProvider // email | google | apple
	ProviderID    string           // provider-specific account identifier
	Email         string           // email at the provider
	EmailVerified bool             // whether the provider verified the email
}

// Validate enforces the invariants required by the user_identities schema.
func (i UserIdentity) Validate() error {
	if strings.TrimSpace(i.UserID) == "" {
		return fmt.Errorf("user id is required")
	}
	if strings.TrimSpace(i.FirebaseUID) == "" {
		return fmt.Errorf("firebase uid is required")
	}
	if _, ok := validIdentityProviders[i.Provider]; !ok {
		return fmt.Errorf("invalid identity provider: %q (must be email, google, or apple)", string(i.Provider))
	}
	if strings.TrimSpace(i.ProviderID) == "" {
		return fmt.Errorf("provider id is required")
	}
	if strings.TrimSpace(i.Email) == "" {
		return fmt.Errorf("email is required")
	}
	return nil
}
