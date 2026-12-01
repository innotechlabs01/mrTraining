package authregister

import (
	"context"
	"errors"
	"testing"

	domaininvite "github.com/innotechlabs01/mr-training-api/internal/domain/invite"
	domainuser "github.com/innotechlabs01/mr-training-api/internal/domain/user"

	apperrors "github.com/innotechlabs01/mr-training-api/internal/errors"
)

// --- fakes ---

type fakeUsers struct {
	resolvedUserID string
	resolvedRole   string
	resolveErr     error
	resolveCalls   int
	gotProfile     domainuser.FirebaseProfile
	identities     []domainuser.UserIdentity
	identityErr    error
	athleteCalls   int
	gotAthleteArgs [3]string
	coach          *domainuser.Coach
	coachErr       error
	gotCoachID     string
	coachesByID    map[string]*domainuser.Coach
}

func (f *fakeUsers) ResolveFirebaseUser(_ context.Context, p domainuser.FirebaseProfile) (string, string, error) {
	f.resolveCalls++
	f.gotProfile = p
	if f.resolveErr != nil {
		return "", "", f.resolveErr
	}
	id := f.resolvedUserID
	if id == "" {
		id = "user-1"
	}
	role := f.resolvedRole
	if role == "" {
		role = "athlete"
	}
	return id, role, nil
}

func (f *fakeUsers) UpsertUserIdentity(_ context.Context, i domainuser.UserIdentity) error {
	f.identities = append(f.identities, i)
	return f.identityErr
}

func (f *fakeUsers) EnsureAthleteProfile(_ context.Context, userID, email, name string) error {
	f.athleteCalls++
	f.gotAthleteArgs = [3]string{userID, email, name}
	return nil
}

func (f *fakeUsers) GetCoach(_ context.Context, userID string) (*domainuser.Coach, error) {
	f.gotCoachID = userID
	if f.coachesByID != nil {
		if c, ok := f.coachesByID[userID]; ok {
			return c, nil
		}
		return nil, errors.New("not found")
	}
	if f.coachErr != nil {
		return nil, f.coachErr
	}
	if f.coach == nil {
		return nil, errors.New("not found")
	}
	return f.coach, nil
}

// Unused user.Repository methods.
func (f *fakeUsers) GetByID(context.Context, string) (*domainuser.User, error)    { return nil, nil }
func (f *fakeUsers) GetByEmail(context.Context, string) (*domainuser.User, error) { return nil, nil }
func (f *fakeUsers) Create(context.Context, *domainuser.User) error               { return nil }
func (f *fakeUsers) Update(context.Context, *domainuser.User) error               { return nil }
func (f *fakeUsers) GetAthleteProfile(context.Context, string) (*domainuser.AthleteProfile, error) {
	return nil, nil
}
func (f *fakeUsers) ListCoaches(context.Context) ([]*domainuser.Coach, error) { return nil, nil }
func (f *fakeUsers) ListAthletesByCoach(context.Context, string) ([]*domainuser.AthleteProfile, error) {
	return nil, nil
}
func (f *fakeUsers) UpdateAthleteProfile(context.Context, string, *domainuser.AthleteProfile) error {
	return nil
}
func (f *fakeUsers) UpdateCoachOnboarding(context.Context, string, *domainuser.Coach) error {
	return nil
}
func (f *fakeUsers) EnsureUser(context.Context, string, string, string, string) error { return nil }
func (f *fakeUsers) EnsureCoach(context.Context, string, string, string) error        { return nil }
func (f *fakeUsers) CoachExists(context.Context, string) (bool, error)                { return false, nil }
func (f *fakeUsers) AthleteProfileExists(context.Context, string) (bool, error)       { return false, nil }
func (f *fakeUsers) SoftDeleteUser(context.Context, string) error                     { return nil }

type fakeInvites struct {
	pending   *domaininvite.PendingInvite
	findErr   error
	gotCode   string
	linked    [3]string
	linkCalls int
	linkErr   error
}

