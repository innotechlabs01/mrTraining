import { CircuitBreakerOpenError, GoApiError } from '@/lib/api/go-client';
import { shouldFallbackToNextApi } from '../client';
import {
  GoEventSchema,
  GoPlanSchema,
  GoProductSchema,
  GoSaleSchema,
} from '../contracts';

describe('shouldFallbackToNextApi (API-first fallback policy)', () => {
  it('allows fallback only on GET/HEAD 404 or 501 from Go API', () => {
    expect(shouldFallbackToNextApi(new GoApiError('Not found', 404), 'GET')).toBe(true);
    expect(shouldFallbackToNextApi(new GoApiError('Not implemented', 501), 'HEAD')).toBe(true);
  });

  it('blocks fallback on mutations (POST/PUT/DELETE) even on 404', () => {
    expect(shouldFallbackToNextApi(new GoApiError('Not found', 404), 'POST')).toBe(false);
    expect(shouldFallbackToNextApi(new GoApiError('Not found', 404), 'DELETE')).toBe(false);
  });

  it('blocks fallback on 500/401/403 and when circuit breaker is open', () => {
    expect(shouldFallbackToNextApi(new GoApiError('Server error', 500), 'GET')).toBe(false);
    expect(shouldFallbackToNextApi(new GoApiError('Unauthorized', 401), 'GET')).toBe(false);
    expect(shouldFallbackToNextApi(new CircuitBreakerOpenError(), 'GET')).toBe(false);
  });
});

describe('Go API <-> Web Zod contracts', () => {
  it('validates canonical Go event payload', () => {
    const parsed = GoEventSchema.parse({
      id: 'ev-1',
      title: 'Fondo 10K',
      date: '2026-12-10',
      format: 'running',
      capacity: 40,
    });
    expect(parsed.id).toBe('ev-1');
    expect(parsed.format).toBe('running');
  });

  it('validates canonical Go product, sale and plan payloads', () => {
    expect(GoProductSchema.parse({ id: 'p-1', name: 'Electrolitos', price: 25 }).stock).toBe(0);
    expect(GoSaleSchema.parse({ id: 's-1', product_id: 'p-1', quantity: 2, total: 50 }).quantity).toBe(2);
    expect(GoPlanSchema.parse({ id: 'pl-1', name: 'Pro Coach', price: 149 }).currency).toBe('COP');
  });

  it('rejects negative prices or zero quantities', () => {
    expect(() => GoProductSchema.parse({ id: 'p-1', name: 'Bad', price: -5 })).toThrow();
    expect(() => GoSaleSchema.parse({ id: 's-1', product_id: 'p-1', quantity: 0, total: 0 })).toThrow();
  });
});
