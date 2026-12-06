import { colors } from '../../../../shared/theme/tokens';
import { texts } from '../../../../shared/i18n/texts';
import {
  DAYS_LABELS,
  MONTHS,
  NAV,
  computePlanInfo,
  filterWorkouts,
  formatDayLabel,
  formatSessionDate,
  getNextWorkout,
  getUpcomingWorkoutItems,
  groupWorkoutsByWeek,
  normalizeUpcomingSessions,
  normalizeWorkoutsResponse,
  toneForProgress,
  toneForStatus,
  weekLabel,
  weekStart,
  type TrainingSession,
  type Workout,
} from '../historyScreenHelpers';

const makeWorkout = (overrides: Partial<Workout> = {}): Workout => ({
  id: 'wk-1',
  contentName: 'Fuerza Tren Superior',
  contentType: 'workout',
  modality: 'strength',
  startDate: '2026-09-14',
  status: 'pending',
  progress: 0.5,
  ...overrides,
});

const makeSession = (
  overrides: Partial<TrainingSession> = {},
): TrainingSession => ({
  id: 'ses-1',
  title: 'Sesión de técnica',
  scheduledAt: '2026-09-25T14:30:00',
  location: 'Box Norte',
  status: 'scheduled',
  ...overrides,
});

describe('constants', () => {
  it('defines 7 weekday labels and 12 month abbreviations', () => {
    expect(DAYS_LABELS).toHaveLength(7);
    expect(MONTHS).toHaveLength(12);
  });
});

describe('toneForStatus and toneForProgress', () => {
  it('maps workout/session statuses to badge tones', () => {
    expect(toneForStatus('completed')).toBe('success');
    expect(toneForStatus('ACTIVE')).toBe('success');
    expect(toneForStatus('pending')).toBe('warning');
    expect(toneForStatus('Scheduled')).toBe('warning');
    expect(toneForStatus('cancelled')).toBe('neutral');
    expect(toneForStatus('')).toBe('neutral');
  });

  it('maps progress thresholds to semantic colors', () => {
    expect(toneForProgress(1)).toBe(colors.success);
    expect(toneForProgress(0.8)).toBe(colors.success);
    expect(toneForProgress(0.79)).toBe(colors.warning);
    expect(toneForProgress(0.4)).toBe(colors.warning);
    expect(toneForProgress(0.39)).toBe(colors.error);
    expect(toneForProgress(0)).toBe(colors.error);
  });
});

describe('normalizeWorkoutsResponse', () => {
  const sample = [makeWorkout()];

  it('unwraps direct arrays, data, and workouts envelopes', () => {
    expect(normalizeWorkoutsResponse(sample)).toEqual(sample);
    expect(normalizeWorkoutsResponse({ data: sample })).toEqual(sample);
    expect(normalizeWorkoutsResponse({ workouts: sample })).toEqual(sample);
  });

  it('returns empty array for null, primitives, or unexpected shapes', () => {
    expect(normalizeWorkoutsResponse(null)).toEqual([]);
    expect(normalizeWorkoutsResponse(undefined)).toEqual([]);
    expect(normalizeWorkoutsResponse({ other: [] })).toEqual([]);
  });
});

describe('normalizeUpcomingSessions', () => {
  const now = new Date('2026-09-20T10:00:00');

  it('unwraps envelopes, filters out past sessions, and sorts ascending', () => {
    const sessions = [
      makeSession({ id: 'past', scheduledAt: '2026-09-19T10:00:00' }),
      makeSession({ id: 'later', scheduledAt: '2026-09-25T15:00:00' }),
      makeSession({ id: 'sooner', scheduledAt: '2026-09-21T08:00:00' }),
    ];

    expect(
      normalizeUpcomingSessions({ sessions }, now).map((s) => s.id),
    ).toEqual(['sooner', 'later']);
    expect(
      normalizeUpcomingSessions({ data: sessions }, now).map((s) => s.id),
    ).toEqual(['sooner', 'later']);
    expect(normalizeUpcomingSessions(sessions, now).map((s) => s.id)).toEqual([
      'sooner',
      'later',
    ]);
  });

  it('returns empty array for invalid payloads', () => {
    expect(normalizeUpcomingSessions(null, now)).toEqual([]);
    expect(normalizeUpcomingSessions({}, now)).toEqual([]);
  });
});

describe('filterWorkouts', () => {
  const workouts = [
    makeWorkout({ id: 'w1', startDate: '2026-09-10', status: 'completed' }),
    makeWorkout({ id: 'w2', startDate: '2026-09-18', status: 'pending' }),
    makeWorkout({ id: 'w3', startDate: '2026-09-15', status: 'active' }),
  ];

  it('returns all workouts sorted descending by startDate for NAV.ALL', () => {
    expect(filterWorkouts(workouts, NAV.ALL).map((w) => w.id)).toEqual([
      'w2',
      'w3',
      'w1',
    ]);
  });

  it('filters only completed workouts for NAV.COMPLETED', () => {
    expect(filterWorkouts(workouts, NAV.COMPLETED).map((w) => w.id)).toEqual([
      'w1',
    ]);
  });

  it('filters non-completed workouts for NAV.PENDING', () => {
    expect(filterWorkouts(workouts, NAV.PENDING).map((w) => w.id)).toEqual([
      'w2',
      'w3',
    ]);
  });
});

