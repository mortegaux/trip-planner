/**
 * Check-off persistence (trip-execution T2): the exact update TripDetails
 * performs must round-trip through the local Dexie store, and the record
 * must become sync-dirty (updatedAt set) so collaborators see it.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { db, getScopedActivities, setCurrentUserId } from '../db';

describe('check-off persistence', () => {
  beforeEach(async () => {
    await db.trips.clear();
    await db.activities.clear();
    setCurrentUserId('user-1');
    await db.trips.add({ id: 'trip-1', userId: 'user-1', name: 'Lisbon', startDate: '2027-04-02', endDate: '2027-04-05' });
    await db.activities.add({
      id: 'act-1',
      tripId: 'trip-1',
      userId: 'user-1',
      title: 'Museum',
      date: '2027-04-03',
      status: 'confirmed',
      source: 'user',
    });
  });

  it('completing writes completedAt + a dirty updatedAt', async () => {
    const before = Date.now();
    await db.activities.update('act-1', { completedAt: before, updatedAt: new Date(before).toISOString() });
    const [a] = await getScopedActivities('trip-1', 'user-1');
    expect(a.completedAt).toBe(before);
    expect(a.updatedAt).toBeTruthy();
    // Dirty filter shape: updatedAt parses and is recent.
    expect(new Date(a.updatedAt!).getTime()).toBeGreaterThanOrEqual(before - 1000);
  });

  it('un-completing writes null (== null contract)', async () => {
    await db.activities.update('act-1', { completedAt: 123, updatedAt: new Date().toISOString() });
    await db.activities.update('act-1', { completedAt: null, updatedAt: new Date().toISOString() });
    const [a] = await getScopedActivities('trip-1', 'user-1');
    expect(a.completedAt == null).toBe(true);
  });

  it('untouched records keep completedAt undefined (not done)', async () => {
    const [a] = await getScopedActivities('trip-1', 'user-1');
    expect(a.completedAt == null).toBe(true);
  });
});