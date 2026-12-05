package user

import "strings"

// Firebase sign-in provider values (Firebase Auth `firebase.sign_in_provider`).
const (
	// FirebaseProviderPassword is email/password authentication.
	FirebaseProviderPassword = "password"
	// FirebaseProviderEmailLink is passwordless email-link authentication.
	FirebaseProviderEmailLink = "emailLink"
	// FirebaseProviderGoogle is Google OAuth authentication.
	FirebaseProviderGoogle = "google.com"
	// FirebaseProviderApple is Sign in with Apple authentication.
	FirebaseProviderApple = "apple.com"
)

// FirebaseProfile carries verified identity claims from a Firebase ID token.
// It is the input for just-in-time provisioning of a users row plus a
// user_identities row. See T-001.11.
type FirebaseProfile struct {
	FirebaseUID   string // Firebase Auth UID (`sub`/`uid` claim)
	Email         string // `email` claim; may be empty for providers without email
	Name          string // `name` claim; may be empty
	EmailVerified bool   // `email_verified` claim
	Provider      string // raw Firebase `firebase.sign_in_provider`
	ProviderID    string // provider-specific account id (`firebase.identities`), may be empty
}

// ParseFirebaseProvider maps a Firebase `sign_in_provider` value to a
// user_identities IdentityProvider. Unknown providers fall back to
// IdentityProviderEmail so provisioning never violates the
// user_identities.provider CHECK constraint.
func ParseFirebaseProvider(signInProvider string) IdentityProvider {
	switch strings.TrimSpace(strings.ToLower(signInProvider)) {
	case FirebaseProviderGoogle:
		return IdentityProviderGoogle
	case FirebaseProviderApple:
		return IdentityProviderApple
	default:
		// password, emailLink, custom, phone, anonymous, unknown, ...
		return IdentityProviderEmail
	}
}
