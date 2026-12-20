import type { Activity } from '../db';

/**
 * Strict HH:MM parser. Returns minutes since midnight, or null for malformed
 * input (never NaN). Accepts 1- or 2-digit hours (0-23) and 2-digit minutes (0-59).
 */
function timeToMinutes(time: string): number | null {
  if (typeof time !== 'string' || !/^\d{1,2}:\d{2}$/.test(time)) return null;
  const [h, m] = time.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

/**
 * Detects overlapping activities. Activities are grouped by date so that
 * activities on DIFFERENT dates never conflict. Malformed times are skipped.
 */
export function detectConflicts(activities: Activity[]): [string, string][] {
  const byDate = new Map<string, { id: string; start: number; end: number }[]>();

  for (const a of activities) {
    if (!a || a.id == null || !a.time) continue;
    const start = timeToMinutes(a.time);
    if (start === null) continue;

    // Guard positive finite duration (default 60)
    const duration =
      typeof a.duration === 'number' && Number.isFinite(a.duration) && a.duration > 0
        ? a.duration
        : 60;

    const date = a.date ?? '';
    let bucket = byDate.get(date);
    if (!bucket) {
      bucket = [];
      byDate.set(date, bucket);
    }
    bucket.push({ id: a.id, start, end: start + duration });
  }

  const conflicts: [string, string][] = [];

  for (const bucket of byDate.values()) {
    bucket.sort((a, b) => a.start - b.start);
    for (let i = 0; i < bucket.length; i++) {
      for (let j = i + 1; j < bucket.length; j++) {
        if (bucket[j].start < bucket[i].end) {
          conflicts.push([bucket[i].id, bucket[j].id]);
        }
      }
    }
  }

  return conflicts;
}