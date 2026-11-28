import { describe, it, expect, beforeEach } from 'vitest';
import {
  db,
  setCurrentUserId,
  DEFAULT_USER_ID,
  getScopedTrips,
  getScopedActivities,
  getScopedDocuments,
  deleteTripWithTombstone,
  cleanupOrphanedRecords,
  type Trip,
} from '../db';

describe('Multi-Tenancy & User Scoping', () => {
  beforeEach(async () => {
    await db.trips.clear();
    await db.activities.clear();
    await db.documents.clear();
    await db.deletedRecords.clear();
    setCurrentUserId(DEFAULT_USER_ID);
  });

  it('automatically sets default userId and generates UUID on trip creation', async () => {
    const trip = await db.trips.add({
      name: 'User 1 Trip',
      startDate: '2026-05-01',
      endDate: '2026-05-05',
    } as unknown as Trip);

    const saved = await db.trips.get(trip);
    expect(saved).toBeDefined();
    expect(saved?.id).toBeDefined();
    expect(typeof saved?.id).toBe('string');
    expect(saved?.userId).toBe(DEFAULT_USER_ID);
    expect(saved?.updatedAt).toBeDefined();
  });

  it('preserves explicitly provided userId on all models', async () => {
    const customUser = 'tenant-xyz';
    const tripId = crypto.randomUUID();

    await db.trips.add({
      id: tripId,
      userId: customUser,
      name: 'Custom Tenant Trip',
      startDate: '2026-06-01',
      endDate: '2026-06-10',
    });

    const actId = crypto.randomUUID();
    await db.activities.add({
      id: actId,
      tripId,
      userId: customUser,
      title: 'Tenant Activity',
      date: '2026-06-02',
      status: 'confirmed',
      source: 'user',
    });

    const docId = crypto.randomUUID();
    await db.documents.add({
      id: docId,
      tripId,
      userId: customUser,
      name: 'ticket.pdf',
      type: 'application/pdf',
      data: new Blob(['test']),
      category: 'Flight',
    });

    const savedTrip = await db.trips.get(tripId);
    expect(savedTrip?.userId).toBe(customUser);

    const savedAct = await db.activities.get(actId);
    expect(savedAct?.userId).toBe(customUser);

    const savedDoc = await db.documents.get(docId);
    expect(savedDoc?.userId).toBe(customUser);
  });

  it('isolates data between tenants in scoped queries', async () => {
    const userA = 'user-alpha';
    const userB = 'user-beta';

    const tripA = crypto.randomUUID();
    const tripB = crypto.randomUUID();

    await db.trips.bulkAdd([
      { id: tripA, userId: userA, name: 'Alpha Vacation', startDate: '2026-07-01', endDate: '2026-07-10' },
      { id: tripB, userId: userB, name: 'Beta Vacation', startDate: '2026-08-01', endDate: '2026-08-10' },
    ]);

    await db.activities.bulkAdd([
      { id: crypto.randomUUID(), tripId: tripA, userId: userA, title: 'Alpha Museum', date: '2026-07-02', status: 'confirmed', source: 'user' },
      { id: crypto.randomUUID(), tripId: tripB, userId: userB, title: 'Beta Concert', date: '2026-08-03', status: 'confirmed', source: 'user' },
    ]);

    await db.documents.bulkAdd([
      { id: crypto.randomUUID(), tripId: tripA, userId: userA, name: 'Alpha Doc', type: 'text/plain', data: new Blob(['a']), category: 'Other' },
      { id: crypto.randomUUID(), tripId: tripB, userId: userB, name: 'Beta Doc', type: 'text/plain', data: new Blob(['b']), category: 'Other' },
    ]);

    // Query for userA
    const tripsForA = await getScopedTrips(userA);
    expect(tripsForA).toHaveLength(1);
    expect(tripsForA[0].name).toBe('Alpha Vacation');

    const actsForA = await getScopedActivities(tripA, userA);
    expect(actsForA).toHaveLength(1);
    expect(actsForA[0].title).toBe('Alpha Museum');

    const docsForA = await getScopedDocuments(tripA, userA);
    expect(docsForA).toHaveLength(1);
    expect(docsForA[0].name).toBe('Alpha Doc');

    // Query for userB
    const tripsForB = await getScopedTrips(userB);
    expect(tripsForB).toHaveLength(1);
    expect(tripsForB[0].name).toBe('Beta Vacation');

    // Cross-tenant access returns empty
    const actsCrossTenant = await getScopedActivities(tripA, userB);
    expect(actsCrossTenant).toHaveLength(0);
  });

  it('records scoped userId on tombstones when deleting records', async () => {
    const user = 'tenant-tombstone';
    const tripId = crypto.randomUUID();
    const actId = crypto.randomUUID();

    await db.trips.add({ id: tripId, userId: user, name: 'To Delete', startDate: '2026-09-01', endDate: '2026-09-05' });
    await db.activities.add({ id: actId, tripId, userId: user, title: 'To Delete Act', date: '2026-09-02', status: 'confirmed', source: 'user' });

    await deleteTripWithTombstone(tripId, user);

    const tombstones = await db.deletedRecords.where('userId').equals(user).toArray();
    expect(tombstones).toHaveLength(2);
    expect(tombstones.map(t => t.id)).toContain(tripId);
    expect(tombstones.map(t => t.id)).toContain(actId);
    expect(tombstones.every(t => t.userId === user)).toBe(true);
  });

  it('scopes orphan cleanup to specified user without touching other tenants', async () => {
    const userA = 'user-clean-a';
    const userB = 'user-clean-b';

    const orphanedActA = crypto.randomUUID();
    const orphanedActB = crypto.randomUUID();

    // Insert orphaned activities without parent trip
    await db.activities.bulkAdd([
      { id: orphanedActA, tripId: 'non-existent-a', userId: userA, title: 'Orphan A', date: '2026-01-01', status: 'confirmed', source: 'user' },
      { id: orphanedActB, tripId: 'non-existent-b', userId: userB, title: 'Orphan B', date: '2026-01-01', status: 'confirmed', source: 'user' },
    ]);

    const result = await cleanupOrphanedRecords(userA);
    expect(result.orphanedActivities).toBe(1);

    // Orphan A should be deleted
    expect(await db.activities.get(orphanedActA)).toBeUndefined();
    // Orphan B belonging to userB should NOT be touched
    expect(await db.activities.get(orphanedActB)).toBeDefined();
  });
});
