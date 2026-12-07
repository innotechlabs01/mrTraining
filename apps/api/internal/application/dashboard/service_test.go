package dashboard

import (
	"context"
	"errors"
	"testing"

	dashboarddomain "github.com/innotechlabs01/mr-training-api/internal/domain/dashboard"
)

type mockDashboardRepo struct {
	summary *dashboarddomain.DashboardSummary
	err     error
}

func (m *mockDashboardRepo) GetSummary(_ context.Context, _ string) (*dashboarddomain.DashboardSummary, error) {
	return m.summary, m.err
}

func TestService_GetSummary_RequiresCoachID(t *testing.T) {
	svc := NewService(&mockDashboardRepo{})
	_, err := svc.GetSummary(context.Background(), "")
	if err == nil {
		t.Fatal("expected bad request error when coachID is empty")
	}
}

func TestService_GetSummary_ReturnsSummary(t *testing.T) {
	want := &dashboarddomain.DashboardSummary{}
	svc := NewService(&mockDashboardRepo{summary: want})

	got, err := svc.GetSummary(context.Background(), "coach-1")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got != want {
		t.Fatalf("got %+v, want %+v", got, want)
	}
}

func TestService_GetSummary_PropagatesError(t *testing.T) {
	svc := NewService(&mockDashboardRepo{err: errors.New("query failed")})
	if _, err := svc.GetSummary(context.Background(), "coach-1"); err == nil {
		t.Fatal("expected repository error")
	}
}
