package invite

import (
	"context"
	"testing"

	"github.com/DATA-DOG/go-sqlmock"

	"github.com/innotechlabs01/mr-training-api/internal/domain/invite"
)

func TestUpsertCoachCodeInvite_StoresPendingCoachCode(t *testing.T) {
	repo, mock, cleanup := newMockRepo(t)
	defer cleanup()

	mock.ExpectExec(`INSERT INTO pending_invites`).
		WithArgs("inv-1", "coach-1", "pending", sqlmock.AnyArg(), "MR-TEST1").
		WillReturnResult(sqlmock.NewResult(1, 1))

	err := repo.UpsertCoachCodeInvite(context.Background(), &invite.PendingInvite{
		ID:        "inv-1",
		CoachID:   "coach-1",
		CoachCode: "mr-test1", // normalized to upper
		Status:    "pending",
		ExpiresAt: "2026-12-08T00:00:00Z",
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

func TestUpsertCoachCodeInvite_RequiresIDsAndCode(t *testing.T) {
	repo, mock, cleanup := newMockRepo(t)
	defer cleanup()

	for name, inv := range map[string]*invite.PendingInvite{
		"missing id":    {CoachID: "coach-1", CoachCode: "MR-1"},
		"missing coach": {ID: "inv-1", CoachCode: "MR-1"},
		"missing code":  {ID: "inv-1", CoachID: "coach-1"},
	} {
		if err := repo.UpsertCoachCodeInvite(context.Background(), inv); err == nil {
			t.Fatalf("%s: expected error", name)
		}
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

func TestUpsertCoachCodeInvite_DefaultsPending(t *testing.T) {
	repo, mock, cleanup := newMockRepo(t)
	defer cleanup()

	mock.ExpectExec(`INSERT INTO pending_invites`).
		WithArgs("inv-1", "coach-1", "pending", sqlmock.AnyArg(), "MR-1").
		WillReturnResult(sqlmock.NewResult(1, 1))

	err := repo.UpsertCoachCodeInvite(context.Background(), &invite.PendingInvite{
		ID: "inv-1", CoachID: "coach-1", CoachCode: "MR-1", ExpiresAt: "x",
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}
