import { describe, it, expect } from 'vitest';
import { getExecutionState, NOW_WINDOW_MINUTES } from '../utils/tripExecution';
import type { Activity } from '../db';

const act = (over: Partial<Activity> & { id: string; date: string }): Activity => ({
  tripId: 'trip-1',
  title: 'x',
  status: 'confirmed',
  source: 'user',
  ...over,
});

const trip = { startDate: '2027-04-02', endDate: '2027-04-05' };
/** Local 09:00 on Apr 3 2027 - day 2 of the trip. */
const at = (h: number, m: number, day = 3) => new Date(2027, 3, day, h, m, 0);

describe('getExecutionState - phases', () => {
  it('is active when today falls inside the range', () => {
    const s = getExecutionState(trip, [], at(9, 0));
    expect(s.phase).toBe('active');
    expect(s.dayIndex).toBe(2);
    expect(s.totalDays).toBe(4);
    expect(s.todayISO).toBe('2027-04-03');
  });

  it('is before when the trip has not started', () => {
    const s = getExecutionState(trip, [], new Date(2027, 3, 1, 12, 0));
    expect(s.phase).toBe('before');
    expect(s.daysUntilStart).toBe(1);
    expect(s.dayIndex).toBeNull();
  });

  it('is after when the trip has ended', () => {
    const s = getExecutionState(trip, [], new Date(2027, 3, 7, 12, 0));
    expect(s.phase).toBe('after');
    expect(s.daysSinceEnd).toBe(2);
  });

  it('is undated without a usable range', () => {
    const s = getExecutionState({ startDate: '', endDate: '' }, [act({ id: 'a', date: '2027-04-03' })], at(9, 0));
    expect(s.phase).toBe('undated');
    expect(s.todayActivities).toEqual([]);
    expect(s.upNext).toBeNull();
  });

  it('handles an undefined trip as undated', () => {
    expect(getExecutionState(undefined, [], at(9, 0)).phase).toBe('undated');
  });
});

describe('getExecutionState - today list and progress', () => {
  it('counts today activities and completions only', () => {
    const s = getExecutionState(
      trip,
      [
        act({ id: 'a', date: '2027-04-03', time: '09:00' }),
        act({ id: 'b', date: '2027-04-03', time: '12:00', completedAt: 1700000000000 }),
        act({ id: 'c', date: '2027-04-02', time: '08:00' }), // other day
        act({ id: 'd', date: '2027-04-09' }), // out of range
      ],
      at(9, 0)
    );
    expect(s.todayActivities.map((a) => a.id)).toEqual(['a', 'b']);
    expect(s.completedCount).toBe(1);
    expect(s.totalCount).toBe(2);
  });

  it('keeps completed activities in the today list (position stable)', () => {
    const s = getExecutionState(
      trip,
      [act({ id: 'a', date: '2027-04-03', time: '09:00', completedAt: 1 }), act({ id: 'b', date: '2027-04-03', time: '10:00' })],
      at(9, 0)
    );
    expect(s.todayActivities.map((a) => a.id)).toEqual(['a', 'b']);
  });
});