func (f *fakeInvites) FindPendingInviteByCoachCode(_ context.Context, code string) (*domaininvite.PendingInvite, error) {
	f.gotCode = code
	if f.findErr != nil {
		return nil, f.findErr
	}
	return f.pending, nil
}

func (f *fakeInvites) LinkAthleteToCoach(_ context.Context, coachID, athleteID, acceptedInviteID string) error {
	f.linkCalls++
	f.linked = [3]string{coachID, athleteID, acceptedInviteID}
	return f.linkErr
}

// Unused invite.Repository methods.
func (f *fakeInvites) GetByCode(context.Context, string) (*domaininvite.Invite, error) {
	return nil, nil
}
func (f *fakeInvites) AcceptInvite(context.Context, string, string) (*domaininvite.AcceptResult, error) {
	return nil, nil
}
func (f *fakeInvites) ValidateCode(context.Context, string) (bool, error)            { return false, nil }
func (f *fakeInvites) GetCoachIDByAthleteID(context.Context, string) (string, error) { return "", nil }
func (f *fakeInvites) CreatePendingInvite(context.Context, *domaininvite.PendingInvite) error {
	return nil
}
func (f *fakeInvites) UpsertCoachCodeInvite(context.Context, *domaininvite.PendingInvite) error {
	return nil
}

func activeCoach(id string) *domainuser.Coach { return &domainuser.Coach{ID: id, IsActive: true} }

func validCommand() Command {
	return Command{
		FirebaseUID:   "fb-1",
		Email:         "ath@example.com",
		EmailVerified: true,
		DisplayName:   "Athlete One",
		CoachCode:     "mr-test1",
		Provider:      domainuser.FirebaseProviderPassword,
	}
}

// --- tests ---

func TestRegisterWithCode_PendingInviteLinksAndAccepts(t *testing.T) {
	users := &fakeUsers{}
	invites := &fakeInvites{
		pending: &domaininvite.PendingInvite{ID: "inv-1", CoachID: "coach-1", Email: "ath@example.com", Status: "pending", CoachCode: "MR-TEST1"},
	}
	// active coach lookup hits users.GetCoach
	users.coachesByID = map[string]*domainuser.Coach{"coach-1": activeCoach("coach-1")}
	svc := NewService(users, invites)

	res, err := svc.RegisterWithCode(context.Background(), validCommand())
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	if !res.CoachCodeValid {
		t.Fatal("expected coachCodeValid=true")
	}
	if res.CoachID == nil || *res.CoachID != "coach-1" {
		t.Fatalf("expected coachId=coach-1, got %v", res.CoachID)
	}
	if res.UserID != "user-1" || res.Role != "athlete" {
		t.Fatalf("unexpected user identity: %+v", res)
	}
	// code normalized
	if invites.gotCode != "MR-TEST1" {
		t.Fatalf("expected normalized coach code MR-TEST1, got %q", invites.gotCode)
	}
	// link inserted + pending invite accepted; token-derived athlete id
	if invites.linkCalls != 1 || invites.linked != [3]string{"coach-1", "user-1", "inv-1"} {
		t.Fatalf("unexpected link args: %+v calls=%d", invites.linked, invites.linkCalls)
	}
	// JIT provisioning + identity + athlete profile
	if users.resolveCalls != 1 || users.gotProfile.FirebaseUID != "fb-1" || users.gotProfile.Email != "ath@example.com" || !users.gotProfile.EmailVerified {
		t.Fatalf("JIT provisioning not called correctly: %+v", users.gotProfile)
	}
	if len(users.identities) != 1 {
		t.Fatalf("expected 1 user identity upsert, got %d", len(users.identities))
	}
	ident := users.identities[0]
	if ident.UserID != "user-1" || ident.FirebaseUID != "fb-1" || ident.Provider != domainuser.IdentityProviderEmail || ident.ProviderID != "ath@example.com" || ident.Email != "ath@example.com" || !ident.EmailVerified {
		t.Fatalf("unexpected identity: %+v", ident)
	}
	if users.athleteCalls != 1 || users.gotAthleteArgs != [3]string{"user-1", "ath@example.com", "Athlete One"} {
		t.Fatalf("athlete profile not ensured: %+v", users.gotAthleteArgs)
	}
}

