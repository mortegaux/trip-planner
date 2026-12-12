import { describe, it, expect, beforeEach, vi } from 'vitest';
import { db, deleteTripWithTombstone, deleteActivityWithTombstone, cleanupOrphanedRecords, setCurrentUserId } from '../db';
import {
  blobToBase64,
  base64ToBlob,
  runSync,
  mergePulledChanges,
  getLastSyncTime,
} from '../utils/syncEngine';
import { setServerUrl, clearServerUrl } from '../utils/cloudConfig';
import { resetSignedOut, isSignedOut } from '../utils/authClient';
import type { Trip, Activity } from '../db';

describe('Sync Engine - Mirroring & Conflict Resolution', () => {
  beforeEach(async () => {
    await db.trips.clear();
    await db.activities.clear();
    await db.documents.clear();
    await db.deletedRecords.clear();
    await db.syncMeta.clear();
    vi.restoreAllMocks();
  });

  describe('Data Serialization Helpers', () => {
    it('converts Blob to base64 and back to Blob faithfully', async () => {
      const originalText = 'Hello Travel Sync World!';
      const blob = new Blob([originalText], { type: 'text/plain' });

      const base64 = await blobToBase64(blob);
      expect(typeof base64).toBe('string');
      expect(base64.length).toBeGreaterThan(0);

      const reconstructedBlob = base64ToBlob(base64, 'text/plain');
      const reconstructedText = await reconstructedBlob.text();
      expect(reconstructedText).toBe(originalText);
    });
  });

  describe('Last-Write-Wins (LWW) Conflict Resolution in mergePulledChanges', () => {
    it('applies remote trip when remote is newer than local', async () => {
      const tripId = crypto.randomUUID();
      const localTrip: Trip = {
        id: tripId,
        name: 'Local Version',
        startDate: '2026-06-01',
        endDate: '2026-06-10',
        updatedAt: '2026-06-01T10:00:00.000Z',
      };
      await db.trips.put(localTrip);

      const remoteTrip: Trip = {
        id: tripId,
        name: 'Remote Newer Version',
        startDate: '2026-06-01',
        endDate: '2026-06-12',
        updatedAt: '2026-06-01T11:00:00.000Z', // 1 hour newer
      };

      const result = await mergePulledChanges(
        { trips: [remoteTrip], activities: [], documents: [], deleted: [] },
        new Map()
      );

      expect(result.pulledCount).toBe(1);
      expect(result.conflictsResolved).toBe(1);

      const merged = await db.trips.get(tripId);
      expect(merged?.name).toBe('Remote Newer Version');
      expect(merged?.endDate).toBe('2026-06-12');
    });

    it('keeps local trip when local is newer than remote', async () => {
      const tripId = crypto.randomUUID();
      const localTrip: Trip = {
        id: tripId,
        name: 'Local Newer Version',
        startDate: '2026-06-01',
        endDate: '2026-06-15',
        updatedAt: '2026-06-01T12:00:00.000Z', // Newer
      };
      await db.trips.put(localTrip);

      const remoteTrip: Trip = {
        id: tripId,
        name: 'Remote Older Version',
        startDate: '2026-06-01',
        endDate: '2026-06-10',
        updatedAt: '2026-06-01T10:00:00.000Z', // Older
      };

      const result = await mergePulledChanges(
        { trips: [remoteTrip], activities: [], documents: [], deleted: [] },
        new Map()
      );

      expect(result.pulledCount).toBe(0);
      expect(result.conflictsResolved).toBe(1);

      const merged = await db.trips.get(tripId);
      expect(merged?.name).toBe('Local Newer Version');
      expect(merged?.endDate).toBe('2026-06-15');
    });

    it('applies remote activity update and handles conflict resolution', async () => {
      const tripId = crypto.randomUUID();
      const actId = crypto.randomUUID();

      const localAct: Activity = {
        id: actId,
        tripId,
        title: 'Local Dinner',
        date: '2026-06-02',
        time: '18:00',
        status: 'confirmed',
        source: 'user',
        updatedAt: '2026-06-02T08:00:00.000Z',
      };
      await db.activities.put(localAct);

      const remoteAct: Activity = {
        id: actId,
        tripId,
        title: 'Remote Dinner at Eiffel',
        date: '2026-06-02',
        time: '19:30',
        status: 'confirmed',
        source: 'user',
        updatedAt: '2026-06-02T09:00:00.000Z',
      };

      await mergePulledChanges(
        { trips: [], activities: [remoteAct], documents: [], deleted: [] },
        new Map()
      );

      const merged = await db.activities.get(actId);
      expect(merged?.title).toBe('Remote Dinner at Eiffel');
      expect(merged?.time).toBe('19:30');
    });

    it('applies remote deletion to local store', async () => {
      const tripId = crypto.randomUUID();
      await db.trips.put({
        id: tripId,
        name: 'To be deleted',
        startDate: '2026-07-01',
        endDate: '2026-07-05',
        updatedAt: '2026-06-01T00:00:00.000Z',
      });

      await mergePulledChanges(
        {
          trips: [],
          activities: [],
          documents: [],
          deleted: [
            { id: tripId, entityType: 'trip', deletedAt: '2026-06-02T00:00:00.000Z' },
          ],
        },
        new Map()
      );

      const check = await db.trips.get(tripId);
      expect(check).toBeUndefined();
    });

    it('respects local tombstones when remote tries to push an older record', async () => {
      const tripId = crypto.randomUUID();
      const deletedAt = '2026-06-05T12:00:00.000Z';

      const localTombstoneMap = new Map([
        [tripId, { id: tripId, entityType: 'trip' as const, deletedAt }],
      ]);

      const remoteTrip: Trip = {
        id: tripId,
        name: 'Zombie Trip',
        startDate: '2026-06-01',
        endDate: '2026-06-05',
        updatedAt: '2026-06-04T12:00:00.000Z', // Updated BEFORE local delete
      };

      await mergePulledChanges(
        { trips: [remoteTrip], activities: [], documents: [], deleted: [] },
        localTombstoneMap
      );

      const check = await db.trips.get(tripId);
      expect(check).toBeUndefined();
    });
  });

  describe('Tombstone Tracking & Deletion', () => {
    it('creates tombstones when deleteTripWithTombstone is called', async () => {
      const tripId = crypto.randomUUID();
      const actId = crypto.randomUUID();
      const docId = crypto.randomUUID();

      await db.trips.put({
        id: tripId,
        name: 'Trip to delete',
        startDate: '2026-08-01',
        endDate: '2026-08-05',
      });
      await db.activities.put({
        id: actId,
        tripId,
        title: 'Activity in trip',
        date: '2026-08-02',
        status: 'confirmed',
        source: 'user',
      });
      await db.documents.put({
        id: docId,
        tripId,
        name: 'doc.pdf',
        type: 'application/pdf',
        data: new Blob([]),
        category: 'Flight',
      });

      await deleteTripWithTombstone(tripId);

      // Verify all entities deleted
      expect(await db.trips.get(tripId)).toBeUndefined();
      expect(await db.activities.get(actId)).toBeUndefined();
      expect(await db.documents.get(docId)).toBeUndefined();

      // Verify tombstones recorded
      const tombstones = await db.deletedRecords.toArray();
      const tombstoneIds = tombstones.map(t => t.id);
      expect(tombstoneIds).toContain(tripId);
      expect(tombstoneIds).toContain(actId);
      expect(tombstoneIds).toContain(docId);
    });

    it('creates tombstone when deleteActivityWithTombstone is called', async () => {
      const actId = crypto.randomUUID();
      await db.activities.put({
        id: actId,
        tripId: 'trip-1',
        title: 'Single Activity',
        date: '2026-08-02',
        status: 'confirmed',
        source: 'user',
      });

      await deleteActivityWithTombstone(actId);

      expect(await db.activities.get(actId)).toBeUndefined();
      const tombstone = await db.deletedRecords.get(actId);
      expect(tombstone).toBeDefined();
      expect(tombstone?.entityType).toBe('activity');
    });
  });

  describe('Orphan Cleanup Routine', () => {
    it('purges activities and documents whose parent trip was deleted', async () => {
      const validTripId = crypto.randomUUID();
      const missingTripId = crypto.randomUUID();

      await db.trips.put({
        id: validTripId,
        name: 'Valid Trip',
        startDate: '2026-09-01',
        endDate: '2026-09-10',
      });

      const validActId = crypto.randomUUID();
      const orphanedActId = crypto.randomUUID();
      await db.activities.bulkPut([
        {
          id: validActId,
          tripId: validTripId,
          title: 'Valid Activity',
          date: '2026-09-02',
          status: 'confirmed',
          source: 'user',
        },
        {
          id: orphanedActId,
          tripId: missingTripId, // Orphan!
          title: 'Orphan Activity',
          date: '2026-09-02',
          status: 'confirmed',
          source: 'user',
        },
      ]);

      const orphanedDocId = crypto.randomUUID();
      await db.documents.put({
        id: orphanedDocId,
        tripId: missingTripId, // Orphan!
        name: 'orphan.pdf',
        type: 'application/pdf',
        data: new Blob([]),
        category: 'Hotel',
      });

      const stats = await cleanupOrphanedRecords();
      expect(stats.orphanedActivities).toBe(1);
      expect(stats.orphanedDocuments).toBe(1);

      expect(await db.activities.get(validActId)).toBeDefined();
      expect(await db.activities.get(orphanedActId)).toBeUndefined();
      expect(await db.documents.get(orphanedDocId)).toBeUndefined();
    });
  });

  describe('runSync Execution against the Frozen Server Contract', () => {
    const SERVER = 'https://trip.example.com';

    beforeEach(() => {
      clearServerUrl();
      resetSignedOut();
      localStorage.clear();
    });

    function jsonResponse(body: unknown, status = 200): Response {
      return {
        ok: status >= 200 && status < 300,
        status,
        json: async () => body,
        text: async () => JSON.stringify(body),
      } as Response;
    }

    it('pushes only records owned by the current user, with session credentials', async () => {
      setServerUrl(SERVER);
      setCurrentUserId('user-123');

      await db.trips.put({
        id: 't-mine',
        userId: 'user-123',
        name: 'Tokyo 2026',
        startDate: '2026-10-01',
        endDate: '2026-10-15',
        updatedAt: '2026-09-20T10:00:00.000Z',
      });
      // Another account's record on the same device must never upload.
      await db.trips.put({
        id: 't-theirs',
        userId: 'other-user',
        name: 'Not Mine',
        startDate: '2026-11-01',
        endDate: '2026-11-05',
        updatedAt: '2026-09-20T10:00:00.000Z',
      });

      const calls: Array<{ url: string; init: RequestInit }> = [];
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
        calls.push({ url: String(input), init: init ?? {} });
        return jsonResponse({
          success: true,
          serverTimestamp: 1758369600000,
          userId: 'user-123',
          pushed: { applied: { trips: 1, activities: 0, documents: 0, deleted: 0 } },
          pull: {
            trips: [
              {
                id: 't-remote',
                userId: 'user-123',
                name: 'Kyoto Extension',
                startDate: '2026-10-16',
                endDate: '2026-10-20',
                updatedAt: '2026-09-20T11:00:00.000Z',
              },
            ],
            activities: [],
            documents: [],
            deleted: [],
          },
        });
      });

      const result = await runSync();

      expect(result.success).toBe(true);
      expect(result.pushedCount).toBe(1);
      expect(result.pulledCount).toBe(1);

      // One request to the configured server, with cookie credentials.
      expect(calls).toHaveLength(1);
      expect(calls[0].url).toBe(`${SERVER}/api/sync`);
      expect(calls[0].init.credentials).toBe('include');

      // No identity headers are ever sent; the server reads the session.
      const headers = (calls[0].init.headers || {}) as Record<string, string>;
      expect(headers['x-user-id']).toBeUndefined();

      // Only the current user's record was pushed.
      const sentBody = JSON.parse(String(calls[0].init.body));
      expect(sentBody.push.trips).toHaveLength(1);
      expect(sentBody.push.trips[0].id).toBe('t-mine');

      // Remote trip merged into Dexie.
      const pulledTrip = await db.trips.get('t-remote');
      expect(pulledTrip?.name).toBe('Kyoto Extension');

      // Server sends epoch ms; lastSyncTime is stored as ISO.
      const lastSync = await getLastSyncTime();
      expect(lastSync).toBe(new Date(1758369600000).toISOString());
    });

    it('makes no network call in local-only mode', async () => {
      const spy = vi.spyOn(globalThis, 'fetch');

      const result = await runSync();

      expect(result.success).toBe(true);
      expect(result.skipped).toBe('local-only');
      expect(spy).not.toHaveBeenCalled();
    });

    it('marks signed out on 401 and stops retrying', async () => {
      setServerUrl(SERVER);
      const spy = vi
        .spyOn(globalThis, 'fetch')
        .mockResolvedValue(jsonResponse({ error: 'Unauthorized' }, 401));

      const result = await runSync();

      expect(result.success).toBe(false);
      expect(result.skipped).toBe('signed-out');
      expect(isSignedOut()).toBe(true);

      // A second attempt must not hit the network again.
      const second = await runSync();
      expect(second.skipped).toBe('signed-out');
      expect(spy).toHaveBeenCalledTimes(1);
    });

    it('returns an error when the server fails', async () => {
      setServerUrl(SERVER);
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        jsonResponse({ error: 'Internal sync error' }, 500)
      );

      const result = await runSync();

      expect(result.success).toBe(false);
      expect(result.error).toContain('Sync Server Error (500)');
    });

    it('clears pushed tombstones upon successful sync', async () => {
      setServerUrl(SERVER);
      setCurrentUserId('user-123');
      await db.deletedRecords.put({
        id: 'gone-1',
        userId: 'user-123',
        entityType: 'trip',
        deletedAt: new Date().toISOString(),
      });

      vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        jsonResponse({
          success: true,
          serverTimestamp: Date.now(),
          userId: 'user-123',
          pushed: { applied: { trips: 0, activities: 0, documents: 0, deleted: 1 } },
          pull: { trips: [], activities: [], documents: [], deleted: [] },
        })
      );

      await runSync();

      const remainingTombstones = await db.deletedRecords.toArray();
      expect(remainingTombstones).toHaveLength(0);
    });
  });
});
