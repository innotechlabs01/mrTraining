import { colors } from '../../../shared/theme/tokens';
import { texts } from '../../../shared/i18n/texts';
import { nextOccurrence } from './planSchedule';

const tUp = texts.screens.planInfoSections;
const tHist = texts.screens.planHistorySections;

export const NAV = {
  ALL: 'all',
  COMPLETED: 'completed',
  PENDING: 'pending',
} as const;

export type NavFilter = (typeof NAV)[keyof typeof NAV];

export type Workout = {
  id: string;
  contentName: string;
  contentType: string;
  modality: string;
  startDate: string;
  endDate?: string;
  status: string;
  progress: number;
  daysOfWeek?: number[];
};

export type TrainingSession = {
  id: string;
  title: string;
  scheduledAt: string;
  endAt?: string;
  location?: string;
  status: string;
};

export type ProgressSummary = {
  workoutsCompleted: number;
  totalVolume: number;
  avgCompletionRate: number;
  streak: number;
};

export type HistoryItem =
  | { type: 'week'; label: string; weekStart: string }
  | { type: 'workout'; workout: Workout };

export type PlanInfo = {
  assigned: number;
  completed: number;
  days: number[];
};

export type UpcomingWorkoutItem = {
  id: string;
  contentName: string;
  status: string;
  nextDate: string;
};

export type BadgeTone = 'primary' | 'success' | 'warning' | 'error' | 'neutral';

export const DAYS_LABELS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'] as const;

export const MONTHS = [
  'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun',
  'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic',
] as const;

export function toneForStatus(status: string): BadgeTone {
  const s = status.toLowerCase();
  if (s === 'completed' || s === 'active') return 'success';
  if (s === 'pending' || s === 'scheduled') return 'warning';
  return 'neutral';
}

export function toneForProgress(progress: number): string {
  if (progress >= 0.8) return colors.success;
  if (progress >= 0.4) return colors.warning;
  return colors.error;
}

export function normalizeWorkoutsResponse(data: unknown): Workout[] {
  if (Array.isArray(data)) return data as Workout[];
  if (!data || typeof data !== 'object') return [];

  const body = data as Record<string, unknown>;
  const raw = body.data ?? body.workouts ?? [];

  return Array.isArray(raw) ? (raw as Workout[]) : [];
}

export function normalizeUpcomingSessions(
  data: unknown,
  now: Date = new Date(),
): TrainingSession[] {
  let raw: unknown = [];
  if (Array.isArray(data)) {
    raw = data;
  } else if (data && typeof data === 'object') {
    const body = data as Record<string, unknown>;
    raw = body.data ?? body.sessions ?? [];
  }

  const list: TrainingSession[] = Array.isArray(raw) ? (raw as TrainingSession[]) : [];
  return list
    .filter((s) => new Date(s.scheduledAt) >= now)
    .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime());
}

export function filterWorkouts(workouts: Workout[], filter: NavFilter): Workout[] {
  const list = workouts.filter((w) => {
    if (filter === NAV.COMPLETED) return w.status === 'completed';
    if (filter === NAV.PENDING) return w.status !== 'completed';
    return true;
  });
  return list.sort((a, b) => b.startDate.localeCompare(a.startDate));
}

export function weekStart(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00');
  const day = d.getDay(); // 0 = dom ... 6 = sáb
  const diff = d.getDate() - day + (day === 0 ? -6 : 1); // lunes = inicio de semana
  return new Date(d.setDate(diff)).toISOString().slice(0, 10);
}

export function weekLabel(
  weekStartStr: string,
  today: Date,
  currentWeekTitle: string = tHist.weekTitle,
): string {
  const wk = new Date(weekStartStr + 'T00:00:00');
  const todayStart = new Date(today);
  todayStart.setHours(0, 0, 0, 0);

  const diffDays = Math.round((todayStart.getTime() - wk.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return currentWeekTitle;
  if (diffDays === 7) return 'Semana pasada';
  if (diffDays === 14) return 'Hace 2 semanas';

  const [y, m, d] = weekStartStr.split('-').map(Number);
  const end = new Date(y, m - 1, d + 6);
  return `${d} ${MONTHS[m - 1]} - ${end.getDate()} ${MONTHS[end.getMonth()]}`;
}

export function groupWorkoutsByWeek(
  workouts: Workout[],
  today: Date = new Date(),
): HistoryItem[] {
  const normalizedToday = new Date(today);
  normalizedToday.setHours(0, 0, 0, 0);

  const groups = new Map<string, { label: string; workouts: Workout[] }>();

  for (const w of workouts) {
    const wkStart = weekStart(w.startDate);
    const existing = groups.get(wkStart);
    if (existing) {
      existing.workouts.push(w);
    } else {
      groups.set(wkStart, {
        label: weekLabel(wkStart, normalizedToday),
        workouts: [w],
      });
    }
  }

  return Array.from(groups.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .flatMap(([wkStart, group]) => [
      { type: 'week' as const, label: group.label, weekStart: wkStart },
      ...group.workouts.map((w) => ({ type: 'workout' as const, workout: w })),
    ]);
}

export function computePlanInfo(workouts: Workout[], todayStr: string): PlanInfo {
  const openPlans = workouts.filter(
    (w) =>
      w.status !== 'completed' &&
      (!w.endDate || w.endDate.slice(0, 10) >= todayStr),
  );

  const days = new Set<number>();

  openPlans.forEach((w) => (w.daysOfWeek ?? []).forEach((d) => days.add(d)));

  return {
    assigned: workouts.length,
    completed: workouts.filter((w) => w.status === 'completed').length,
    days: [...days].sort((a, b) => a - b),
  };
}

export function getNextWorkout(
  workouts: Workout[],
  fromStr: string,
): (Workout & { nextDate: string }) | null {
  return (
    workouts
      .filter((w) => w.status !== 'completed')
      .map((w) => ({ ...w, nextDate: nextOccurrence(w, fromStr) }))
      .filter(
        (w): w is Workout & { nextDate: string } => w.nextDate !== null,
      )
      .sort((a, b) => a.nextDate.localeCompare(b.nextDate))[0] ?? null
  );
}

export function getUpcomingWorkoutItems(
  workouts: Workout[],
  fromStr: string,
  limit: number = 5,
): UpcomingWorkoutItem[] {
  return workouts
    .filter((w) => w.status !== 'completed')
    .map((w) => ({
      id: w.id,
      contentName: w.contentName,
      status: w.status,
      nextDate: nextOccurrence(w, fromStr),
    }))
    .filter((item): item is UpcomingWorkoutItem => item.nextDate !== null)
    .sort((a, b) => a.nextDate.localeCompare(b.nextDate))
    .slice(0, limit);
}

export function formatDayLabel(
  startDate: string,
  tomorrowStr: string,
  tomorrowLabel: string = tUp.tomorrow,
): string {
  const datePart = startDate.slice(0, 10);

  if (datePart === tomorrowStr) return tomorrowLabel;

  const [y, m, d] = datePart.split('-').map(Number);
  const dt = new Date(y, m - 1, d);

  return `${dt.getDate()} ${MONTHS[dt.getMonth()]}`;
}

export function formatSessionDate(dateStr: string): string {
  try {
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    const hh = d.getHours().toString().padStart(2, '0');
    const mm = d.getMinutes().toString().padStart(2, '0');

    return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${hh}:${mm}`;
  } catch {
    return dateStr;
  }
}