func TestRegisterWithCode_PendingInviteEmailMatchIsCaseInsensitive(t *testing.T) {
	users := &fakeUsers{coachesByID: map[string]*domainuser.Coach{"coach-1": activeCoach("coach-1")}}
	invites := &fakeInvites{pending: &domaininvite.PendingInvite{ID: "inv-1", CoachID: "coach-1", Email: "  ATH@Example.com ", Status: "pending"}}
	svc := NewService(users, invites)

	res, err := svc.RegisterWithCode(context.Background(), validCommand())
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !res.CoachCodeValid || invites.linkCalls != 1 || invites.linked[2] != "inv-1" {
		t.Fatalf("email-matched invite should accept: %+v linked=%+v", res, invites.linked)
	}
}

// F2: a pending invite addressed to a DIFFERENT email must not be accepted
// nor marked accepted nor linked, even when the coach code is valid.
func TestRegisterWithCode_PendingInviteEmailMismatchNotAccepted(t *testing.T) {
	users := &fakeUsers{coachesByID: map[string]*domainuser.Coach{"coach-1": activeCoach("coach-1")}}
	invites := &fakeInvites{pending: &domaininvite.PendingInvite{ID: "inv-1", CoachID: "coach-1", Email: "victim@example.com", Status: "pending", CoachCode: "MR-TEST1"}}
	svc := NewService(users, invites)

	cmd := validCommand() // authenticated as ath@example.com
	res, err := svc.RegisterWithCode(context.Background(), cmd)
	if err != nil {
		t.Fatalf("email mismatch must not fail registration: %v", err)
	}
	if res.CoachCodeValid {
		t.Fatal("email-mismatched invite must not be valid")
	}
	if res.CoachID != nil {
		t.Fatalf("no coach link on email mismatch, got %v", *res.CoachID)
	}
	if invites.linkCalls != 0 {
		t.Fatalf("invite must not be accepted/linked on email mismatch: %+v", invites.linked)
	}
	// athlete is still provisioned
	if users.resolveCalls != 1 {
		t.Fatal("athlete should still be provisioned")
	}
}

// F2: link-only coach-code invites (no email) are not email-bound.
func TestRegisterWithCode_LinkOnlyInviteNotEmailBound(t *testing.T) {
	users := &fakeUsers{coachesByID: map[string]*domainuser.Coach{"coach-1": activeCoach("coach-1")}}
	invites := &fakeInvites{pending: &domaininvite.PendingInvite{ID: "inv-1", CoachID: "coach-1", Email: "", Status: "pending"}}
	svc := NewService(users, invites)

	res, err := svc.RegisterWithCode(context.Background(), validCommand())
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !res.CoachCodeValid || invites.linkCalls != 1 {
		t.Fatalf("link-only invite should accept: %+v", res)
	}
}

func TestRegisterWithCode_AuthenticatedCoachWithoutPendingInvite(t *testing.T) {
	users := &fakeUsers{coachesByID: map[string]*domainuser.Coach{"coach-9": activeCoach("coach-9")}}
	invites := &fakeInvites{} // no pending invite
	svc := NewService(users, invites)

	cmd := validCommand()
	cmd.CoachCode = "ANYTHING"
	cmd.AuthenticatedCoachID = "coach-9"

	res, err := svc.RegisterWithCode(context.Background(), cmd)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !res.CoachCodeValid || res.CoachID == nil || *res.CoachID != "coach-9" {
		t.Fatalf("authenticated coach should be valid: %+v", res)
	}
	// no pending invite id to accept; athlete id token-derived
	if invites.linkCalls != 1 || invites.linked != [3]string{"coach-9", "user-1", ""} {
		t.Fatalf("unexpected link args: %+v", invites.linked)
	}
}

