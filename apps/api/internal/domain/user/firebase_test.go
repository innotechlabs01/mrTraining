package user

import "testing"

func TestParseFirebaseProvider(t *testing.T) {
	tests := []struct {
		name           string
		signInProvider string
		want           IdentityProvider
	}{
		{"firebase password", FirebaseProviderPassword, IdentityProviderEmail},
		{"firebase emailLink", FirebaseProviderEmailLink, IdentityProviderEmail},
		{"firebase google", FirebaseProviderGoogle, IdentityProviderGoogle},
		{"firebase apple", FirebaseProviderApple, IdentityProviderApple},
		{"google case insensitive", "GOOGLE.COM", IdentityProviderGoogle},
		{"apple case insensitive", "Apple.com", IdentityProviderApple},
		{"unknown provider falls back to email", "phone", IdentityProviderEmail},
		{"custom provider falls back to email", "custom", IdentityProviderEmail},
		{"anonymous falls back to email", "anonymous", IdentityProviderEmail},
		{"empty falls back to email", "", IdentityProviderEmail},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := ParseFirebaseProvider(tt.signInProvider); got != tt.want {
				t.Fatalf("ParseFirebaseProvider(%q) = %q, want %q", tt.signInProvider, got, tt.want)
			}
		})
	}
}
