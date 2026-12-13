/**
 * parseLocalDate regression guard.
 *
 * Date-only strings ('YYYY-MM-DD') parse as UTC midnight with `new Date()`,
 * which renders as the previous day for viewers west of UTC. parseLocalDate
 * builds a local-midnight date, so the displayed calendar day always matches
 * the stored day regardless of timezone.
 */
import { describe, it, expect } from 'vitest';
import { parseLocalDate } from '../utils/dates';

describe('parseLocalDate', () => {
  it('builds a local-midnight date matching the stored calendar day', () => {
    const d = parseLocalDate('2026-10-01');
    expect(d.getFullYear()).toBe(2026);
    expect(d.getMonth()).toBe(9); // October is month index 9
    expect(d.getDate()).toBe(1);
    expect(d.getHours()).toBe(0);
    expect(d.getMinutes()).toBe(0);
  });

  it('keeps the stored day in every component, timezone-invariant', () => {
    // The whole point: local parsing never shifts the calendar day,
    // so this holds in UTC, in Chicago, and anywhere else.
    const cases: Array<[string, number, number, number]> = [
      ['2026-06-01', 2026, 5, 1],
      ['2026-10-07', 2026, 9, 7],
      ['2026-01-10', 2026, 0, 10],
    ];
    for (const [iso, y, m, day] of cases) {
      const d = parseLocalDate(iso);
      expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([y, m, day]);
    }
  });

  it('handles month and year boundaries', () => {
    expect(parseLocalDate('2026-02-28').getDate()).toBe(28);
    expect(parseLocalDate('2028-02-29').getMonth()).toBe(1); // leap day
    expect(parseLocalDate('2026-12-31').getDate()).toBe(31);
    expect(parseLocalDate('2027-01-01').getMonth()).toBe(0);
  });
});