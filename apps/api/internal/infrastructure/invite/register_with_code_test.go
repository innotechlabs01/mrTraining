package invite

import (
	"context"
	"database/sql"
	"testing"
	"time"

	"github.com/DATA-DOG/go-sqlmock"
)

func newMockRepo(t *testing.T) (*Repository, sqlmock.Sqlmock, func()) {
	t.Helper()
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("sqlmock: %v", err)
	}
	return NewRepository(db), mock, func() { db.Close() }
}

func inviteRows() *sqlmock.Rows {
	return sqlmock.NewRows([]string{"id", "coach_id", "email", "clerk_invitation_id", "status", "created_at", "expires_at", "coach_code"})
}

func TestFindPendingInviteByCoachCode_NormalizesAndReturnsPending(t *testing.T) {
	repo, mock, cleanup := newMockRepo(t)
	defer cleanup()

	mock.ExpectQuery(`FROM pending_invites`).
		WithArgs("MR-TEST1").
		WillReturnRows(inviteRows().AddRow(
			"inv-1", "coach-1", "ath@example.com", "", "pending",
			time.Now().UTC(), time.Now().Add(time.Hour).UTC().Format(time.RFC3339), "MR-TEST1"))

	inv, err := repo.FindPendingInviteByCoachCode(context.Background(), "  mr-test1 ")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if inv == nil {
		t.Fatal("expected invite")
	}
	if inv.ID != "inv-1" || inv.CoachID != "coach-1" || inv.Status != "pending" || inv.CoachCode != "MR-TEST1" {
		t.Fatalf("unexpected invite: %+v", inv)
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

func TestFindPendingInviteByCoachCode_ExpiredReturnsNil(t *testing.T) {
	repo, mock, cleanup := newMockRepo(t)
	defer cleanup()

	mock.ExpectQuery(`FROM pending_invites`).
		WithArgs("MR-TEST1").
		WillReturnRows(inviteRows().AddRow(
			"inv-1", "coach-1", "ath@example.com", "", "pending",
			time.Now().UTC(), time.Now().Add(-time.Hour).UTC().Format(time.RFC3339), "MR-TEST1"))

	inv, err := repo.FindPendingInviteByCoachCode(context.Background(), "MR-TEST1")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if inv != nil {
		t.Fatalf("expired invite must not match: %+v", inv)
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

func TestFindPendingInviteByCoachCode_MalformedExpiryTreatedAsExpired(t *testing.T) {
	repo, mock, cleanup := newMockRepo(t)
	defer cleanup()

	mock.ExpectQuery(`FROM pending_invites`).
		WithArgs("MR-TEST1").
		WillReturnRows(inviteRows().AddRow(
			"inv-1", "coach-1", "ath@example.com", "", "pending",
			time.Now().UTC(), "not-a-timestamp", "MR-TEST1"))

	inv, err := repo.FindPendingInviteByCoachCode(context.Background(), "MR-TEST1")
	if err != nil {
		t.Fatalf("malformed expiry must not error: %v", err)
	}
	if inv != nil {
		t.Fatalf("malformed expiry must be treated as expired: %+v", inv)
	}
}

func TestFindPendingInviteByCoachCode_NoRows(t *testing.T) {
	repo, mock, cleanup := newMockRepo(t)
	defer cleanup()

	mock.ExpectQuery(`FROM pending_invites`).WithArgs("MR-NOPE").WillReturnRows(inviteRows())
	inv, err := repo.FindPendingInviteByCoachCode(context.Background(), "MR-NOPE")
	if err != nil || inv != nil {
		t.Fatalf("expected (nil,nil), got %+v, %v", inv, err)
	}

	// empty code short-circuits without touching the DB
	inv, err = repo.FindPendingInviteByCoachCode(context.Background(), "   ")
	if err != nil || inv != nil {
		t.Fatalf("expected (nil,nil) for blank code, got %+v, %v", inv, err)
	}
}

func TestFindPendingInviteByCoachCode_DBError(t *testing.T) {
	repo, mock, cleanup := newMockRepo(t)
	defer cleanup()

	mock.ExpectQuery(`FROM pending_invites`).WillReturnError(sql.ErrConnDone)
	if _, err := repo.FindPendingInviteByCoachCode(context.Background(), "MR-TEST1"); err == nil {
		t.Fatal("expected error")
	}
}

func TestLinkAthleteToCoach_AtomicInsertAndAccept(t *testing.T) {
	repo, mock, cleanup := newMockRepo(t)
	defer cleanup()

	mock.ExpectBegin()
	mock.ExpectExec(`set_config\('app.current_user_id'`).WithArgs("ath-1").WillReturnResult(sqlmock.NewResult(0, 0))
	mock.ExpectExec(`set_config\('app.current_coach_id'`).WithArgs("coach-1").WillReturnResult(sqlmock.NewResult(0, 0))
	mock.ExpectExec(`INSERT INTO coach_athlete_links \(coach_id, athlete_id, status, is_primary, assigned_at\)`).
		WithArgs("coach-1", "ath-1").
		WillReturnResult(sqlmock.NewResult(0, 1))
	mock.ExpectExec(`UPDATE pending_invites SET status = 'accepted' WHERE id = \$1 AND coach_id = \$2 AND status = 'pending'`).
		WithArgs("inv-1", "coach-1").
		WillReturnResult(sqlmock.NewResult(0, 1))
	mock.ExpectCommit()

	if err := repo.LinkAthleteToCoach(context.Background(), "coach-1", "ath-1", "inv-1"); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

func TestLinkAthleteToCoach_NoInviteUpdateWhenEmpty(t *testing.T) {
	repo, mock, cleanup := newMockRepo(t)
	defer cleanup()

	mock.ExpectBegin()
	mock.ExpectExec(`set_config\('app.current_user_id'`).WillReturnResult(sqlmock.NewResult(0, 0))
	mock.ExpectExec(`set_config\('app.current_coach_id'`).WillReturnResult(sqlmock.NewResult(0, 0))
	mock.ExpectExec(`INSERT INTO coach_athlete_links`).WithArgs("coach-1", "ath-1").WillReturnResult(sqlmock.NewResult(0, 1))
	mock.ExpectCommit()

	if err := repo.LinkAthleteToCoach(context.Background(), "coach-1", "ath-1", ""); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

func TestLinkAthleteToCoach_InsertSQLContract(t *testing.T) {
	repo, mock, cleanup := newMockRepo(t)
	defer cleanup()

	mock.ExpectBegin()
	mock.ExpectExec(`set_config`).WillReturnResult(sqlmock.NewResult(0, 0))
	mock.ExpectExec(`set_config`).WillReturnResult(sqlmock.NewResult(0, 0))
	mock.ExpectExec(`INSERT INTO coach_athlete_links \(coach_id, athlete_id, status, is_primary, assigned_at\)\s+VALUES \(\$1, \$2, 'active', 1, NOW\(\)\)\s+ON CONFLICT \(coach_id, athlete_id\) DO NOTHING`).
		WillReturnResult(sqlmock.NewResult(0, 1))
	mock.ExpectCommit()

	if err := repo.LinkAthleteToCoach(context.Background(), "coach-1", "ath-1", ""); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
}

func TestLinkAthleteToCoach_RollbackOnInsertError(t *testing.T) {
	repo, mock, cleanup := newMockRepo(t)
	defer cleanup()

	mock.ExpectBegin()
	mock.ExpectExec(`set_config`).WillReturnResult(sqlmock.NewResult(0, 0))
	mock.ExpectExec(`set_config`).WillReturnResult(sqlmock.NewResult(0, 0))
	mock.ExpectExec(`INSERT INTO coach_athlete_links`).WillReturnError(sql.ErrConnDone)
	mock.ExpectRollback()

	if err := repo.LinkAthleteToCoach(context.Background(), "coach-1", "ath-1", "inv-1"); err == nil {
		t.Fatal("expected error")
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

func TestInviteNotExpired(t *testing.T) {
	now := time.Date(2026, 12, 1, 12, 0, 0, 0, time.UTC)
	cases := []struct {
		name string
		in   string
		want bool
	}{
		{"rfc3339 future", now.Add(time.Hour).Format(time.RFC3339), true},
		{"rfc3339 past", now.Add(-time.Hour).Format(time.RFC3339), false},
		{"rfc3339nano future", now.Add(time.Hour).Format(time.RFC3339Nano), true},
		{"empty", "", false},
		{"garbage", "nope", false},
		{"unix ms future", "9999999999999", true},
		{"unix ms past", "1000000000000", false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := inviteNotExpired(tc.in, now); got != tc.want {
				t.Fatalf("inviteNotExpired(%q)=%v want %v", tc.in, got, tc.want)
			}
		})
	}
}
