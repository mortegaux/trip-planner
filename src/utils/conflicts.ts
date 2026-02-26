import type { Activity } from '../db';

function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

export function detectConflicts(activities: Activity[]): [number, number][] {
  const withTime = activities
    .filter(a => a.time && a.id != null)
    .map(a => ({
      id: a.id!,
      start: timeToMinutes(a.time!),
      end: timeToMinutes(a.time!) + (a.duration ?? 60),
    }))
    .sort((a, b) => a.start - b.start);

  const conflicts: [number, number][] = [];

  for (let i = 0; i < withTime.length; i++) {
    for (let j = i + 1; j < withTime.length; j++) {
      if (withTime[j].start < withTime[i].end) {
        conflicts.push([withTime[i].id, withTime[j].id]);
      } else {
        break;
      }
    }
  }

  return conflicts;
}
