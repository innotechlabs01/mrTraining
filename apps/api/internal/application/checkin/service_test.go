package checkin

import (
	"context"
	"errors"
	"testing"

	domain "github.com/innotechlabs01/mr-training-api/internal/domain/checkin"
	apperrors "github.com/innotechlabs01/mr-training-api/internal/errors"
)

type mockCheckinRepo struct {
	saved     *domain.Checkin
	byDate    *domain.Checkin
	recent    []*domain.Checkin
	upsertErr error
	getErr    error
	listErr   error
}

func (m *mockCheckinRepo) Upsert(_ context.Context, c *domain.Checkin) error {
	m.saved = c
	return m.upsertErr
}
func (m *mockCheckinRepo) GetByDate(_ context.Context, _, _ string) (*domain.Checkin, error) {
	if m.getErr != nil {
		return nil, m.getErr
	}
	if m.byDate != nil {
		return m.byDate, nil
	}
	return m.saved, nil
}
func (m *mockCheckinRepo) ListRecent(_ context.Context, _ string, _ int) ([]*domain.Checkin, error) {
	return m.recent, m.listErr
}

func TestService_Save_ValidatesFields(t *testing.T) {
	svc := NewService(&mockCheckinRepo{})
	cases := []struct {
		name string
		in   *domain.Checkin
	}{
		{"missing athlete", &domain.Checkin{Readiness: 3}},
		{"readiness too low", &domain.Checkin{AthleteID: "a1", Readiness: 0}},
		{"readiness too high", &domain.Checkin{AthleteID: "a1", Readiness: 6}},
		{"soreness negative", &domain.Checkin{AthleteID: "a1", Readiness: 3, Soreness: -1}},
		{"soreness too high", &domain.Checkin{AthleteID: "a1", Readiness: 3, Soreness: 6}},
		{"sleep negative", &domain.Checkin{AthleteID: "a1", Readiness: 3, SleepHours: -1}},
		{"sleep over 24", &domain.Checkin{AthleteID: "a1", Readiness: 3, SleepHours: 25}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if _, err := svc.Save(context.Background(), tc.in); err == nil {
				t.Fatalf("expected validation error for %s", tc.name)
			}
		})
	}
}

func TestService_Save_AssignsDefaultsAndPersists(t *testing.T) {
	repo := &mockCheckinRepo{}
	svc := NewService(repo)

	got, err := svc.Save(context.Background(), &domain.Checkin{
		AthleteID:  "a1",
		Readiness:  4,
		Soreness:   2,
		SleepHours: 7.5,
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got.ID == "" || got.Date == "" {
		t.Fatalf("expected generated ID and UTC Date, got %+v", got)
	}
}

func TestService_GetToday_ReturnsNilOnNotFound(t *testing.T) {
	repo := &mockCheckinRepo{getErr: apperrors.NotFound("checkin", "a1")}
	svc := NewService(repo)

	got, err := svc.GetToday(context.Background(), "a1")
	if err != nil {
		t.Fatalf("expected nil error on 404 absence, got %v", err)
	}
	if got != nil {
		t.Fatalf("expected nil checkin when absent, got %+v", got)
	}
}

func TestService_GetToday_SurfacesUnexpectedError(t *testing.T) {
	repo := &mockCheckinRepo{getErr: errors.New("connection refused")}
	svc := NewService(repo)

	if _, err := svc.GetToday(context.Background(), "a1"); err == nil {
		t.Fatal("expected db error to propagate")
	}
}

func TestService_ListRecent_RequiresAthleteID(t *testing.T) {
	svc := NewService(&mockCheckinRepo{})
	if _, err := svc.ListRecent(context.Background(), "", 7); err == nil {
		t.Fatal("expected error for empty athleteID")
	}
}
