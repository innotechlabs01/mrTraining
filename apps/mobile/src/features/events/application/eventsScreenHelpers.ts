import { colors } from '../../../shared/theme/tokens';
import type { CalendarDay } from '../../../shared/components/ui/DayStrip';
import { texts } from '../../../shared/i18n/texts';

const defaultLabels = texts.screens.eventsScreen;

export type EventItem = {
  id: string;
  title: string;
  date: string;
  time?: string;
  type?: string;
  location?: string;
  status?: string;
};

export type BadgeTone = 'primary' | 'success' | 'warning' | 'error' | 'neutral';

export type UrgencyLabels = {
  today: string;
  tomorrow: string;
  daysUntil: string;
};

export function toLocalKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Preserves YYYY-MM-DD from API strings to avoid timezone shifts. */
export function dayKey(value: string): string {
  if (!value) return '';

  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (match) {
    const [, year, month, day] = match;
    const parsed = new Date(Number(year), Number(month) - 1, Number(day), 12);
    if (
      parsed.getFullYear() !== Number(year) ||
      parsed.getMonth() !== Number(month) - 1 ||
      parsed.getDate() !== Number(day)
    ) {
      return '';
    }
    return `${year}-${month}-${day}`;
  }

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? '' : toLocalKey(parsed);
}

export function dateFromKey(key: string): Date {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
}

export function toneForEventStatus(status?: string): BadgeTone {
  const value = (status ?? '').toLowerCase();
  if (['confirmed', 'active', 'upcoming'].includes(value)) return 'success';
  if (['pending', 'scheduled'].includes(value)) return 'warning';
  if (['cancelled', 'canceled'].includes(value)) return 'error';
  return 'neutral';
}

export function accentForType(type?: string): string {
  const value = (type ?? '').toLowerCase();
  if (value.includes('run') || value.includes('carrera') || value.includes('running')) {
    return colors.success;
  }
  if (value.includes('compet') || value.includes('challenge') || value.includes('reto')) {
    return colors.warning;
  }
  return colors.primary;
}

export function formatDate(value: string): string {
  const key = dayKey(value);
  if (!key) return '—';
  return dateFromKey(key).toLocaleDateString('es-CO', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatHeaderDate(key: string): string {
  return dateFromKey(key).toLocaleDateString('es-CO', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
}

export function compareByTime(a: EventItem, b: EventItem): number {
  const timeA = a.time ?? '23:59';
  const timeB = b.time ?? '23:59';

  if (timeA !== timeB) {
    return timeA.localeCompare(timeB);
  }

  return a.title.localeCompare(b.title, 'es');
}

export function daysUntil(dateValue: string, todayKey: string): number {
  const eventKey = dayKey(dateValue);

  if (!eventKey) return 999;

  const [yearA, monthA, dayA] = todayKey.split('-').map(Number);
  const [yearB, monthB, dayB] = eventKey.split('-').map(Number);

  const todayUtc = Date.UTC(yearA, monthA - 1, dayA);
  const eventUtc = Date.UTC(yearB, monthB - 1, dayB);

  return Math.round((eventUtc - todayUtc) / 86_400_000);
}

export function urgencyLabel(
  days: number,
  labels: UrgencyLabels = defaultLabels,
): string {
  if (days === 0) return labels.today;
  if (days === 1) return labels.tomorrow;

  return `${days} ${labels.daysUntil}`;
}

export function urgencyBadgeTone(days: number): BadgeTone {
  if (days <= 1) return 'warning';
  if (days <= 7) return 'primary';

  return 'success';
}

export function normalizeEvents(response: unknown): EventItem[] {
  if (Array.isArray(response)) return response as EventItem[];

  if (!response || typeof response !== 'object') {
    throw new Error('Formato de respuesta de eventos inválido.');
  }

  const body = response as Record<string, unknown>;

  if (Array.isArray(body.events)) return body.events as EventItem[];
  if (Array.isArray(body.data)) return body.data as EventItem[];

  if (body.data && typeof body.data === 'object') {
    const nested = body.data as Record<string, unknown>;

    if (Array.isArray(nested.data)) return nested.data as EventItem[];
    if (Array.isArray(nested.events)) return nested.events as EventItem[];
    if (Array.isArray(nested.items)) return nested.items as EventItem[];
  }

  if (Array.isArray(body.items)) return body.items as EventItem[];

  throw new Error('No se encontró la lista de eventos.');
}

export function filterValidEvents(events: EventItem[]): EventItem[] {
  return events.filter(
    (event) => Boolean(event && event.id && event.title && dayKey(event.date)),
  );
}

export function groupEventsByDay(
  events: EventItem[],
): Record<string, EventItem[]> {
  const result: Record<string, EventItem[]> = {};

  for (const event of events) {
    const key = dayKey(event.date);
    if (!key) continue;

    if (!result[key]) result[key] = [];
    result[key].push(event);
  }

  Object.values(result).forEach((items) => items.sort(compareByTime));

  return result;
}

export function getUpcomingEvents(
  events: EventItem[],
  todayKey: string,
): EventItem[] {
  return events
    .filter((event) => {
      const status = (event.status ?? '').toLowerCase();

      return (
        dayKey(event.date) >= todayKey &&
        !['cancelled', 'canceled', 'completed', 'finished'].includes(status)
      );
    })
    .sort((a, b) => {
      const dateA = dayKey(a.date);
      const dateB = dayKey(b.date);

      if (dateA !== dateB) return dateA.localeCompare(dateB);

      return compareByTime(a, b);
    });
}

export function getThisWeekEvents(
  upcomingEvents: EventItem[],
  todayKey: string,
  excludeEventId?: string | null,
): EventItem[] {
  return upcomingEvents.filter((event) => {
    const days = daysUntil(event.date, todayKey);

    return days >= 0 && days <= 7 && event.id !== excludeEventId;
  });
}

export function createCalendarDays(
  todayKey: string,
  count: number,
  eventsByDay: Record<string, EventItem[]>,
): CalendarDay[] {
  const base = dateFromKey(todayKey);

  return Array.from({ length: count }, (_, index) => {
    const date = new Date(base);
    date.setDate(base.getDate() + index);

    const key = toLocalKey(date);

    return {
      key,
      weekday: date
        .toLocaleDateString('es-CO', { weekday: 'short' })
        .replace('.', ''),
      dayNumber: date.getDate(),
      month: date
        .toLocaleDateString('es-CO', { month: 'short' })
        .replace('.', ''),
      eventCount: eventsByDay[key]?.length ?? 0,
      isToday: key === todayKey,
    };
  });
}
