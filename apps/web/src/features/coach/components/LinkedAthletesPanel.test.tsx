import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { LinkedAthletesPanel } from './LinkedAthletesPanel';
import type { AthleteBrief } from '@/features/coach/types';

function makeAthlete(overrides: Partial<AthleteBrief> = {}): AthleteBrief {
  return {
    id: 'a1',
    name: 'Ana Gómez',
    sport: 'running',
    email: 'ana@example.com',
    readiness: { score: 90, sleep: 0, hrv: 0, recovery: 0 },
    todaySessionIds: [],
    ...overrides,
  };
}

function renderPanel(ui: React.ReactElement): { container: HTMLElement; root: Root } {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(ui);
  });
  return { container, root };
}

describe('LinkedAthletesPanel (read-only)', () => {
  let cleanup: (() => void) | null = null;

  afterEach(() => {
    cleanup?.();
    cleanup = null;
    document.body.innerHTML = '';
  });

  function render(ui: React.ReactElement): HTMLElement {
    const { container, root } = renderPanel(ui);
    cleanup = () => act(() => root.unmount());
    return container;
  }

  it('lists linked athletes read-only', () => {
    const container = render(
      <LinkedAthletesPanel
        athletes={[makeAthlete(), makeAthlete({ id: 'a2', name: 'Beto Ruiz', email: 'beto@example.com' })]}
      />,
    );
    expect(container.querySelector('#linked-athletes-title')?.textContent).toBe('Atletas vinculados');
    expect(container.textContent).toContain('Ana Gómez');
    expect(container.textContent).toContain('Beto Ruiz');
    expect(container.textContent).toContain('2 atletas');
  });

  it('exposes no edit / unlink / membership actions (read-only)', () => {
    const container = render(<LinkedAthletesPanel athletes={[makeAthlete()]} />);
    expect(container.querySelector('button')).toBeNull();
    expect(container.querySelector('a')).toBeNull();
  });

  it('shows loading state', () => {
    const container = render(<LinkedAthletesPanel athletes={[]} isLoading />);
    expect(container.querySelector('[role="status"]')).not.toBeNull();
  });

  it('shows error state', () => {
    const container = render(<LinkedAthletesPanel athletes={[]} error="boom" />);
    const alert = container.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('No pudimos cargar los atletas vinculados');
  });

  it('shows empty state', () => {
    const container = render(<LinkedAthletesPanel athletes={[]} />);
    expect(container.textContent).toContain('Aún no tienes atletas vinculados');
    expect(container.textContent).toContain('0 atletas');
  });

  it('singular count for one athlete', () => {
    const container = render(<LinkedAthletesPanel athletes={[makeAthlete()]} />);
    expect(container.textContent).toContain('1 atleta');
  });
});
