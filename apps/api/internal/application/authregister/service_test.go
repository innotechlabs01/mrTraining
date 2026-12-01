package authregister

import (
	"context"
	"errors"
	"testing"

	domaininvite "github.com/innotechlabs01/mr-training-api/internal/domain/invite"
	domainuser "github.com/innotechlabs01/mr-training-api/internal/domain/user"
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
		FirebaseUID: "fb-1",
		Email:       "ath@example.com",
		DisplayName: "Athlete One",
		CoachCode:   "mr-test1",
	}
}

// --- tests ---

func TestRegisterWithCode_PendingInviteLinksAndAccepts(t *testing.T) {
	users := &fakeUsers{}
	invites := &fakeInvites{
		pending: &domaininvite.PendingInvite{ID: "inv-1", CoachID: "coach-1", Status: "pending", CoachCode: "MR-TEST1"},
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
	// link inserted + pending invite accepted
	if invites.linkCalls != 1 || invites.linked != [3]string{"coach-1", "user-1", "inv-1"} {
		t.Fatalf("unexpected link args: %+v calls=%d", invites.linked, invites.linkCalls)
	}
	// JIT provisioning + identity + athlete profile
	if users.resolveCalls != 1 || users.gotProfile.FirebaseUID != "fb-1" || users.gotProfile.Email != "ath@example.com" {
		t.Fatalf("JIT provisioning not called correctly: %+v", users.gotProfile)
	}
	if len(users.identities) != 1 {
		t.Fatalf("expected 1 user identity upsert, got %d", len(users.identities))
	}
	ident := users.identities[0]
	if ident.UserID != "user-1" || ident.FirebaseUID != "fb-1" || ident.Provider != domainuser.IdentityProviderEmail || ident.ProviderID != "ath@example.com" || ident.Email != "ath@example.com" {
		t.Fatalf("unexpected identity: %+v", ident)
	}
	if users.athleteCalls != 1 || users.gotAthleteArgs != [3]string{"user-1", "ath@example.com", "Athlete One"} {
		t.Fatalf("athlete profile not ensured: %+v", users.gotAthleteArgs)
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
	// no pending invite id to accept
	if invites.linkCalls != 1 || invites.linked != [3]string{"coach-9", "user-1", ""} {
		t.Fatalf("unexpected link args: %+v", invites.linked)
	}
}

func TestRegisterWithCode_PendingInvitePreferredOverAuthenticatedCoach(t *testing.T) {
	users := &fakeUsers{coachesByID: map[string]*domainuser.Coach{
		"coach-1": activeCoach("coach-1"),
		"coach-9": activeCoach("coach-9"),
	}}
	invites := &fakeInvites{pending: &domaininvite.PendingInvite{ID: "inv-1", CoachID: "coach-1", Status: "pending"}}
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

func TestRegisterWithCode_InactiveCoachRejected(t *testing.T) {
	users := &fakeUsers{coachesByID: map[string]*domainuser.Coach{"coach-1": {ID: "coach-1", IsActive: false}}}
	invites := &fakeInvites{pending: &domaininvite.PendingInvite{ID: "inv-1", CoachID: "coach-1", Status: "pending"}}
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
		"missing firebase_uid": {Email: base.Email, DisplayName: base.DisplayName, CoachCode: base.CoachCode},
		"missing email":        {FirebaseUID: base.FirebaseUID, DisplayName: base.DisplayName, CoachCode: base.CoachCode},
		"missing coach_code":   {FirebaseUID: base.FirebaseUID, Email: base.Email, DisplayName: base.DisplayName},
		"blank coach_code":     {FirebaseUID: base.FirebaseUID, Email: base.Email, DisplayName: base.DisplayName, CoachCode: "   "},
	}
	for name, cmd := range cases {
		t.Run(name, func(t *testing.T) {
			if _, err := svc.RegisterWithCode(context.Background(), cmd); err == nil {
				t.Fatal("expected validation error")
			}
		})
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
