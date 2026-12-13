/**
 * Day scaffold for the itinerary timeline (itinerary-planning T1).
 *
 * Derives the full list of trip days from the trip's date range and buckets
 * activities into them. Pure + timezone-safe: all date math goes through
 * parseLocalDate (date-only strings must not be parsed as UTC).
 */
import type { Activity, Trip } from '../db';
import { parseLocalDate } from './dates';

export interface TripDay {
  /** YYYY-MM-DD, local calendar day. */
  date: string;
  /** Activities for this day, ordered by sortOrder then time. */
  activities: Activity[];
  /** Sum of activity costs for the day (trip currency, no conversion). */
  totalCost: number;
  /** True when this day is the user's local today. Display-only. */
  isToday: boolean;
}

export interface TripDaysResult {
  days: TripDay[];
  /**
   * Activities that could not be placed on a trip day: valid dates outside
   * the trip range, plus activities with unparseable dates. Flagged, never
   * hidden - deleting stays a user decision.
   */
  outOfRange: Activity[];
  /** False when the trip range is missing/invalid (or end < start); days are
   *  then derived from activity dates only and outOfRange stays empty. */
  hasValidRange: boolean;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
/** Runaway guard for pathological ranges (e.g. 9999-01-01 -> 0001-12-31). */
const MAX_DAY_ITERATIONS = 4000;

/**
 * Strict YYYY-MM-DD validity: the regex alone accepts 2026-02-30, which
 * parseLocalDate would silently roll over to March. Round-trip the parsed
 * date back to a string; only an exact match is a real calendar day.
 */
function isRealDate(dateStr: string | undefined): dateStr is string {
  if (!dateStr || !DATE_RE.test(dateStr)) return false;
  const year = Number(dateStr.slice(0, 4));
  const parsed = parseLocalDate(dateStr);
  const back = `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`;
  return back === dateStr && year > 0;
}

function toISODate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function sortDayActivities(list: Activity[]): Activity[] {
  return [...list].sort(
    (a, b) =>
      (a.sortOrder ?? 0) - (b.sortOrder ?? 0) ||
      (a.time || '').localeCompare(b.time || '')
  );
}

function sumCost(activities: Activity[]): number {
  return activities.reduce((sum, a) => sum + (Number(a.cost) || 0), 0);
}

/**
 * Inclusive day count for a trip range, or null when the range is missing,
 * unparseable, or inverted. DST-safe: local-midnight difference, rounded.
 */
export function countTripDays(startDate?: string, endDate?: string): number | null {
  if (!isRealDate(startDate) || !isRealDate(endDate)) return null;
  const start = parseLocalDate(startDate);
  const end = parseLocalDate(endDate);
  if (end.getTime() < start.getTime()) return null;
  return Math.round((end.getTime() - start.getTime()) / 86400000) + 1;
}

/**
 * Build the trip's day scaffold. Never throws; degrades to activity-only
 * grouping when the trip range is unusable.
 */
export function getTripDays(
  trip: Pick<Trip, 'startDate' | 'endDate'> | undefined,
  activities: Activity[],
  todayISO?: string
): TripDaysResult {
  const today = todayISO ?? toISODate(new Date());
  const startValid = isRealDate(trip?.startDate);
  const endValid = isRealDate(trip?.endDate);

  if (!trip || !startValid || !endValid) {
    // No usable range: group whatever dates the activities actually have.
    const byDate = new Map<string, Activity[]>();
    const unplaceable: Activity[] = [];
    for (const a of activities) {
      if (isRealDate(a.date)) {
        const bucket = byDate.get(a.date) ?? [];
        bucket.push(a);
        byDate.set(a.date, bucket);
      } else {
        unplaceable.push(a);
      }
    }
    const days: TripDay[] = [...byDate.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, list]) => ({
        date,
        activities: sortDayActivities(list),
        totalCost: sumCost(list),
        isToday: date === today,
      }));
    return { days, outOfRange: unplaceable, hasValidRange: false };
  }

  const start = parseLocalDate(trip.startDate);
  const end = parseLocalDate(trip.endDate);

  // Inverted range: treat as no usable range rather than showing nothing.
  if (start.getTime() > end.getTime()) {
    return getTripDays(undefined, activities, today);
  }

  const byDate = new Map<string, Activity[]>();
  const outOfRange: Activity[] = [];
  for (const a of activities) {
    if (!isRealDate(a.date)) {
      outOfRange.push(a);
      continue;
    }
    if (a.date < trip.startDate || a.date > trip.endDate) {
      outOfRange.push(a);
      continue;
    }
    const bucket = byDate.get(a.date) ?? [];
    bucket.push(a);
    byDate.set(a.date, bucket);
  }

  const days: TripDay[] = [];
  const cursor = new Date(start);
  let iterations = 0;
  while (cursor.getTime() <= end.getTime() && iterations < MAX_DAY_ITERATIONS) {
    const date = toISODate(cursor);
    const list = byDate.get(date) ?? [];
    days.push({
      date,
      activities: sortDayActivities(list),
      totalCost: sumCost(list),
      isToday: date === today,
    });
    cursor.setDate(cursor.getDate() + 1); // local-day arithmetic, DST-safe
    iterations += 1;
  }

  outOfRange.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      (a.sortOrder ?? 0) - (b.sortOrder ?? 0) ||
      (a.time || '').localeCompare(b.time || '')
  );

  return { days, outOfRange, hasValidRange: true };
}