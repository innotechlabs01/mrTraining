package store

import (
	"context"
	"errors"
	"testing"

	domain "github.com/innotechlabs01/mr-training-api/internal/domain/store"
)

type mockStoreRepo struct {
	products   []*domain.Product
	product    *domain.Product
	purchases  []*domain.Purchase
	created    *domain.Purchase
	listErr    error
	getErr     error
	createErr  error
}

func (m *mockStoreRepo) ListProducts(_ context.Context) ([]*domain.Product, error) {
	return m.products, m.listErr
}
func (m *mockStoreRepo) GetProduct(_ context.Context, _ string) (*domain.Product, error) {
	return m.product, m.getErr
}
func (m *mockStoreRepo) CreatePurchase(_ context.Context, p *domain.Purchase) error {
	m.created = p
	return m.createErr
}
func (m *mockStoreRepo) ListPurchasesByAthlete(_ context.Context, _ string) ([]*domain.Purchase, error) {
	return m.purchases, m.listErr
}
func (m *mockStoreRepo) ListPurchases(_ context.Context) ([]*domain.Purchase, error) {
	return m.purchases, m.listErr
}
func (m *mockStoreRepo) CreateOrderWithItems(_ context.Context, _ *domain.Order, _ []*domain.OrderItem) error {
	return nil
}
func (m *mockStoreRepo) GetOrder(_ context.Context, _ string) (*domain.Order, error) {
	return nil, nil
}
func (m *mockStoreRepo) GetOrderItems(_ context.Context, _ string) ([]*domain.OrderItem, error) {
	return nil, nil
}
func (m *mockStoreRepo) FulfillOrder(_ context.Context, _, _ string) (*domain.Order, error) {
	return nil, nil
}

func TestService_ListProducts_NilBecomesEmptySlice(t *testing.T) {
	svc := NewService(&mockStoreRepo{products: nil})
	got, err := svc.ListProducts(context.Background())
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got == nil || len(got) != 0 {
		t.Fatalf("expected non-nil empty slice, got %#v", got)
	}
}

func TestService_PurchaseProduct_ValidatesInputs(t *testing.T) {
	svc := NewService(&mockStoreRepo{})
	cases := []struct {
		name      string
		athleteID string
		productID string
		qty       int
	}{
		{"empty athlete", "", "p-1", 1},
		{"empty product", "a-1", " ", 1},
		{"zero qty", "a-1", "p-1", 0},
		{"negative qty", "a-1", "p-1", -2},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if _, err := svc.PurchaseProduct(context.Background(), tc.athleteID, tc.productID, tc.qty); err == nil {
				t.Fatalf("expected validation error for %s", tc.name)
			}
		})
	}
}

func TestService_PurchaseProduct_Success(t *testing.T) {
	repo := &mockStoreRepo{
		product: &domain.Product{ID: "p-1", Name: "Proteína", Price: 45.5},
	}
	svc := NewService(repo)

	got, err := svc.PurchaseProduct(context.Background(), "a-1", "p-1", 2)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got.ID == "" || got.Price != 45.5 || got.Quantity != 2 || repo.created == nil {
		t.Fatalf("unexpected purchase: %+v", got)
	}
}

func TestService_PurchaseProduct_ProductNotFound(t *testing.T) {
	svc := NewService(&mockStoreRepo{product: nil})
	if _, err := svc.PurchaseProduct(context.Background(), "a-1", "p-404", 1); err == nil {
		t.Fatal("expected not found error")
	}
}

func TestService_GetDailyRevenue_FiltersByDate(t *testing.T) {
	repo := &mockStoreRepo{
		purchases: []*domain.Purchase{
			{ID: "1", Price: 20, CreatedAt: "2026-12-06"},
			{ID: "2", Price: 35.5, CreatedAt: "2026-12-06"},
			{ID: "3", Price: 99, CreatedAt: "2026-12-05"},
		},
	}
	svc := NewService(repo)

	total, err := svc.GetDailyRevenue(context.Background(), "2026-12-06")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if total != 55.5 {
		t.Fatalf("got %.2f, want 55.50", total)
	}
}

func TestService_ListProducts_PropagatesError(t *testing.T) {
	svc := NewService(&mockStoreRepo{listErr: errors.New("db error")})
	if _, err := svc.ListProducts(context.Background()); err == nil {
		t.Fatal("expected error")
	}
}
