import { describe, it, expect } from 'vitest';
import { optimizeRoute, haversineDistance } from '../utils/routeOptimizer';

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
});
