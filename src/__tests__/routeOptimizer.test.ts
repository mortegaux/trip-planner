import { describe, it, expect } from 'vitest';
import { optimizeRoute, haversineDistance, calculateRouteDistance } from '../utils/routeOptimizer';

describe('haversineDistance', () => {
  it('returns 0 for same point', () => {
    expect(haversineDistance(0, 0, 0, 0)).toBe(0);
  });

  it('calculates distance between two known points', () => {
    // Tokyo to Osaka: ~400km
    const dist = haversineDistance(35.6762, 139.6503, 34.6937, 135.5023);
    expect(dist).toBeGreaterThan(380);
    expect(dist).toBeLessThan(420);
  });
});

describe('optimizeRoute', () => {
  it('returns empty for no activities', () => {
    expect(optimizeRoute([])).toEqual([]);
  });

  it('returns single activity unchanged', () => {
    const result = optimizeRoute([{ id: 'act-1', lat: 35.6, lng: 139.6 }]);
    expect(result).toEqual(['act-1']);
  });

  it('reorders by nearest neighbor', () => {
    // Three points: A(0,0), B(10,10), C(1,1)
    // Starting at A, nearest is C, then B
    const result = optimizeRoute([
      { id: 'act-1', lat: 0, lng: 0 },
      { id: 'act-2', lat: 10, lng: 10 },
      { id: 'act-3', lat: 1, lng: 1 },
    ]);
    expect(result).toEqual(['act-1', 'act-3', 'act-2']);
  });

  it('terminates cleanly with duplicate string ids and deduplicates output', () => {
    const result = optimizeRoute([
      { id: 'act-1', lat: 0, lng: 0 },
      { id: 'act-1', lat: 0, lng: 0 },
      { id: 'act-2', lat: 1, lng: 1 },
      { id: 'act-1', lat: 0, lng: 0 },
    ]);
    expect(result).toEqual(['act-1', 'act-2']);
    expect(new Set(result).size).toBe(result.length);
  });

  it('filters out NaN and Infinity coordinates', () => {
    const result = optimizeRoute([
      { id: 'act-1', lat: 0, lng: 0 },
      { id: 'act-bad-1', lat: NaN, lng: 1 },
      { id: 'act-bad-2', lat: 1, lng: Infinity },
      { id: 'act-2', lat: 1, lng: 1 },
    ]);
    expect(result).toEqual(['act-1', 'act-2']);
  });

  it('treats (0, 0) equator/prime-meridian coordinates as valid stops', () => {
    const result = optimizeRoute([
      { id: 'act-1', lat: 10, lng: 10 },
      { id: 'act-2', lat: 0, lng: 0 },
    ]);
    expect(result).toHaveLength(2);
    expect(result).toContain('act-2');
  });
});

describe('calculateRouteDistance', () => {
  it('sums sequential distances and skips non-finite entries', () => {
    const stops = [
      { lat: 0, lng: 0 },
      { lat: NaN, lng: 5 },
      { lat: 0, lng: 1 },
      { lat: 0, lng: 2 },
    ];
    const expected =
      haversineDistance(0, 0, 0, 1) + haversineDistance(0, 1, 0, 2);
    expect(calculateRouteDistance(stops)).toBeCloseTo(expected, 6);
  });

  it('returns 0 for fewer than two valid stops', () => {
    expect(calculateRouteDistance([])).toBe(0);
    expect(calculateRouteDistance([{ lat: NaN, lng: NaN }])).toBe(0);
  });
});
