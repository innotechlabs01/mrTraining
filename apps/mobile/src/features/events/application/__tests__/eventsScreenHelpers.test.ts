import { colors } from '../../../../shared/theme/tokens';
import { texts } from '../../../../shared/i18n/texts';
import {
  accentForType,
  compareByTime,
  createCalendarDays,
  dateFromKey,
  dayKey,
  daysUntil,
  filterValidEvents,
  formatDate,
  formatHeaderDate,
  getThisWeekEvents,
  getUpcomingEvents,
  groupEventsByDay,
  normalizeEvents,
  toLocalKey,
  toneForEventStatus,
  urgencyBadgeTone,
  urgencyLabel,
  type EventItem,
} from '../eventsScreenHelpers';

const makeEvent = (overrides: Partial<EventItem> = {}): EventItem => ({
  id: 'evt-1',
  title: 'Carrera 10K',
  date: '2026-09-20',
  time: '07:00',
  type: 'running',
  location: 'Parque Simón Bolívar',
  status: 'confirmed',
  ...overrides,
});

describe('date key helpers (toLocalKey, dayKey, dateFromKey)', () => {
  it('formats a Date as YYYY-MM-DD with zero-padding', () => {
    expect(toLocalKey(new Date(2026, 0, 5, 12))).toBe('2026-01-05');
    expect(toLocalKey(new Date(2026, 11, 31, 12))).toBe('2026-12-31');
  });

  it('preserves YYYY-MM-DD from ISO timestamps without timezone shift', () => {
    expect(dayKey('2026-09-20T00:00:00Z')).toBe('2026-09-20');
    expect(dayKey('2026-09-20')).toBe('2026-09-20');
  });

  it('rejects empty, malformed, and calendar-invalid dates', () => {
    expect(dayKey('')).toBe('');
    expect(dayKey('not-a-date')).toBe('');
    expect(dayKey('2026-02-30')).toBe('');
    expect(dayKey('2026-13-01')).toBe('');
  });

  it('accepts leap day on leap years and rejects on non-leap years', () => {
    expect(dayKey('2024-02-29')).toBe('2024-02-29');
    expect(dayKey('2026-02-29')).toBe('');
  });

  it('constructs a noon local Date from key', () => {
    const dt = dateFromKey('2026-09-20');
    expect(dt.getFullYear()).toBe(2026);
    expect(dt.getMonth()).toBe(8);
    expect(dt.getDate()).toBe(20);
    expect(dt.getHours()).toBe(12);
  });
});

describe('toneForEventStatus', () => {
  it('maps confirmed/active/upcoming to success', () => {
    expect(toneForEventStatus('confirmed')).toBe('success');
    expect(toneForEventStatus('ACTIVE')).toBe('success');
    expect(toneForEventStatus('Upcoming')).toBe('success');
  });

  it('maps pending/scheduled to warning', () => {
    expect(toneForEventStatus('pending')).toBe('warning');
    expect(toneForEventStatus('SCHEDULED')).toBe('warning');
  });

  it('maps cancelled/canceled to error', () => {
    expect(toneForEventStatus('cancelled')).toBe('error');
    expect(toneForEventStatus('canceled')).toBe('error');
  });

  it('falls back to neutral for unknown or missing status', () => {
    expect(toneForEventStatus('draft')).toBe('neutral');
    expect(toneForEventStatus(undefined)).toBe('neutral');
  });
});

describe('accentForType', () => {
  it('returns success color for running event types', () => {
    expect(accentForType('running')).toBe(colors.success);
    expect(accentForType('Carrera 5K')).toBe(colors.success);
    expect(accentForType('Trail Run')).toBe(colors.success);
  });

  it('returns warning color for competition/challenge/reto types', () => {
    expect(accentForType('Competencia')).toBe(colors.warning);
    expect(accentForType('Monthly Challenge')).toBe(colors.warning);
    expect(accentForType('Reto 30 días')).toBe(colors.warning);
  });

  it('returns primary color for default or missing type', () => {
    expect(accentForType('workshop')).toBe(colors.primary);
    expect(accentForType(undefined)).toBe(colors.primary);
  });
});

describe('date formatting (formatDate, formatHeaderDate)', () => {
  it('returns em-dash for invalid date strings', () => {
    expect(formatDate('')).toBe('—');
    expect(formatDate('invalid')).toBe('—');
  });

  it('formats valid date strings with year and day', () => {
    const formatted = formatDate('2026-09-20');
    expect(formatted).toContain('2026');
    expect(formatted).toContain('20');
  });

  it('formats header date containing the day number', () => {
    const header = formatHeaderDate('2026-09-20');
    expect(header).toContain('20');
  });
});

describe('compareByTime', () => {
  it('sorts earlier times first and puts missing times last (23:59)', () => {
    const a = makeEvent({ id: '1', title: 'B', time: '06:30' });
    const b = makeEvent({ id: '2', title: 'A', time: '09:00' });
    const c: EventItem = { id: '3', title: 'C', date: '2026-09-20' };

    expect([c, b, a].sort(compareByTime).map((e) => e.id)).toEqual(['1', '2', '3']);
  });

  it('breaks equal-time ties alphabetically by title', () => {
    const a = makeEvent({ id: '1', title: 'Alpha', time: '08:00' });
    const b = makeEvent({ id: '2', title: 'Beta', time: '08:00' });

    expect([b, a].sort(compareByTime).map((e) => e.id)).toEqual(['1', '2']);
  });
});

