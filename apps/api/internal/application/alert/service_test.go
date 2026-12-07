package alert

import (
	"context"
	"errors"
	"testing"

	domain "github.com/innotechlabs01/mr-training-api/internal/domain/alert"
)

type mockAlertRepo struct {
	alerts []*domain.Alert
	err    error
}

func (m *mockAlertRepo) ListAlerts(_ context.Context, _ string) ([]*domain.Alert, error) {
	return m.alerts, m.err
}

func TestService_ListAlerts_RequiresAthleteID(t *testing.T) {
	svc := NewService(&mockAlertRepo{})
	_, err := svc.ListAlerts(context.Background(), "")
	if err == nil {
		t.Fatal("expected error for empty athlete ID")
	}
}

func TestService_ListAlerts_ReturnsRepoResults(t *testing.T) {
	want := []*domain.Alert{{ID: "a-1", Title: "Check-in pendiente"}}
	svc := NewService(&mockAlertRepo{alerts: want})

	got, err := svc.ListAlerts(context.Background(), "athlete-1")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(got) != 1 || got[0].ID != "a-1" {
		t.Fatalf("got %+v, want %+v", got, want)
	}
}

func TestService_ListAlerts_PropagatesRepoError(t *testing.T) {
	svc := NewService(&mockAlertRepo{err: errors.New("db down")})
	if _, err := svc.ListAlerts(context.Background(), "athlete-1"); err == nil {
		t.Fatal("expected repo error")
	}
}
