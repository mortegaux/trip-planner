/**
 * Day-of execution logic (trip-execution T1). Pure functions over the trip
 * + activities + an injected "now", so every branch is unit-testable without
 * a clock, a DOM, or a database.
 */
import type { Activity, Trip } from '../db';
import { getTripDays } from './tripDays';
import { parseLocalDate } from './dates';

export type ExecutionPhase = 'undated' | 'before' | 'active' | 'after';

export type UpNextStatus = 'now' | 'upcoming' | 'overdue' | 'untimed';

export interface UpNext {
  activity: Activity;
  /** Minutes from now until the activity's start; null when untimed. */
  minutesUntil: number | null;
  status: UpNextStatus;
}

export interface ExecutionState {
  phase: ExecutionPhase;
  /** 1-based index of today within the trip days; null when not active. */
  dayIndex: number | null;
  totalDays: number | null;
  todayISO: string | null;
  /** Today's activities (sorted, completed included), empty outside active. */
  todayActivities: Activity[];
  completedCount: number;
  totalCount: number;
  upNext: UpNext | null;
  /** 'before' phase: whole days until the trip starts. */
  daysUntilStart: number | null;
  /** 'after' phase: whole days since the trip ended. */
  daysSinceEnd: number | null;
}

/** A start within this window reads as "now" rather than "upcoming". */
export const NOW_WINDOW_MINUTES = 15;

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

function toMinutes(time: string | undefined): number | null {
  if (!time) return null;
  const m = TIME_RE.exec(time);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

function localISODate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Whole local days between two ISO dates (DST-safe: rounded ms diff). */
function daysBetween(fromISO: string, toISO: string): number {
  const a = parseLocalDate(fromISO).getTime();
  const b = parseLocalDate(toISO).getTime();
  return Math.round((b - a) / 86400000);
}

function statusFor(minutesUntil: number): UpNextStatus {
  if (minutesUntil < 0) return 'overdue';
  if (minutesUntil <= NOW_WINDOW_MINUTES) return 'now';
  return 'upcoming';
}

function pickUpNext(todayActivities: Activity[], now: Date): UpNext | null {
  const unfinished = todayActivities.filter((a) => a.completedAt == null);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  // Timed + unfinished, split into upcoming/now and overdue.
  const upcoming: UpNext[] = [];
  const overdue: UpNext[] = [];
  const untimed: UpNext[] = [];
  for (const activity of unfinished) {
    const minutes = toMinutes(activity.time);
    if (minutes === null) {
      untimed.push({ activity, minutesUntil: null, status: 'untimed' });
      continue;
    }
    const minutesUntil = minutes - nowMinutes;
    const entry: UpNext = { activity, minutesUntil, status: statusFor(minutesUntil) };
    if (minutesUntil < 0) overdue.push(entry);
    else upcoming.push(entry);
  }

  // Priority: next timed activity at/after now, then overdue, then untimed.
  return upcoming[0] ?? overdue[0] ?? untimed[0] ?? null;
}

/** "[HH:MM] text" - the quick-note line format. */
export function formatQuickNoteLine(text: string, now: Date): string {
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `[${hh}:${mm}] ${text}`;
}

/** Human badge text for an up-next entry (day-mode panel). */
export function upNextBadge(up: UpNext): string {
  switch (up.status) {
    case 'now':
      return 'Happening now';
    case 'overdue':
      return 'Overdue';
    case 'untimed':
      return 'No time set';
    case 'upcoming': {
      const m = up.minutesUntil ?? 0;
      if (m < 60) return `in ${m} min`;
      const h = Math.floor(m / 60);
      const rem = m % 60;
      return rem === 0 ? `in ${h} h` : `in ${h} h ${rem} min`;
    }
  }
}

/**
 * Compute the day-of execution state for a trip at a given moment.
 * Never throws; degrades to the 'undated' phase when the trip range is
 * unusable (missing/invalid/inverted dates).
 */
export function getExecutionState(
  trip: Pick<Trip, 'startDate' | 'endDate'> | undefined,
  activities: Activity[],
  now: Date = new Date()
): ExecutionState {
  const todayISO = localISODate(now);
  const { days, hasValidRange } = getTripDays(trip, activities);

  const base: ExecutionState = {
    phase: 'undated',
    dayIndex: null,
    totalDays: null,
    todayISO,
    todayActivities: [],
    completedCount: 0,
    totalCount: 0,
    upNext: null,
    daysUntilStart: null,
    daysSinceEnd: null,
  };

  if (!hasValidRange || days.length === 0) return base;

  const dayIdx = days.findIndex((d) => d.date === todayISO);

  if (dayIdx === -1) {
    // Today is outside the trip range.
    if (todayISO < days[0].date) {
      return { ...base, phase: 'before', daysUntilStart: daysBetween(todayISO, days[0].date) };
    }
    return { ...base, phase: 'after', daysSinceEnd: daysBetween(days[days.length - 1].date, todayISO) };
  }

  const today = days[dayIdx];
  return {
    ...base,
    phase: 'active',
    dayIndex: dayIdx + 1,
    totalDays: days.length,
    todayActivities: today.activities,
    completedCount: today.activities.filter((a) => a.completedAt != null).length,
    totalCount: today.activities.length,
    upNext: pickUpNext(today.activities, now),
  };
}