describe('daysUntil, urgencyLabel, urgencyBadgeTone', () => {
  const today = '2026-09-20';

  it('computes exact UTC day differences', () => {
    expect(daysUntil('2026-09-20', today)).toBe(0);
    expect(daysUntil('2026-09-21', today)).toBe(1);
    expect(daysUntil('2026-09-27', today)).toBe(7);
    expect(daysUntil('2026-09-18', today)).toBe(-2);
  });

  it('returns 999 for invalid event dates', () => {
    expect(daysUntil('bad-date', today)).toBe(999);
  });

  it('produces urgency labels for today, tomorrow, and N days', () => {
    const t = texts.screens.eventsScreen;
    expect(urgencyLabel(0)).toBe(t.today);
    expect(urgencyLabel(1)).toBe(t.tomorrow);
    expect(urgencyLabel(5)).toBe(`5 ${t.daysUntil}`);
  });

  it('maps days to warning (<=1), primary (<=7), and success (>7)', () => {
    expect(urgencyBadgeTone(0)).toBe('warning');
    expect(urgencyBadgeTone(1)).toBe('warning');
    expect(urgencyBadgeTone(2)).toBe('primary');
    expect(urgencyBadgeTone(7)).toBe('primary');
    expect(urgencyBadgeTone(8)).toBe('success');
  });
});

describe('normalizeEvents and filterValidEvents', () => {
  const sample = [makeEvent()];

  it('extracts arrays from all supported response envelopes', () => {
    expect(normalizeEvents(sample)).toEqual(sample);
    expect(normalizeEvents({ events: sample })).toEqual(sample);
    expect(normalizeEvents({ data: sample })).toEqual(sample);
    expect(normalizeEvents({ items: sample })).toEqual(sample);
    expect(normalizeEvents({ data: { data: sample } })).toEqual(sample);
    expect(normalizeEvents({ data: { events: sample } })).toEqual(sample);
    expect(normalizeEvents({ data: { items: sample } })).toEqual(sample);
  });

  it('throws on primitive, null, or unrecognized object shapes', () => {
    expect(() => normalizeEvents(null)).toThrow('Formato de respuesta de eventos inválido.');
    expect(() => normalizeEvents('invalid')).toThrow('Formato de respuesta de eventos inválido.');
    expect(() => normalizeEvents({ foo: 'bar' })).toThrow('No se encontró la lista de eventos.');
  });

  it('filters out events missing id, title, or valid date', () => {
    const mixed = [
      makeEvent({ id: 'ok', title: 'Valid', date: '2026-09-20' }),
      makeEvent({ id: '', title: 'No ID', date: '2026-09-20' }),
      makeEvent({ id: 'no-title', title: '', date: '2026-09-20' }),
      makeEvent({ id: 'bad-date', title: 'Bad Date', date: '2026-02-30' }),
    ];

    expect(filterValidEvents(mixed).map((e) => e.id)).toEqual(['ok']);
  });
});

describe('groupEventsByDay, getUpcomingEvents, getThisWeekEvents', () => {
  const today = '2026-09-20';
  const events: EventItem[] = [
    makeEvent({ id: 'past', date: '2026-09-19', time: '08:00', status: 'confirmed' }),
    makeEvent({ id: 'today-late', date: '2026-09-20', time: '18:00', status: 'confirmed' }),
    makeEvent({ id: 'today-early', date: '2026-09-20', time: '07:00', status: 'confirmed' }),
    makeEvent({ id: 'cancelled', date: '2026-09-21', time: '08:00', status: 'cancelled' }),
    makeEvent({ id: 'completed', date: '2026-09-22', time: '08:00', status: 'completed' }),
    makeEvent({ id: 'week', date: '2026-09-25', time: '09:00', status: 'scheduled' }),
    makeEvent({ id: 'far', date: '2026-10-10', time: '09:00', status: 'upcoming' }),
  ];

  it('groups events by YYYY-MM-DD and sorts each day by time', () => {
    const grouped = groupEventsByDay(events);
    expect(grouped['2026-09-20'].map((e) => e.id)).toEqual([
      'today-early',
      'today-late',
    ]);
    expect(grouped['2026-09-25'].map((e) => e.id)).toEqual(['week']);
  });

  it('filters upcoming non-cancelled/non-completed events sorted by date then time', () => {
    const upcoming = getUpcomingEvents(events, today);
    expect(upcoming.map((e) => e.id)).toEqual([
      'today-early',
      'today-late',
      'week',
      'far',
    ]);
  });

  it('selects events within 0..7 days excluding the featured nextEvent', () => {
    const upcoming = getUpcomingEvents(events, today);
    const thisWeek = getThisWeekEvents(upcoming, today, upcoming[0].id);
    expect(thisWeek.map((e) => e.id)).toEqual(['today-late', 'week']);
  });
});

describe('createCalendarDays', () => {
  it('builds N consecutive days with accurate event counts and isToday flag', () => {
    const eventsByDay = groupEventsByDay([
      makeEvent({ id: 'a', date: '2026-09-20' }),
      makeEvent({ id: 'b', date: '2026-09-20' }),
      makeEvent({ id: 'c', date: '2026-09-22' }),
    ]);

    const days = createCalendarDays('2026-09-20', 4, eventsByDay);

    expect(days).toHaveLength(4);
    expect(days.map((d) => d.key)).toEqual([
      '2026-09-20',
      '2026-09-21',
      '2026-09-22',
      '2026-09-23',
    ]);
    expect(days[0].isToday).toBe(true);
    expect(days[1].isToday).toBe(false);
    expect(days.map((d) => d.eventCount)).toEqual([2, 0, 1, 0]);
    expect(days[0].dayNumber).toBe(20);
  });
});