describe('weekStart, weekLabel, and groupWorkoutsByWeek', () => {
  it('computes Monday as week start for any weekday including Sunday', () => {
    // 2026-09-14 is Monday, 2026-09-17 is Thursday, 2026-09-20 is Sunday
    expect(weekStart('2026-09-14')).toBe('2026-09-14');
    expect(weekStart('2026-09-17')).toBe('2026-09-14');
    expect(weekStart('2026-09-20')).toBe('2026-09-14');
  });

  it('returns relative labels for 0, 7, and 14 days ago, and date ranges otherwise', () => {
    const mondayToday = new Date(2026, 8, 14); // 2026-09-14 (Monday)
    expect(weekLabel('2026-09-14', mondayToday)).toBe(
      texts.screens.planHistorySections.weekTitle,
    );
    expect(weekLabel('2026-09-07', mondayToday)).toBe('Semana pasada');
    expect(weekLabel('2026-08-31', mondayToday)).toBe('Hace 2 semanas');
    expect(weekLabel('2026-08-24', mondayToday)).toBe('24 Ago - 30 Ago');
  });

  it('groups workouts by week sorted most recent week first', () => {
    const today = new Date(2026, 8, 14);
    const items = groupWorkoutsByWeek(
      [
        makeWorkout({ id: 'old', startDate: '2026-09-08' }),
        makeWorkout({ id: 'cur-1', startDate: '2026-09-16' }),
        makeWorkout({ id: 'cur-2', startDate: '2026-09-14' }),
      ],
      today,
    );

    expect(items).toHaveLength(5);
    expect(items[0]).toEqual({
      type: 'week',
      label: texts.screens.planHistorySections.weekTitle,
      weekStart: '2026-09-14',
    });
    expect(items[1].type === 'workout' && items[1].workout.id).toBe('cur-1');
    expect(items[2].type === 'workout' && items[2].workout.id).toBe('cur-2');
    expect(items[3]).toEqual({
      type: 'week',
      label: 'Semana pasada',
      weekStart: '2026-09-07',
    });
    expect(items[4].type === 'workout' && items[4].workout.id).toBe('old');
  });
});

describe('computePlanInfo', () => {
  it('counts assigned/completed and collects unique sorted days from open plans', () => {
    const workouts = [
      makeWorkout({
        id: 'open-1',
        status: 'active',
        endDate: '2026-09-30',
        daysOfWeek: [5, 1],
      }),
      makeWorkout({
        id: 'open-2',
        status: 'pending',
        daysOfWeek: [3, 1],
      }),
      makeWorkout({
        id: 'expired',
        status: 'pending',
        endDate: '2026-09-01',
        daysOfWeek: [6],
      }),
      makeWorkout({
        id: 'done',
        status: 'completed',
        endDate: '2026-09-30',
        daysOfWeek: [0],
      }),
    ];

    expect(computePlanInfo(workouts, '2026-09-17')).toEqual({
      assigned: 4,
      completed: 1,
      days: [1, 3, 5],
    });
  });
});

describe('getNextWorkout and getUpcomingWorkoutItems', () => {
  // 2026-09-17 is Thursday (day 4)
  const tomorrowStr = '2026-09-18'; // Friday (day 5)

  it('picks the earliest upcoming non-completed workout', () => {
    const workouts = [
      makeWorkout({
        id: 'done',
        status: 'completed',
        startDate: '2026-09-01',
        endDate: '2026-09-30',
        daysOfWeek: [5],
      }),
      makeWorkout({
        id: 'mon',
        contentName: 'Lunes',
        status: 'active',
        startDate: '2026-09-01',
        endDate: '2026-09-30',
        daysOfWeek: [1],
      }),
      makeWorkout({
        id: 'fri',
        contentName: 'Viernes',
        status: 'active',
        startDate: '2026-09-01',
        endDate: '2026-09-30',
        daysOfWeek: [5],
      }),
    ];

    const next = getNextWorkout(workouts, tomorrowStr);
    expect(next?.id).toBe('fri');
    expect(next?.nextDate).toBe('2026-09-18');
  });

  it('returns null when no upcoming workout exists', () => {
    const workouts = [
      makeWorkout({ id: 'done', status: 'completed', startDate: '2026-09-20' }),
    ];
    expect(getNextWorkout(workouts, tomorrowStr)).toBeNull();
  });

  it('slices upcoming workout items to the configured limit', () => {
    const workouts = Array.from({ length: 7 }, (_, i) =>
      makeWorkout({
        id: `w-${i}`,
        contentName: `Plan ${i}`,
        status: 'active',
        startDate: `2026-09-${String(20 + i).padStart(2, '0')}`,
      }),
    );

    const items = getUpcomingWorkoutItems(workouts, tomorrowStr, 5);
    expect(items).toHaveLength(5);
    expect(items[0].nextDate).toBe('2026-09-20');
    expect(items[4].nextDate).toBe('2026-09-24');
  });
});

describe('formatDayLabel and formatSessionDate', () => {
  it('returns tomorrow label when date matches tomorrowStr, else "D Mon"', () => {
    expect(formatDayLabel('2026-09-18', '2026-09-18')).toBe(
      texts.screens.planInfoSections.tomorrow,
    );
    expect(formatDayLabel('2026-09-20T08:00:00Z', '2026-09-18')).toBe('20 Sep');
  });

  it('formats valid session date with zero-padded HH:MM and returns input if invalid', () => {
    expect(formatSessionDate('2026-09-25T09:05:00')).toBe('25 Sep, 09:05');
    expect(formatSessionDate('not-a-date')).toBe('not-a-date');
  });
});