func TestRegisterWithCode_PendingInvitePreferredOverAuthenticatedCoach(t *testing.T) {
	users := &fakeUsers{coachesByID: map[string]*domainuser.Coach{
		"coach-1": activeCoach("coach-1"),
		"coach-9": activeCoach("coach-9"),
	}}
	invites := &fakeInvites{pending: &domaininvite.PendingInvite{ID: "inv-1", CoachID: "coach-1", Email: "ath@example.com", Status: "pending"}}
	svc := NewService(users, invites)

	cmd := validCommand()
	cmd.AuthenticatedCoachID = "coach-9"
	res, err := svc.RegisterWithCode(context.Background(), cmd)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if res.CoachID == nil || *res.CoachID != "coach-1" {
		t.Fatalf("pending invite coach should win: %+v", res)
	}
	if invites.linked[2] != "inv-1" {
		t.Fatalf("pending invite should be accepted: %+v", invites.linked)
	}
}

func TestRegisterWithCode_InvalidCoachCodeNotBlocking(t *testing.T) {
	users := &fakeUsers{}     // no coach
	invites := &fakeInvites{} // no pending invite
	svc := NewService(users, invites)

	res, err := svc.RegisterWithCode(context.Background(), validCommand())
	if err != nil {
		t.Fatalf("invalid code must not fail registration: %v", err)
	}
	if res.CoachCodeValid {
		t.Fatal("expected coachCodeValid=false")
	}
	if res.CoachID != nil {
		t.Fatalf("expected nil coachId, got %v", *res.CoachID)
	}
	if invites.linkCalls != 0 {
		t.Fatal("no link should be created for invalid code")
	}
	// user still provisioned
	if users.resolveCalls != 1 || len(users.identities) != 1 {
		t.Fatal("user should still be provisioned")
	}
}

// F2 + invalid-code-non-blocking-only: an empty/unknown coach code is an
// invalid code, not a hard failure.
func TestRegisterWithCode_EmptyCoachCodeInvalidNonBlocking(t *testing.T) {
	users := &fakeUsers{}
	invites := &fakeInvites{}
	svc := NewService(users, invites)

	cmd := validCommand()
	cmd.CoachCode = "   "
	res, err := svc.RegisterWithCode(context.Background(), cmd)
	if err != nil {
		t.Fatalf("empty code must not fail registration: %v", err)
	}
	if res.CoachCodeValid || invites.linkCalls != 0 {
		t.Fatalf("empty code invalid: %+v", res)
	}
}

func TestRegisterWithCode_InactiveCoachRejected(t *testing.T) {
	users := &fakeUsers{coachesByID: map[string]*domainuser.Coach{"coach-1": {ID: "coach-1", IsActive: false}}}
	invites := &fakeInvites{pending: &domaininvite.PendingInvite{ID: "inv-1", CoachID: "coach-1", Email: "ath@example.com", Status: "pending"}}
	svc := NewService(users, invites)

	res, err := svc.RegisterWithCode(context.Background(), validCommand())
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if res.CoachCodeValid || invites.linkCalls != 0 {
		t.Fatalf("inactive coach must not link: %+v", res)
	}
}

func TestRegisterWithCode_AuthenticatedAthleteNotCoach(t *testing.T) {
	users := &fakeUsers{coachesByID: map[string]*domainuser.Coach{}} // no coach rows
	invites := &fakeInvites{}
	svc := NewService(users, invites)

	cmd := validCommand()
	cmd.AuthenticatedCoachID = "athlete-1"
	res, err := svc.RegisterWithCode(context.Background(), cmd)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if res.CoachCodeValid || invites.linkCalls != 0 {
		t.Fatalf("authenticated athlete must not satisfy coach validation: %+v", res)
	}
}

