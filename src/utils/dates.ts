/**
 * Date helpers.
 *
 * `new Date('2026-10-01')` parses date-only strings as UTC midnight.
 * For any user west of UTC that renders as the previous day
 * (Oct 1 00:00 UTC = Sep 30 19:00 in Chicago), so itineraries and
 * trip cards showed dates one day early. Date-only strings must be
 * parsed as local midnight.
 */
export function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}