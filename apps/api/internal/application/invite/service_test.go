package invite

import (
	"context"
	"testing"

	"github.com/innotechlabs01/mr-training-api/internal/domain/invite"
)

type fakeRepo struct {
	upserted *invite.PendingInvite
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
	return nil, nil
}
func (f *fakeRepo) LinkAthleteToCoach(context.Context, string, string, string) error { return nil }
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
