import { describe, it, expect } from 'vitest';
import { getTripDays, countTripDays } from '../utils/tripDays';
import type { Activity } from '../db';

const act = (over: Partial<Activity> & { id: string; date: string }): Activity => ({
  tripId: 'trip-1',
  title: 'x',
  status: 'confirmed',
  source: 'user',
  ...over,
});

describe('getTripDays', () => {
  it('scaffolds every day of the range inclusive, even empty ones', () => {
    const { days, hasValidRange } = getTripDays(
      { startDate: '2027-04-02', endDate: '2027-04-05' },
      []
    );
    expect(hasValidRange).toBe(true);
    expect(days.map((d) => d.date)).toEqual([
      '2027-04-02',
      '2027-04-03',
      '2027-04-04',
      '2027-04-05',
    ]);
    expect(days.every((d) => d.activities.length === 0)).toBe(true);
  });

  it('single-day trip yields one day', () => {
    const { days } = getTripDays({ startDate: '2027-04-02', endDate: '2027-04-02' }, []);
    expect(days).toHaveLength(1);
  });

  it('sorts day activities by sortOrder then time', () => {
    const { days } = getTripDays({ startDate: '2027-04-02', endDate: '2027-04-03' }, [
      act({ id: 'a', date: '2027-04-02', title: 'later sort', sortOrder: 2, time: '09:00' }),
      act({ id: 'b', date: '2027-04-02', title: 'first sort', sortOrder: 0, time: '23:00' }),
      act({ id: 'c', date: '2027-04-02', title: 'no time wins', sortOrder: 1 }),
    ]);
    expect(days[0].activities.map((a) => a.id)).toEqual(['b', 'c', 'a']);
  });

  it('ties on sortOrder fall back to time', () => {
    const { days } = getTripDays({ startDate: '2027-04-02', endDate: '2027-04-02' }, [
      act({ id: 'a', date: '2027-04-02', time: '14:00', sortOrder: 0 }),
      act({ id: 'b', date: '2027-04-02', time: '09:00', sortOrder: 0 }),
    ]);
    expect(days[0].activities.map((a) => a.id)).toEqual(['b', 'a']);
  });

  it('sums per-day cost, ignoring non-numeric costs', () => {
    const { days } = getTripDays({ startDate: '2027-04-02', endDate: '2027-04-02' }, [
      act({ id: 'a', date: '2027-04-02', cost: 12.5 }),
      act({ id: 'b', date: '2027-04-02', cost: 7.5 }),
      act({ id: 'c', date: '2027-04-02', cost: undefined }),
    ]);
    expect(days[0].totalCost).toBeCloseTo(20);
  });

  it('marks only the matching day as today', () => {
    const { days } = getTripDays(
      { startDate: '2027-04-02', endDate: '2027-04-04' },
      [],
      '2027-04-03'
    );
    expect(days.map((d) => d.isToday)).toEqual([false, true, false]);
  });

  it('defaults today from the local clock', () => {
    const today = new Date();
    const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const { days } = getTripDays({ startDate: iso, endDate: iso }, []);
    expect(days[0].isToday).toBe(true);
  });

  it('buckets activities outside the range without hiding them', () => {
    const { days, outOfRange } = getTripDays({ startDate: '2027-04-02', endDate: '2027-04-03' }, [
      act({ id: 'in', date: '2027-04-03' }),
      act({ id: 'before', date: '2027-04-01' }),
      act({ id: 'after', date: '2027-04-09' }),
    ]);
    expect(days[1].activities.map((a) => a.id)).toEqual(['in']);
    expect(outOfRange.map((a) => a.id)).toEqual(['before', 'after']);
  });

  it('sorts out-of-range activities by date then order', () => {
    const { outOfRange } = getTripDays({ startDate: '2027-04-02', endDate: '2027-04-02' }, [
      act({ id: 'b2', date: '2027-04-05', sortOrder: 1 }),
      act({ id: 'b1', date: '2027-04-05', sortOrder: 0 }),
      act({ id: 'a1', date: '2027-04-01' }),
    ]);
    expect(outOfRange.map((a) => a.id)).toEqual(['a1', 'b1', 'b2']);
  });

  it('routes unparseable activity dates to out-of-range', () => {
    const { days, outOfRange } = getTripDays({ startDate: '2027-04-02', endDate: '2027-04-02' }, [
      act({ id: 'ok', date: '2027-04-02' }),
      act({ id: 'feb30', date: '2027-02-30' }),
      act({ id: 'junk', date: 'not-a-date' }),
      act({ id: 'empty', date: '' }),
    ]);
    expect(days[0].activities.map((a) => a.id)).toEqual(['ok']);
    expect(outOfRange.map((a) => a.id).sort()).toEqual(['empty', 'feb30', 'junk']);
  });

  it('rejects rollover dates like 2027-02-30 as a trip range', () => {
    const { hasValidRange, days } = getTripDays({ startDate: '2027-02-30', endDate: '2027-03-02' }, [
      act({ id: 'x', date: '2027-03-01' }),
    ]);
    expect(hasValidRange).toBe(false);
    // Fallback: activity dates become days.
    expect(days.map((d) => d.date)).toEqual(['2027-03-01']);
  });

  it('falls back to activity-only grouping when dates are missing', () => {
    const { days, hasValidRange, outOfRange } = getTripDays(
      { startDate: '', endDate: '' },
      [act({ id: 'x', date: '2027-05-01' }), act({ id: 'y', date: '2027-04-30' })]
    );
    expect(hasValidRange).toBe(false);
    expect(days.map((d) => d.date)).toEqual(['2027-04-30', '2027-05-01']);
    expect(outOfRange).toEqual([]);
  });

  it('handles an inverted range as a fallback, not a crash', () => {
    const { hasValidRange, days } = getTripDays(
      { startDate: '2027-04-05', endDate: '2027-04-02' },
      [act({ id: 'x', date: '2027-04-03' })]
    );
    expect(hasValidRange).toBe(false);
    expect(days.map((d) => d.date)).toEqual(['2027-04-03']);
  });

  it('handles undefined trip without throwing', () => {
    const { days, hasValidRange } = getTripDays(undefined, [act({ id: 'x', date: '2027-04-03' })]);
    expect(hasValidRange).toBe(false);
    expect(days.map((d) => d.date)).toEqual(['2027-04-03']);
  });

  it('steps across a DST boundary without skipping or repeating days', () => {
    // US DST starts 2027-03-14 (2:00 AM local). Local-day arithmetic must
    // still produce one entry per calendar day.
    const { days } = getTripDays({ startDate: '2027-03-12', endDate: '2027-03-16' }, []);
    expect(days.map((d) => d.date)).toEqual([
      '2027-03-12',
      '2027-03-13',
      '2027-03-14',
      '2027-03-15',
      '2027-03-16',
    ]);
  });

  it('steps across a month and year boundary', () => {
    const { days } = getTripDays({ startDate: '2026-12-30', endDate: '2027-01-02' }, []);
    expect(days.map((d) => d.date)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
  });

  it('caps runaway ranges instead of hanging', () => {
    // 1900-2100 is ~73k days; the scaffold must stop at the guard, not hang.
    // (Years 0-99 are rejected by the round-trip check - JS Date maps them
    // to 1900+ - so the cap is exercised with a realistic-but-huge range.)
    const { days } = getTripDays({ startDate: '1900-01-01', endDate: '2100-12-31' }, []);
    expect(days.length).toBeLessThanOrEqual(4000);
    expect(days.length).toBeGreaterThan(3900);
  });

  it('does not mutate the input activities array', () => {
    const input = [
      act({ id: 'b', date: '2027-04-02', sortOrder: 1 }),
      act({ id: 'a', date: '2027-04-02', sortOrder: 0 }),
    ];
    const snapshot = input.map((a) => a.id);
    getTripDays({ startDate: '2027-04-02', endDate: '2027-04-02' }, input);
    expect(input.map((a) => a.id)).toEqual(snapshot);
  });
});

describe('countTripDays', () => {
  it('counts inclusively', () => {
    expect(countTripDays('2027-04-02', '2027-04-05')).toBe(4);
    expect(countTripDays('2027-04-02', '2027-04-02')).toBe(1);
  });

  it('returns null for missing, unparseable, or inverted ranges', () => {
    expect(countTripDays(undefined, '2027-04-05')).toBeNull();
    expect(countTripDays('2027-02-30', '2027-03-02')).toBeNull();
    expect(countTripDays('2027-04-05', '2027-04-02')).toBeNull();
    expect(countTripDays('', '')).toBeNull();
  });

  it('is DST-safe across a spring-forward boundary', () => {
    // US DST starts 2027-03-14; the 23-hour day must still count as one day.
    expect(countTripDays('2027-03-13', '2027-03-15')).toBe(3);
  });

  it('counts across a year boundary', () => {
    expect(countTripDays('2026-12-30', '2027-01-02')).toBe(4);
  });
});