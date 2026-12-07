package routine

import (
	"errors"
	"testing"

	domain "github.com/innotechlabs01/mr-training-api/internal/domain/routine"
)

type mockRoutineRepo struct {
	list    []*domain.Routine
	item    *domain.Routine
	created *domain.Routine
	updated *domain.Routine
	delID   string
	delAth  string
	err     error
}

func (m *mockRoutineRepo) ListByAthleteID(_ string) ([]*domain.Routine, error) {
	return m.list, m.err
}
func (m *mockRoutineRepo) GetByID(_ string) (*domain.Routine, error) {
	return m.item, m.err
}
func (m *mockRoutineRepo) Create(rt *domain.Routine) error {
	m.created = rt
	return m.err
}
func (m *mockRoutineRepo) Update(rt *domain.Routine) error {
	m.updated = rt
	return m.err
}
func (m *mockRoutineRepo) Delete(id, athleteID string) error {
	m.delID = id
	m.delAth = athleteID
	return m.err
}

func TestService_CRUDDelegation(t *testing.T) {
	rt := &domain.Routine{ID: "r-1", AthleteID: "a-1", Name: "Tren superior"}
	repo := &mockRoutineRepo{list: []*domain.Routine{rt}, item: rt}
	svc := NewService(repo)

	list, err := svc.ListRoutines("a-1")
	if err != nil || len(list) != 1 {
		t.Fatalf("ListRoutines = (%v, %v)", list, err)
	}
	got, err := svc.GetRoutine("r-1")
	if err != nil || got.ID != "r-1" {
		t.Fatalf("GetRoutine = (%v, %v)", got, err)
	}
	if err := svc.CreateRoutine(rt); err != nil || repo.created != rt {
		t.Fatalf("CreateRoutine failed: %v", err)
	}
	if err := svc.UpdateRoutine(rt); err != nil || repo.updated != rt {
		t.Fatalf("UpdateRoutine failed: %v", err)
	}
	if err := svc.DeleteRoutine("r-1", "a-1"); err != nil || repo.delID != "r-1" || repo.delAth != "a-1" {
		t.Fatalf("DeleteRoutine failed: %v", err)
	}
}

func TestService_PropagatesError(t *testing.T) {
	svc := NewService(&mockRoutineRepo{err: errors.New("db failure")})
	if _, err := svc.GetRoutine("r-1"); err == nil {
		t.Fatal("expected error")
	}
}
