package user

import "testing"

func TestParseIdentityProvider(t *testing.T) {
	tests := []struct {
		name    string
		input   string
		want    IdentityProvider
		wantErr bool
	}{
		{"email", "email", IdentityProviderEmail, false},
		{"google", "google", IdentityProviderGoogle, false},
		{"apple", "apple", IdentityProviderApple, false},
		{"trims whitespace", "  google  ", IdentityProviderGoogle, false},
		{"lowercases", "Apple", IdentityProviderApple, false},
		{"rejects unknown provider", "facebook", "", true},
		{"rejects empty", "", "", true},
		{"rejects firebase raw provider name", "google.com", "", true},
		{"rejects password", "password", "", true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := ParseIdentityProvider(tt.input)
			if tt.wantErr {
				if err == nil {
					t.Fatalf("expected error for input %q", tt.input)
				}
				return
			}
			if err != nil {
				t.Fatalf("unexpected error: %v", err)
			}
			if got != tt.want {
				t.Fatalf("got %q, want %q", got, tt.want)
			}
		})
	}
}

func TestUserIdentity_Validate(t *testing.T) {
	valid := UserIdentity{
		UserID:        "user-1",
		FirebaseUID:   "fb-uid-1",
		Provider:      IdentityProviderGoogle,
		ProviderID:    "google-account-1",
		Email:         "athlete@example.com",
		EmailVerified: true,
	}

	t.Run("accepts valid identity", func(t *testing.T) {
		if err := valid.Validate(); err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
	})

	tests := []struct {
		name   string
		mutate func(i *UserIdentity)
	}{
		{"missing user id", func(i *UserIdentity) { i.UserID = "" }},
		{"blank user id", func(i *UserIdentity) { i.UserID = "   " }},
		{"missing firebase uid", func(i *UserIdentity) { i.FirebaseUID = "" }},
		{"invalid provider", func(i *UserIdentity) { i.Provider = "facebook" }},
		{"missing provider id", func(i *UserIdentity) { i.ProviderID = "" }},
		{"missing email", func(i *UserIdentity) { i.Email = "" }},
	}
	for _, tt := range tests {
		t.Run("rejects "+tt.name, func(t *testing.T) {
			i := valid
			tt.mutate(&i)
			if err := i.Validate(); err == nil {
				t.Fatalf("expected error when %s", tt.name)
			}
		})
	}

	t.Run("accepts email_verified=false", func(t *testing.T) {
		i := valid
		i.EmailVerified = false
		if err := i.Validate(); err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
	})
}

func TestIdentityProvider_String(t *testing.T) {
	if IdentityProviderEmail.String() != "email" {
		t.Fatal("email provider string mismatch")
	}
	if IdentityProviderGoogle.String() != "google" {
		t.Fatal("google provider string mismatch")
	}
	if IdentityProviderApple.String() != "apple" {
		t.Fatal("apple provider string mismatch")
	}
}