describe('getExecutionState - up next', () => {
  it('picks the next timed activity at/after now', () => {
    const s = getExecutionState(
      trip,
      [
        act({ id: 'past', date: '2027-04-03', time: '08:00' }),
        act({ id: 'next', date: '2027-04-03', time: '10:30' }),
        act({ id: 'later', date: '2027-04-03', time: '14:00' }),
      ],
      at(9, 0)
    );
    expect(s.upNext?.activity.id).toBe('next');
    expect(s.upNext?.minutesUntil).toBe(90);
    expect(s.upNext?.status).toBe('upcoming');
  });

  it('reads a start inside the window as now', () => {
    const inside = getExecutionState(trip, [act({ id: 'a', date: '2027-04-03', time: '09:10' })], at(9, 0));
    expect(inside.upNext?.status).toBe('now');
    expect(inside.upNext?.minutesUntil).toBe(10);
    const boundary = getExecutionState(trip, [act({ id: 'b', date: '2027-04-03', time: `09:${String(NOW_WINDOW_MINUTES).padStart(2, '0')}` })], at(9, 0));
    expect(boundary.upNext?.status).toBe('now');
  });

  it('reads a start just past the window as upcoming', () => {
    const s = getExecutionState(trip, [act({ id: 'a', date: '2027-04-03', time: `09:${String(NOW_WINDOW_MINUTES + 1).padStart(2, '0')}` })], at(9, 0));
    expect(s.upNext?.status).toBe('upcoming');
    expect(s.upNext?.minutesUntil).toBe(NOW_WINDOW_MINUTES + 1);
  });

  it('reads an exact start as now (0 minutes)', () => {
    const s = getExecutionState(trip, [act({ id: 'a', date: '2027-04-03', time: '09:00' })], at(9, 0));
    expect(s.upNext?.status).toBe('now');
    expect(s.upNext?.minutesUntil).toBe(0);
  });

  it('marks past activities overdue and prefers the next upcoming over them', () => {
    const s = getExecutionState(
      trip,
      [
        act({ id: 'missed', date: '2027-04-03', time: '07:00' }),
        act({ id: 'next', date: '2027-04-03', time: '11:00' }),
      ],
      at(9, 0)
    );
    expect(s.upNext?.activity.id).toBe('next');
  });

  it('falls back to overdue when nothing upcoming remains', () => {
    const s = getExecutionState(
      trip,
      [
        act({ id: 'missed1', date: '2027-04-03', time: '07:00' }),
        act({ id: 'missed2', date: '2027-04-03', time: '08:00' }),
      ],
      at(9, 0)
    );
    expect(s.upNext?.activity.id).toBe('missed1');
    expect(s.upNext?.status).toBe('overdue');
    expect(s.upNext?.minutesUntil).toBe(-120);
  });

  it('prefers overdue over untimed fallbacks', () => {
    const s = getExecutionState(
      trip,
      [
        act({ id: 'missed', date: '2027-04-03', time: '07:00' }),
        act({ id: 'free', date: '2027-04-03' }),
      ],
      at(9, 0)
    );
    // Overdue wins over untimed (time-based is more actionable).
    expect(s.upNext?.activity.id).toBe('missed');
  });

  it('shows an untimed activity when the day has no times at all', () => {
    const s = getExecutionState(trip, [act({ id: 'free', date: '2027-04-03' })], at(9, 0));
    expect(s.upNext?.activity.id).toBe('free');
    expect(s.upNext?.status).toBe('untimed');
    expect(s.upNext?.minutesUntil).toBeNull();
  });

  it('skips completed activities', () => {
    const s = getExecutionState(
      trip,
      [
        act({ id: 'done', date: '2027-04-03', time: '08:00', completedAt: 1 }),
        act({ id: 'next', date: '2027-04-03', time: '12:00' }),
      ],
      at(9, 0)
    );
    expect(s.upNext?.activity.id).toBe('next');
  });

  it('returns null when everything today is done', () => {
    const s = getExecutionState(
      trip,
      [act({ id: 'done', date: '2027-04-03', time: '08:00', completedAt: 1 })],
      at(9, 0)
    );
    expect(s.upNext).toBeNull();
  });

  it('treats malformed times as untimed', () => {
    const s = getExecutionState(
      trip,
      [
        act({ id: 'bad', date: '2027-04-03', time: '25:99' }),
        act({ id: 'good', date: '2027-04-03', time: 'nope' }),
      ],
      at(9, 0)
    );
    expect(s.upNext?.activity.id).toBe('bad');
    expect(s.upNext?.status).toBe('untimed');
  });

  it('does not surface up-next outside the active phase', () => {
    const before = getExecutionState(trip, [act({ id: 'a', date: '2027-04-03', time: '09:00' })], new Date(2027, 3, 1, 8, 0));
    expect(before.upNext).toBeNull();
    const after = getExecutionState(trip, [act({ id: 'a', date: '2027-04-03', time: '09:00' })], new Date(2027, 3, 9, 8, 0));
    expect(after.upNext).toBeNull();
  });
});

describe('getExecutionState - clock edges', () => {
  it('is DST-safe across a spring-forward boundary', () => {
    // US DST starts 2027-03-14 02:00. A 23-hour day: 09:00 -> 10:30 is still
    // 90 minutes of wall-clock planning, and the day still counts as one.
    const dstTrip = { startDate: '2027-03-13', endDate: '2027-03-16' };
    const s = getExecutionState(
      dstTrip,
      [
        act({ id: 'a', date: '2027-03-14', time: '08:30' }),
        act({ id: 'b', date: '2027-03-14', time: '10:30' }),
      ],
      new Date(2027, 2, 14, 9, 0, 0)
    );
    expect(s.phase).toBe('active');
    expect(s.dayIndex).toBe(2);
    expect(s.upNext?.activity.id).toBe('b');
    expect(s.upNext?.minutesUntil).toBe(90);
  });

  it('handles midnight exactly', () => {
    const s = getExecutionState(trip, [act({ id: 'a', date: '2027-04-03', time: '23:59' })], new Date(2027, 3, 3, 0, 0));
    expect(s.upNext?.minutesUntil).toBe(23 * 60 + 59);
  });

  it('handles 23:59 -> next day rollover as overdue on the same day', () => {
    const s = getExecutionState(trip, [act({ id: 'a', date: '2027-04-03', time: '09:00' })], new Date(2027, 3, 3, 23, 59));
    expect(s.upNext?.status).toBe('overdue');
    expect(s.upNext?.minutesUntil).toBe(-(23 * 60 + 59 - 9 * 60));
  });
});