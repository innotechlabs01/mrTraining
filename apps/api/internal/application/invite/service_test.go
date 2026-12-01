package invite

import (
	"context"
	"testing"
	"time"

	"github.com/innotechlabs01/mr-training-api/internal/domain/invite"
)

type fakeRepo struct {
	upserted    *invite.PendingInvite
	pending     *invite.PendingInvite
	findErr     error
	linkCalls   int
	linked      [3]string // coachID, athleteID, acceptedInviteID
	linkErr     error
}

func (f *fakeRepo) GetByCode(context.Context, string) (*invite.Invite, error) { return nil, nil }
func (f *fakeRepo) AcceptInvite(context.Context, string, string) (*invite.AcceptResult, error) {
	return nil, nil
}
func (f *fakeRepo) ValidateCode(context.Context, string) (bool, error)            { return false, nil }
func (f *fakeRepo) GetCoachIDByAthleteID(context.Context, string) (string, error) { return "", nil }
func (f *fakeRepo) CreatePendingInvite(context.Context, *invite.PendingInvite) error {
	return nil
}
func (f *fakeRepo) FindPendingInviteByCoachCode(context.Context, string) (*invite.PendingInvite, error) {
	if f.findErr != nil {
		return nil, f.findErr
	}
	return f.pending, nil
}
func (f *fakeRepo) LinkAthleteToCoach(_ context.Context, coachID, athleteID, acceptedInviteID string) error {
	f.linkCalls++
	f.linked = [3]string{coachID, athleteID, acceptedInviteID}
	return f.linkErr
}
func (f *fakeRepo) UpsertCoachCodeInvite(_ context.Context, inv *invite.PendingInvite) error {
	f.upserted = inv
	return nil
}

func TestCreateCoachCodeInvite_NormalizesAndDefaults(t *testing.T) {
	repo := &fakeRepo{}
	svc := NewService(repo)

	if err := svc.CreateCoachCodeInvite(context.Background(), "coach-1", " mr-test1 ", ""); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	got := repo.upserted
	if got == nil {
		t.Fatal("expected upsert")
	}
	if got.CoachID != "coach-1" || got.CoachCode != "MR-TEST1" || got.Status != "pending" {
		t.Fatalf("unexpected invite: %+v", got)
	}
	if got.ID == "" || got.ExpiresAt == "" {
		t.Fatalf("expected id + expiry: %+v", got)
	}
}

func TestCreateCoachCodeInvite_RequiresCoachAndCode(t *testing.T) {
	svc := NewService(&fakeRepo{})
	if err := svc.CreateCoachCodeInvite(context.Background(), "", "MR-1", ""); err == nil {
		t.Fatal("expected error for missing coach")
	}
	if err := svc.CreateCoachCodeInvite(context.Background(), "coach-1", "  ", ""); err == nil {
		t.Fatal("expected error for missing code")
	}
}

func futureTimestamp() string {
	return time.Now().Add(24 * time.Hour).Format(time.RFC3339)
}

func pendingInvite(coachID, email, coachCode string) *invite.PendingInvite {
	return &invite.PendingInvite{
		ID:        "inv-1",
		CoachID:   coachID,
		Email:     email,
		Status:    "pending",
		CoachCode: coachCode,
		ExpiresAt: futureTimestamp(),
	}
}

// AcceptInvite: email match success → links athlete + accepts invite.
func TestAcceptInvite_EmailMatchLinksAndAccepts(t *testing.T) {
	repo := &fakeRepo{pending: pendingInvite("coach-1", "ath@example.com", "MR-TEST1")}
	svc := NewService(repo)

	result, err := svc.AcceptInvite(context.Background(), "MR-TEST1", "athlete-1", "ath@example.com")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !result.Success {
		t.Fatal("expected success=true")
	}
	if result.CoachID != "coach-1" {
		t.Fatalf("expected coachId=coach-1, got %q", result.CoachID)
	}
	if repo.linkCalls != 1 || repo.linked != [3]string{"coach-1", "athlete-1", "inv-1"} {
		t.Fatalf("unexpected link args: %+v calls=%d", repo.linked, repo.linkCalls)
	}
}

// AcceptInvite: case-insensitive email match.
func TestAcceptInvite_EmailMatchCaseInsensitive(t *testing.T) {
	repo := &fakeRepo{pending: pendingInvite("coach-1", "  ATH@Example.com ", "MR-TEST1")}
	svc := NewService(repo)

	result, err := svc.AcceptInvite(context.Background(), "MR-TEST1", "athlete-1", "ath@example.com")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !result.Success || repo.linkCalls != 1 {
		t.Fatalf("case-insensitive email match should accept: %+v calls=%d", result, repo.linkCalls)
	}
}

// AcceptInvite: email mismatch → non-blocking, no link, no acceptance.
func TestAcceptInvite_EmailMismatchNotAccepted(t *testing.T) {
	repo := &fakeRepo{pending: pendingInvite("coach-1", "victim@example.com", "MR-TEST1")}
	svc := NewService(repo)

	result, err := svc.AcceptInvite(context.Background(), "MR-TEST1", "athlete-1", "ath@example.com")
	if err != nil {
		t.Fatalf("email mismatch must not fail: %v", err)
	}
	if result.Success {
		t.Fatal("email-mismatched invite must not be accepted")
	}
	if repo.linkCalls != 0 {
		t.Fatalf("no link on email mismatch, got %+v", repo.linked)
	}
}

// AcceptInvite: no pending invite → non-blocking (covers expired/missing cases
// handled by FindPendingInviteByCoachCode at the repository level).
func TestAcceptInvite_NoPendingInviteNotAccepted(t *testing.T) {
	repo := &fakeRepo{} // no pending invite
	svc := NewService(repo)

	result, err := svc.AcceptInvite(context.Background(), "MR-TEST1", "athlete-1", "ath@example.com")
	if err != nil {
		t.Fatalf("no pending invite must not fail: %v", err)
	}
	if result.Success {
		t.Fatal("missing invite must not be accepted")
	}
	if repo.linkCalls != 0 {
		t.Fatalf("no link when no pending invite, got %+v", repo.linked)
	}
}

// AcceptInvite: empty email rejected.
func TestAcceptInvite_RequiresAuthenticatedEmail(t *testing.T) {
	repo := &fakeRepo{pending: pendingInvite("coach-1", "ath@example.com", "MR-TEST1")}
	svc := NewService(repo)

	if _, err := svc.AcceptInvite(context.Background(), "MR-TEST1", "athlete-1", ""); err == nil {
		t.Fatal("expected error for empty authenticated email")
	}
	if _, err := svc.AcceptInvite(context.Background(), "MR-TEST1", "athlete-1", "   "); err == nil {
		t.Fatal("expected error for whitespace authenticated email")
	}
}
