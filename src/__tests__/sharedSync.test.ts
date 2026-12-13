/**
 * Shared-trips client data layer tests (T3): tripAccess mirror lifecycle,
 * writable-trip push filtering, purge-on-revoke, trip-scoped tombstones, and
 * access-aware scoped queries.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import {
  db,
  setCurrentUserId,
  getScopedTrips,
  getScopedActivities,
  getScopedDocuments,
  hasTripAccess,
  purgeTripLocally,
  deleteTripWithTombstone,
  deleteActivityWithTombstone,
  deleteDocumentWithTombstone,
  type Trip,
} from '../db';
import { runSync, applyMemberships } from '../utils/syncEngine';
import { useTripAccess } from '../hooks/useTripAccess';
import { setServerUrl, clearServerUrl } from '../utils/cloudConfig';
import { resetSignedOut } from '../utils/authClient';

const SERVER = 'https://trip.example.com';

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as Response;
}

function emptySyncResponse(overrides: Record<string, unknown> = {}) {
  return {
    success: true,
    serverTimestamp: Date.now(),
    userId: 'me',
    pushed: { applied: { trips: 0, activities: 0, documents: 0, deleted: 0 }, rejected: [] },
    pull: { trips: [], activities: [], documents: [], deleted: [] },
    memberships: [],
    ...overrides,
  };
}

describe('Shared trips - client data layer', () => {
  beforeEach(async () => {
    await db.trips.clear();
    await db.activities.clear();
    await db.documents.clear();
    await db.deletedRecords.clear();
    await db.tripAccess.clear();
    await db.syncMeta.clear();
    clearServerUrl();
    resetSignedOut();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  describe('purgeTripLocally', () => {
    it('removes the trip, its records and the access row, without tombstones', async () => {
      setCurrentUserId('me');
      await db.trips.add({ id: 't1', userId: 'other', name: 'Shared', startDate: '2026-06-01', endDate: '2026-06-05' } as Trip);
      await db.activities.add({ id: 'a1', tripId: 't1', userId: 'other', title: 'X', date: '2026-06-02', status: 'confirmed', source: 'user' });
      await db.documents.add({ id: 'd1', tripId: 't1', userId: 'other', name: 'f.pdf', type: 'application/pdf', data: new Blob(['x']), category: 'Other' });
      await db.tripAccess.put({ userId: 'me', tripId: 't1', role: 'viewer', updatedAt: new Date().toISOString() });

      await purgeTripLocally('t1', 'me');

      expect(await db.trips.get('t1')).toBeUndefined();
      expect(await db.activities.get('a1')).toBeUndefined();
      expect(await db.documents.get('d1')).toBeUndefined();
      expect(await db.tripAccess.where('[userId+tripId]').equals(['me', 't1']).first()).toBeUndefined();
      // Purge is NOT a deletion: no tombstones may be created (they would
      // re-propagate a trip the server already revoked).
      expect(await db.deletedRecords.count()).toBe(0);
    });
  });

  describe('applyMemberships', () => {
    it('mirrors memberships into tripAccess for the current user only', async () => {
      await applyMemberships(
        [
          { tripId: 't1', role: 'owner' },
          { tripId: 't2', role: 'editor' },
        ],
        'me'
      );

      const rows = await db.tripAccess.where('userId').equals('me').toArray();
      expect(rows).toHaveLength(2);
      expect(rows.find(r => r.tripId === 't2')?.role).toBe('editor');
    });

    it('replaces stale rows for the same user but keeps other users rows', async () => {
      await db.tripAccess.bulkPut([
        { userId: 'me', tripId: 'old-trip', role: 'viewer', updatedAt: '2026-01-01T00:00:00.000Z' },
        { userId: 'them', tripId: 'their-trip', role: 'editor', updatedAt: '2026-01-01T00:00:00.000Z' },
      ]);

      await applyMemberships([{ tripId: 'new-trip', role: 'owner' }], 'me');

      expect(await db.tripAccess.where('[userId+tripId]').equals(['me', 'old-trip']).first()).toBeUndefined();
      expect(await db.tripAccess.where('[userId+tripId]').equals(['me', 'new-trip']).first()).toBeDefined();
      // Another account's mirror on the same device is untouched.
      expect(await db.tripAccess.where('[userId+tripId]').equals(['them', 'their-trip']).first()).toBeDefined();
    });

    it('purges local shared trips missing from memberships (revocation)', async () => {
      setCurrentUserId('me');
      await db.trips.add({ id: 't-revoked', userId: 'owner-x', name: 'Revoked', startDate: '2026-06-01', endDate: '2026-06-05' } as Trip);
      await db.activities.add({ id: 'a1', tripId: 't-revoked', userId: 'owner-x', title: 'X', date: '2026-06-02', status: 'confirmed', source: 'user' });
      await db.tripAccess.put({ userId: 'me', tripId: 't-revoked', role: 'editor', updatedAt: '2026-01-01T00:00:00.000Z' });
      // A trip I own locally must survive even if absent from memberships
      // (e.g. pre-first-sync), and legacy unowned trips too.
      await db.trips.add({ id: 't-mine', userId: 'me', name: 'Mine', startDate: '2026-07-01', endDate: '2026-07-05' } as Trip);
      await db.trips.add({ id: 't-legacy', name: 'Legacy', startDate: '2026-08-01', endDate: '2026-08-05' } as Trip);

      const { purged } = await applyMemberships([{ tripId: 't-other', role: 'viewer' }], 'me');

      expect(purged).toBe(1);
      expect(await db.trips.get('t-revoked')).toBeUndefined();
      expect(await db.activities.get('a1')).toBeUndefined();
      expect(await db.trips.get('t-mine')).toBeDefined();
      expect(await db.trips.get('t-legacy')).toBeDefined();
    });
  });

  describe('runSync push filtering with shared trips', () => {
    beforeEach(() => {
      setServerUrl(SERVER);
      setCurrentUserId('me');
    });

    it('pushes owned trips and editor trips, never viewer trips', async () => {
      await db.trips.bulkAdd([
        { id: 't-mine', userId: 'me', name: 'Mine', startDate: '2026-06-01', endDate: '2026-06-05' },
        { id: 't-shared', userId: 'owner-x', name: 'Shared (I edit)', startDate: '2026-06-10', endDate: '2026-06-15' },
        { id: 't-view', userId: 'owner-y', name: 'Watch only', startDate: '2026-06-20', endDate: '2026-06-25' },
      ] as Trip[]);
      await db.activities.bulkAdd([
        { id: 'a-mine', tripId: 't-mine', userId: 'me', title: 'M', date: '2026-06-02', status: 'confirmed', source: 'user' },
        { id: 'a-shared', tripId: 't-shared', userId: 'me', title: 'S', date: '2026-06-11', status: 'confirmed', source: 'user' },
        { id: 'a-view', tripId: 't-view', userId: 'me', title: 'V', date: '2026-06-21', status: 'confirmed', source: 'user' },
      ]);
      await db.tripAccess.bulkPut([
        { userId: 'me', tripId: 't-shared', role: 'editor', updatedAt: new Date().toISOString() },
        { userId: 'me', tripId: 't-view', role: 'viewer', updatedAt: new Date().toISOString() },
      ]);

      const calls: Array<{ url: string; init: RequestInit }> = [];
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
        calls.push({ url: String(input), init: init ?? {} });
        return jsonResponse(emptySyncResponse({ memberships: [{ tripId: 't-mine', role: 'owner' }, { tripId: 't-shared', role: 'editor' }, { tripId: 't-view', role: 'viewer' }] }));
      });

      const result = await runSync();
      expect(result.success).toBe(true);

      const sent = JSON.parse(String(calls[0].init.body));
      const pushedTripIds = sent.push.trips.map((t: Trip) => t.id).sort();
      const pushedActIds = sent.push.activities.map((a: { id: string }) => a.id).sort();
      expect(pushedTripIds).toEqual(['t-mine', 't-shared']);
      expect(pushedActIds).toEqual(['a-mine', 'a-shared']);
    });

    it('applies memberships from the response and purges revoked trips', async () => {
      await db.trips.add({ id: 't-gone', userId: 'owner-x', name: 'About to be revoked', startDate: '2026-06-01', endDate: '2026-06-05' } as Trip);
      await db.tripAccess.put({ userId: 'me', tripId: 't-gone', role: 'editor', updatedAt: new Date().toISOString() });

      vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        jsonResponse(emptySyncResponse({ memberships: [] }))
      );

      const result = await runSync();
      expect(result.purgedTrips).toBe(1);
      expect(await db.trips.get('t-gone')).toBeUndefined();
      expect(await db.tripAccess.count()).toBe(0);
    });

    it('leaves tripAccess untouched when the server omits memberships (old server)', async () => {
      await db.tripAccess.put({ userId: 'me', tripId: 't-keep', role: 'viewer', updatedAt: new Date().toISOString() });

      vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        jsonResponse({
          success: true,
          serverTimestamp: Date.now(),
          userId: 'me',
          pushed: { applied: { trips: 0, activities: 0, documents: 0, deleted: 0 } },
          pull: { trips: [], activities: [], documents: [], deleted: [] },
        })
      );

      await runSync();
      expect(await db.tripAccess.where('[userId+tripId]').equals(['me', 't-keep']).first()).toBeDefined();
    });
  });

  describe('trip-scoped tombstones', () => {
    it('deleteTripWithTombstone stamps tripId on every tombstone', async () => {
      setCurrentUserId('me');
      await db.trips.add({ id: 't1', userId: 'me', name: 'Doomed', startDate: '2026-06-01', endDate: '2026-06-05' } as Trip);
      await db.activities.add({ id: 'a1', tripId: 't1', userId: 'me', title: 'X', date: '2026-06-02', status: 'confirmed', source: 'user' });
      await db.documents.add({ id: 'd1', tripId: 't1', userId: 'me', name: 'f.pdf', type: 'application/pdf', data: new Blob(['x']), category: 'Other' });

      await deleteTripWithTombstone('t1', 'me');

      const tombstones = await db.deletedRecords.toArray();
      expect(tombstones).toHaveLength(3);
      expect(tombstones.every((t) => t.tripId === 't1')).toBe(true);
    });

    it('deleteActivityWithTombstone and deleteDocumentWithTombstone stamp the parent tripId', async () => {
      setCurrentUserId('me');
      await db.activities.add({ id: 'a1', tripId: 'trip-7', userId: 'me', title: 'X', date: '2026-06-02', status: 'confirmed', source: 'user' });
      await db.documents.add({ id: 'd1', tripId: 'trip-7', userId: 'me', name: 'f.pdf', type: 'application/pdf', data: new Blob(['x']), category: 'Other' });

      await deleteActivityWithTombstone('a1', 'me');
      await deleteDocumentWithTombstone('d1', 'me');

      const actTomb = await db.deletedRecords.get('a1');
      const docTomb = await db.deletedRecords.get('d1');
      expect(actTomb?.tripId).toBe('trip-7');
      expect(docTomb?.tripId).toBe('trip-7');
    });
  });

  describe('access-aware scoped queries', () => {
    it('shows shared-trip records from every member to an authorized member', async () => {
      setCurrentUserId('me');
      await db.trips.add({ id: 't-shared', userId: 'owner-x', name: 'Shared', startDate: '2026-06-01', endDate: '2026-06-05' } as Trip);
      await db.tripAccess.put({ userId: 'me', tripId: 't-shared', role: 'editor', updatedAt: new Date().toISOString() });
      await db.activities.bulkAdd([
        { id: 'a1', tripId: 't-shared', userId: 'owner-x', title: 'Theirs', date: '2026-06-02', status: 'confirmed', source: 'user' },
        { id: 'a2', tripId: 't-shared', userId: 'me', title: 'Mine', date: '2026-06-03', status: 'confirmed', source: 'user' },
      ]);

      const trips = await getScopedTrips('me');
      expect(trips.map((t) => t.id)).toContain('t-shared');

      const acts = await getScopedActivities('t-shared', 'me');
      expect(acts.map((a) => a.id).sort()).toEqual(['a1', 'a2']);
    });

    it('hides trips and records from users without access', async () => {
      setCurrentUserId('me');
      await db.trips.add({ id: 't-secret', userId: 'owner-x', name: 'Secret', startDate: '2026-06-01', endDate: '2026-06-05' } as Trip);
      await db.activities.add({ id: 'a1', tripId: 't-secret', userId: 'owner-x', title: 'Hidden', date: '2026-06-02', status: 'confirmed', source: 'user' });

      expect(await getScopedTrips('me')).toHaveLength(0);
      expect(await hasTripAccess('t-secret', 'me')).toBe(false);
      expect(await getScopedActivities('t-secret', 'me')).toHaveLength(0);
      expect(await getScopedDocuments('t-secret', 'me')).toHaveLength(0);
    });
  });

  describe('useTripAccess', () => {
    it('reports owner for a locally owned trip', async () => {
      setCurrentUserId('me');
      await db.trips.add({ id: 't1', userId: 'me', name: 'Mine', startDate: '2026-06-01', endDate: '2026-06-05' } as Trip);

      const { result } = renderHook(() => useTripAccess('t1'));
      await waitFor(() => expect(result.current.role).toBe('owner'));
      expect(result.current.canEdit).toBe(true);
    });

    it('reports the membership role for a shared trip', async () => {
      setCurrentUserId('me');
      await db.trips.add({ id: 't2', userId: 'other', name: 'Shared', startDate: '2026-06-01', endDate: '2026-06-05' } as Trip);
      await db.tripAccess.put({ userId: 'me', tripId: 't2', role: 'viewer', updatedAt: new Date().toISOString() });

      const { result } = renderHook(() => useTripAccess('t2'));
      await waitFor(() => expect(result.current.role).toBe('viewer'));
      expect(result.current.canEdit).toBe(false);
    });

    it('editor membership grants canEdit', async () => {
      setCurrentUserId('me');
      await db.trips.add({ id: 't3', userId: 'other', name: 'Shared', startDate: '2026-06-01', endDate: '2026-06-05' } as Trip);
      await db.tripAccess.put({ userId: 'me', tripId: 't3', role: 'editor', updatedAt: new Date().toISOString() });

      const { result } = renderHook(() => useTripAccess('t3'));
      await waitFor(() => expect(result.current.role).toBe('editor'));
      expect(result.current.canEdit).toBe(true);
    });

    it('reports null role for a trip with no access row', async () => {
      setCurrentUserId('me');
      await db.trips.add({ id: 't4', userId: 'other', name: 'Stranger', startDate: '2026-06-01', endDate: '2026-06-05' } as Trip);

      const { result } = renderHook(() => useTripAccess('t4'));
      await waitFor(() => expect(result.current.role).toBe(null));
      expect(result.current.canEdit).toBe(false);
    });

    it('resolves to a null role for a missing tripId', async () => {
      const { result } = renderHook(() => useTripAccess(undefined));
      await waitFor(() => expect(result.current.role).toBe(null));
      expect(result.current.canEdit).toBe(false);
    });
  });
});