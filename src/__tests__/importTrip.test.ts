import { describe, it, expect } from 'vitest';
import { parseTripJSON, validateImportData } from '../utils/importTrip';

describe('validateImportData', () => {
  it('accepts valid export data', () => {
    const data = {
      version: 1,
      exportedAt: '2026-01-01T00:00:00Z',
      trip: { name: 'Test', startDate: '2026-01-01', endDate: '2026-01-05' },
      activities: [],
      documents: [],
    };
    expect(validateImportData(data)).toBe(true);
  });

  it('rejects data without version', () => {
    const data = { trip: { name: 'Test', startDate: '2026-01-01', endDate: '2026-01-05' }, activities: [], documents: [] };
    expect(validateImportData(data)).toBe(false);
  });

  it('rejects data without trip name', () => {
    const data = { version: 1, trip: { startDate: '2026-01-01', endDate: '2026-01-05' }, activities: [], documents: [] };
    expect(validateImportData(data)).toBe(false);
  });

  it('rejects data without trip dates', () => {
    const data = { version: 1, trip: { name: 'Test' }, activities: [], documents: [] };
    expect(validateImportData(data)).toBe(false);
  });

  it('rejects non-object input', () => {
    expect(validateImportData(null)).toBe(false);
    expect(validateImportData('string')).toBe(false);
  });
});

describe('parseTripJSON', () => {
  it('parses valid JSON string', () => {
    const json = JSON.stringify({
      version: 1,
      exportedAt: '2026-01-01T00:00:00Z',
      trip: { name: 'Test', startDate: '2026-01-01', endDate: '2026-01-05' },
      activities: [{ title: 'A1', date: '2026-01-01' }],
      documents: [],
    });
    const result = parseTripJSON(json);
    expect(result).not.toBeNull();
    expect(result!.trip.name).toBe('Test');
    expect(result!.activities).toHaveLength(1);
  });

  it('returns null for invalid JSON', () => {
    expect(parseTripJSON('not json')).toBeNull();
  });

  it('returns null for valid JSON but invalid structure', () => {
    expect(parseTripJSON('{"foo":"bar"}')).toBeNull();
  });
});