func TestRegisterWithCode_RequiredFields(t *testing.T) {
	svc := NewService(&fakeUsers{}, &fakeInvites{})
	base := validCommand()

	cases := map[string]Command{
		"missing firebase_uid": {Email: base.Email, EmailVerified: true, DisplayName: base.DisplayName, CoachCode: base.CoachCode},
		"missing email":        {FirebaseUID: base.FirebaseUID, EmailVerified: true, DisplayName: base.DisplayName, CoachCode: base.CoachCode},
	}
	for name, cmd := range cases {
		t.Run(name, func(t *testing.T) {
			if _, err := svc.RegisterWithCode(context.Background(), cmd); err == nil {
				t.Fatal("expected validation error")
			}
		})
	}
}

// F1: unverified email is rejected even if everything else is valid.
func TestRegisterWithCode_UnverifiedEmailRejected(t *testing.T) {
	users := &fakeUsers{}
	invites := &fakeInvites{}
	svc := NewService(users, invites)

	cmd := validCommand()
	cmd.EmailVerified = false
	if _, err := svc.RegisterWithCode(context.Background(), cmd); err == nil {
		t.Fatal("expected error for unverified email")
	}
	if users.resolveCalls != 0 {
		t.Fatal("unverified email must not provision user")
	}
	if invites.linkCalls != 0 {
		t.Fatal("unverified email must not link coach")
	}
}

func TestRegisterWithCode_ProvisioningErrorSurfaces(t *testing.T) {
	users := &fakeUsers{resolveErr: errors.New("db down")}
	svc := NewService(users, &fakeInvites{})
	if _, err := svc.RegisterWithCode(context.Background(), validCommand()); err == nil {
		t.Fatal("expected error when provisioning fails")
	}
}

func TestNormalizeCoachCode(t *testing.T) {
	if got := NormalizeCoachCode("  mr-test1 \n"); got != "MR-TEST1" {
		t.Fatalf("got %q", got)
	}
}

func TestInviteEmailMatches(t *testing.T) {
	cases := []struct {
		name   string
		invite string
		auth   string
		want   bool
	}{
		{"exact", "a@x.com", "a@x.com", true},
		{"case insensitive", "A@X.com", "a@x.com", true},
		{"trim space", " a@x.com ", "a@x.com", true},
		{"mismatch", "a@x.com", "b@x.com", false},
		{"empty invite not bound", "", "a@x.com", true},
		{"empty auth rejected", "a@x.com", "", false},
		{"empty auth + empty invite rejected", "", "", false},
	}
	for _, tt := range cases {
		t.Run(tt.name, func(t *testing.T) {
			if got := inviteEmailMatches(tt.invite, tt.auth); got != tt.want {
				t.Fatalf("inviteEmailMatches(%q,%q)=%v want %v", tt.invite, tt.auth, got, tt.want)
			}
		})
	}
}

// Security: is_active=0 user is rejected (403) in register-with-code.
func TestRegisterWithCode_InactiveUserRejected(t *testing.T) {
	users := &fakeUsers{
		resolveErr: apperrors.Forbidden("user is not active"),
	}
	invites := &fakeInvites{}
	svc := NewService(users, invites)

	cmd := validCommand()
	_, err := svc.RegisterWithCode(context.Background(), cmd)
	if err == nil {
		t.Fatal("expected error for inactive user")
	}
	var appErr *apperrors.AppError
	if !errors.As(err, &appErr) || appErr.Status != 403 {
		t.Fatalf("expected 403 Forbidden for inactive user, got %v", err)
	}
	if users.resolveCalls != 1 {
		t.Fatal("resolve should be called even for inactive user (to detect inactivity)")
	}
	if invites.linkCalls != 0 {
		t.Fatal("inactive user must not link coach")
	}
}
