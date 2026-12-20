import { describe, it, expect } from 'vitest';
import { detectConflicts } from '../utils/conflicts';
import type { Activity } from '../db';

const makeActivity = (overrides: Partial<Activity>): Activity => ({
  id: 'act-1', tripId: 'trip-1', title: 'Test', date: '2026-03-15',
  time: '09:00', duration: 60, status: 'confirmed', source: 'user', ...overrides,
});

describe('detectConflicts', () => {
  it('returns empty array when no conflicts', () => {
    const activities = [
      makeActivity({ id: 'act-1', time: '09:00', duration: 60 }),
      makeActivity({ id: 'act-2', time: '10:00', duration: 60 }),
    ];
    expect(detectConflicts(activities)).toEqual([]);
  });

  it('detects overlapping activities', () => {
    const activities = [
      makeActivity({ id: 'act-1', time: '09:00', duration: 90 }),
      makeActivity({ id: 'act-2', time: '10:00', duration: 60 }),
    ];
    const conflicts = detectConflicts(activities);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]).toEqual(['act-1', 'act-2']);
  });

  it('detects multiple overlaps', () => {
    const activities = [
      makeActivity({ id: 'act-1', time: '09:00', duration: 120 }),
      makeActivity({ id: 'act-2', time: '09:30', duration: 120 }),
      makeActivity({ id: 'act-3', time: '10:00', duration: 60 }),
    ];
    const conflicts = detectConflicts(activities);
    expect(conflicts.length).toBeGreaterThanOrEqual(2);
  });

  it('handles activities without time', () => {
    const activities = [
      makeActivity({ id: 'act-1', time: undefined, duration: 60 }),
      makeActivity({ id: 'act-2', time: '10:00', duration: 60 }),
    ];
    expect(detectConflicts(activities)).toEqual([]);
  });

  it('handles activities without duration', () => {
    const activities = [
      makeActivity({ id: 'act-1', time: '09:00', duration: undefined }),
      makeActivity({ id: 'act-2', time: '09:30', duration: 60 }),
    ];
    // Without duration, default to 60 minutes
    const conflicts = detectConflicts(activities);
    expect(conflicts).toHaveLength(1);
  });

  it('does not conflict for same time on different dates', () => {
    const activities = [
      makeActivity({ id: 'act-1', date: '2026-03-15', time: '09:00', duration: 60 }),
      makeActivity({ id: 'act-2', date: '2026-03-16', time: '09:00', duration: 60 }),
    ];
    expect(detectConflicts(activities)).toEqual([]);
  });

  it('skips malformed times without breaking detection on valid overlaps', () => {
    const activities = [
      makeActivity({ id: 'act-bad-1', time: 'invalid', duration: 60 }),
      makeActivity({ id: 'act-bad-2', time: '25:99', duration: 60 }),
      makeActivity({ id: 'act-bad-3', time: '', duration: 60 }),
      makeActivity({ id: 'act-1', time: '09:00', duration: 90 }),
      makeActivity({ id: 'act-2', time: '10:00', duration: 60 }),
    ];
    const conflicts = detectConflicts(activities);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]).toEqual(['act-1', 'act-2']);
  });
});
