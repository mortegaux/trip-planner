/**
 * Client sync engine.
 *
 * Mirrors local IndexedDB state with the self-hosted server
 * (server/sync.js is the frozen contract). Identity comes ONLY from the
 * authenticated session cookie: no identity headers are ever sent, and the
 * server derives the user from the session alone.
 *
 * Opt-in: with no server URL configured the engine never touches the network
 * (local-only mode). A 401 flips the shared signed-out flag once instead of
 * retrying in a loop.
 */
import { db, cleanupOrphanedRecords, getCurrentUserId, purgeTripLocally } from '../db';
import type { Trip, Activity, Document, DeletedRecord, TripRole } from '../db';
import { getServerUrl, isCloudEnabled } from './cloudConfig';
import { markSignedOut, isSignedOut } from './authClient';

export interface SyncPushPayload {
  trips: Trip[];
  activities: Activity[];
  documents: Array<Omit<Document, 'data'> & { data: string }>;
  deleted: DeletedRecord[];
}

export interface SyncPullPayload {
  trips: Trip[];
  activities: Activity[];
  documents: Array<Omit<Document, 'data'> & { data: string }>;
  /** Server returns deletedAt as epoch milliseconds. */
  deleted: Array<{ id: string; entityType: 'trip' | 'activity' | 'document'; deletedAt: string | number }>;
}

/**
 * Response shape of POST /api/sync (see server/sync.js).
 * serverTimestamp is epoch milliseconds, not an ISO string.
 */
export interface SyncResponse {
  success: boolean;
  serverTimestamp: number;
  userId: string;
  pushed: {
    applied: {
      trips: number;
      activities: number;
      documents: number;
      deleted: number;
    };
    /** Records the server refused (ACL). Older servers omit this. */
    rejected?: Array<{ id: string | null; entityType: string; tripId: string | null; reason: string }>;
  };
  pull: SyncPullPayload;
  /**
   * Server-granted memberships (owned trips included, role 'owner'). Older
   * servers omit this; the client then keeps whatever tripAccess it has.
   */
  memberships?: Array<{ tripId: string; role: TripRole }>;
}

export interface SyncResult {
  success: boolean;
  serverTimestamp?: string;
  pushedCount: number;
  pulledCount: number;
  conflictsResolved: number;
  /** Shared trips removed locally because the server revoked access. */
  purgedTrips?: number;
  error?: string;
  /** Set when no network call was made, with the reason. */
  skipped?: 'local-only' | 'signed-out';
}

export type SyncStateListener = (status: {
  isSyncing: boolean;
  lastSyncTime: string | null;
  error: string | null;
  signedOut: boolean;
}) => void;

const listeners = new Set<SyncStateListener>();
let isSyncing = false;
let lastSyncError: string | null = null;

export function subscribeSyncState(listener: SyncStateListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notifySyncState(lastSyncTime: string | null) {
  for (const listener of listeners) {
    try {
      listener({
        isSyncing,
        lastSyncTime,
        error: lastSyncError,
        signedOut: isSignedOut(),
      });
    } catch (err) {
      console.error('Error notifying sync listener:', err);
    }
  }
}

/**
 * Convert a browser Blob to a Base64 encoded string.
 */
export async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = reader.result as string;
      const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      resolve(base64);
    };
    reader.onerror = () => reject(reader.error || new Error('Failed to read blob'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Convert a Base64 encoded string back to a browser Blob.
 */
export function base64ToBlob(base64: string, mimeType: string = 'application/octet-stream'): Blob {
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

/**
 * Retrieve the timestamp of the last successful sync (ISO string).
 */
export async function getLastSyncTime(): Promise<string | null> {
  const meta = await db.syncMeta.get('lastSyncTime');
  return meta?.value || null;
}

/**
 * Store the timestamp of the last successful sync.
 */
export async function setLastSyncTime(timestamp: string): Promise<void> {
  await db.syncMeta.put({ key: 'lastSyncTime', value: timestamp });
}

/**
 * Resolve conflicts and merge pulled changes into the local Dexie store
 * using Last-Write-Wins (LWW) resolution.
 */
export async function mergePulledChanges(
  pull: SyncPullPayload,
  localTombstones: Map<string, DeletedRecord>
): Promise<{ pulledCount: number; conflictsResolved: number }> {
  let pulledCount = 0;
  let conflictsResolved = 0;

  await db.transaction('rw', [db.trips, db.activities, db.documents, db.deletedRecords], async () => {
    // 1. Merge Trips
    if (Array.isArray(pull.trips)) {
      for (const remoteTrip of pull.trips) {
        const localTrip = await db.trips.get(remoteTrip.id);
        const tombstone = localTombstones.get(remoteTrip.id);

        if (tombstone) {
          // If deleted locally after or at remote update time, local deletion wins
          if (new Date(tombstone.deletedAt).getTime() >= new Date(remoteTrip.updatedAt || 0).getTime()) {
            conflictsResolved++;
            continue;
          }
          // Remote update is newer than local deletion: resurrect remote trip
          await db.deletedRecords.delete(remoteTrip.id);
        }

        if (localTrip) {
          const localTime = new Date(localTrip.updatedAt || 0).getTime();
          const remoteTime = new Date(remoteTrip.updatedAt || 0).getTime();

          if (remoteTime >= localTime) {
            await db.trips.put(remoteTrip);
            pulledCount++;
            if (remoteTime > localTime) {
              conflictsResolved++;
            }
          } else {
            // Local is newer: local wins
            conflictsResolved++;
          }
        } else {
          await db.trips.put(remoteTrip);
          pulledCount++;
        }
      }
    }

    // 2. Merge Activities
    if (Array.isArray(pull.activities)) {
      for (const remoteAct of pull.activities) {
        const localAct = await db.activities.get(remoteAct.id);
        const tombstone = localTombstones.get(remoteAct.id);

        if (tombstone) {
          if (new Date(tombstone.deletedAt).getTime() >= new Date(remoteAct.updatedAt || 0).getTime()) {
            conflictsResolved++;
            continue;
          }
          await db.deletedRecords.delete(remoteAct.id);
        }

        if (localAct) {
          const localTime = new Date(localAct.updatedAt || 0).getTime();
          const remoteTime = new Date(remoteAct.updatedAt || 0).getTime();

          if (remoteTime >= localTime) {
            await db.activities.put(remoteAct);
            pulledCount++;
            if (remoteTime > localTime) {
              conflictsResolved++;
            }
          } else {
            conflictsResolved++;
          }
        } else {
          await db.activities.put(remoteAct);
          pulledCount++;
        }
      }
    }

    // 3. Merge Documents
    if (Array.isArray(pull.documents)) {
      for (const remoteDoc of pull.documents) {
        const localDoc = await db.documents.get(remoteDoc.id);
        const tombstone = localTombstones.get(remoteDoc.id);

        if (tombstone) {
          if (new Date(tombstone.deletedAt).getTime() >= new Date(remoteDoc.updatedAt || 0).getTime()) {
            conflictsResolved++;
            continue;
          }
          await db.deletedRecords.delete(remoteDoc.id);
        }

        const docBlob = remoteDoc.data ? base64ToBlob(remoteDoc.data, remoteDoc.type) : new Blob([]);
        const docRecord: Document = {
          id: remoteDoc.id,
          tripId: remoteDoc.tripId,
          name: remoteDoc.name,
          type: remoteDoc.type,
          data: docBlob,
          category: remoteDoc.category,
          updatedAt: remoteDoc.updatedAt,
        };

        if (localDoc) {
          const localTime = new Date(localDoc.updatedAt || 0).getTime();
          const remoteTime = new Date(remoteDoc.updatedAt || 0).getTime();

          if (remoteTime >= localTime) {
            await db.documents.put(docRecord);
            pulledCount++;
            if (remoteTime > localTime) {
              conflictsResolved++;
            }
          } else {
            conflictsResolved++;
          }
        } else {
          await db.documents.put(docRecord);
          pulledCount++;
        }
      }
    }

    // 4. Merge Remote Deletions
    if (Array.isArray(pull.deleted)) {
      for (const del of pull.deleted) {
        const table =
          del.entityType === 'trip' ? db.trips
          : del.entityType === 'activity' ? db.activities
          : del.entityType === 'document' ? db.documents
          : null;
        if (!table) continue;

        const local = await table.get(del.id);
        if (local) {
          const localTime = new Date(local.updatedAt || 0).getTime();
          const delTime = new Date(del.deletedAt).getTime();
          if (delTime >= localTime) {
            await table.delete(del.id);
            pulledCount++;
          } else {
            conflictsResolved++;
          }
        }
      }
    }
  });

  return { pulledCount, conflictsResolved };
}

/**
 * Refresh the local tripAccess mirror from the server's memberships array and
 * purge local copies of trips whose access was revoked (a trip that is not
 * mine locally and no longer appears in memberships). Owned and legacy
 * (no userId) local trips are exempt: they may predate the first sync.
 *
 * Exported for tests; in production only runSync calls it.
 */
export async function applyMemberships(
  memberships: Array<{ tripId: string; role: TripRole }>,
  userId: string
): Promise<{ purged: number }> {
  const now = new Date().toISOString();
  const membershipIds = new Set(memberships.map((m) => m.tripId));

  // Purge BEFORE rewriting tripAccess: the membership set is the source of
  // truth, and purgeTripLocally removes the per-user access row too.
  let purged = 0;
  const localTrips = await db.trips.toArray();
  for (const trip of localTrips) {
    if (!trip.userId || trip.userId === userId) continue; // owned or legacy: exempt
    if (membershipIds.has(trip.id)) continue;
    await purgeTripLocally(trip.id, userId);
    purged++;
  }

  await db.tripAccess.where('userId').equals(userId).delete();
  if (memberships.length > 0) {
    await db.tripAccess.bulkPut(
      memberships.map((m) => ({ userId, tripId: m.tripId, role: m.role, updatedAt: now }))
    );
  }
  return { purged };
}

/**
 * Main sync: mirror local IndexedDB state with the configured server in one
 * round trip. Never makes a network call in local-only mode or while signed
 * out; a 401 marks the shared signed-out state exactly once.
 */
export async function runSync(options?: {
  signal?: AbortSignal;
}): Promise<SyncResult> {
  if (isSyncing) {
    return {
      success: false,
      pushedCount: 0,
      pulledCount: 0,
      conflictsResolved: 0,
      error: 'Sync already in progress',
    };
  }

  // Local-only mode: no server configured, so no network call, ever.
  if (!isCloudEnabled()) {
    return {
      success: true,
      pushedCount: 0,
      pulledCount: 0,
      conflictsResolved: 0,
      skipped: 'local-only',
    };
  }

  // Signed out (including after a 401): wait for sign-in instead of retrying.
  if (isSignedOut()) {
    return {
      success: false,
      pushedCount: 0,
      pulledCount: 0,
      conflictsResolved: 0,
      skipped: 'signed-out',
      error: 'Signed out - sign in again to sync',
    };
  }

  isSyncing = true;
  lastSyncError = null;
  const currentLastSync = await getLastSyncTime();
  notifySyncState(currentLastSync);

  const serverUrl = getServerUrl();
  // Strict scoping: only records owned by the current identity are pushed,
  // so records belonging to another account on this device never upload.
  const syncUserId = getCurrentUserId();

  try {
    // 1. Clean up local orphaned child records before syncing
    await cleanupOrphanedRecords(syncUserId);

    // 2. Fetch local records for trips this identity may WRITE: trips it owns
    // locally plus trips where the server granted owner/editor access.
    // Viewer trips never upload (the server would reject them anyway).
    const accessRows = await db.tripAccess.where('userId').equals(syncUserId).toArray();
    const writableTripIds = new Set(
      accessRows.filter((a) => a.role === 'owner' || a.role === 'editor').map((a) => a.tripId)
    );
    const localTrips = await db.trips.toArray();
    for (const t of localTrips) {
      if (t.userId === syncUserId) writableTripIds.add(t.id);
    }
    const allTrips = localTrips.filter((t) => writableTripIds.has(t.id));
    const allActivities = (await db.activities.toArray()).filter((a) => writableTripIds.has(a.tripId));
    const allDocuments = (await db.documents.toArray()).filter((d) => writableTripIds.has(d.tripId));
    const allTombstones = (await db.deletedRecords.toArray()).filter((r) => r.userId === syncUserId);

    const localTombstoneMap = new Map<string, DeletedRecord>(
      allTombstones.map(t => [t.id, t])
    );

    // Filter dirty records (records modified since lastSyncTime, or all if first sync)
    const dirtyTrips = currentLastSync
      ? allTrips.filter(t => !t.updatedAt || new Date(t.updatedAt).getTime() > new Date(currentLastSync).getTime())
      : allTrips;

    const dirtyActivities = currentLastSync
      ? allActivities.filter(a => !a.updatedAt || new Date(a.updatedAt).getTime() > new Date(currentLastSync).getTime())
      : allActivities;

    const dirtyDocs = currentLastSync
      ? allDocuments.filter(d => !d.updatedAt || new Date(d.updatedAt).getTime() > new Date(currentLastSync).getTime())
      : allDocuments;

    // Convert document Blobs to Base64 for JSON transmission
    const serializedDocs: Array<Omit<Document, 'data'> & { data: string }> = [];
    for (const doc of dirtyDocs) {
      const base64 = doc.data ? await blobToBase64(doc.data) : '';
      serializedDocs.push({
        id: doc.id,
        tripId: doc.tripId,
        name: doc.name,
        type: doc.type,
        data: base64,
        category: doc.category,
        updatedAt: doc.updatedAt,
      });
    }

    const pushPayload: SyncPushPayload = {
      trips: dirtyTrips,
      activities: dirtyActivities,
      documents: serializedDocs,
      deleted: allTombstones,
    };

    // 3. Unified sync request. Identity rides on the session cookie only;
    // no user id is ever sent as a header or body field.
    const response = await fetch(`${serverUrl}/api/sync`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      credentials: 'include',
      body: JSON.stringify({
        lastSyncTime: currentLastSync,
        push: pushPayload,
      }),
      signal: options?.signal,
    });

    // 4. Expired session: flip the signed-out flag once; the UI surfaces it
    // and no further sync attempts are made until the user signs in again.
    if (response.status === 401) {
      markSignedOut();
      lastSyncError = 'Signed out';
      notifySyncState(currentLastSync);
      return {
        success: false,
        pushedCount: 0,
        pulledCount: 0,
        conflictsResolved: 0,
        skipped: 'signed-out',
        error: 'Session expired - sign in again to sync',
      };
    }

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Sync Server Error (${response.status}): ${errText}`);
    }

    const data: SyncResponse = await response.json();

    // 5. Merge pulled changes & resolve conflicts (LWW)
    const { pulledCount, conflictsResolved } = await mergePulledChanges(
      data.pull,
      localTombstoneMap
    );

    // 5b. Apply server memberships: refresh tripAccess and purge local copies
    // of trips whose access was revoked. Older servers omit memberships; the
    // local mirror is then left untouched.
    let purgedTrips = 0;
    if (Array.isArray(data.memberships)) {
      const result = await applyMemberships(data.memberships, syncUserId);
      purgedTrips = result.purged;
    }

    // 6. Clear tombstones that were successfully pushed
    const pushedTombstoneIds = allTombstones.map(t => t.id);
    if (pushedTombstoneIds.length > 0) {
      await db.deletedRecords.bulkDelete(pushedTombstoneIds);
    }

    // 7. Update last sync time (server sends epoch ms; store as ISO)
    const serverTimestamp = data.serverTimestamp
      ? new Date(data.serverTimestamp).toISOString()
      : undefined;
    if (serverTimestamp) {
      await setLastSyncTime(serverTimestamp);
    }

    const totalPushed =
      (data.pushed?.applied?.trips || 0) +
      (data.pushed?.applied?.activities || 0) +
      (data.pushed?.applied?.documents || 0) +
      (data.pushed?.applied?.deleted || 0);

    const result: SyncResult = {
      success: true,
      serverTimestamp,
      pushedCount: totalPushed,
      pulledCount,
      conflictsResolved,
      purgedTrips,
    };

    notifySyncState(serverTimestamp || currentLastSync);
    return result;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown sync error';
    lastSyncError = message;
    notifySyncState(currentLastSync);
    return {
      success: false,
      pushedCount: 0,
      pulledCount: 0,
      conflictsResolved: 0,
      error: message,
    };
  } finally {
    isSyncing = false;
  }
}

/**
 * Initialize background sync handlers (auto-sync when device comes online).
 * No-ops in local-only mode and while signed out.
 */
export function initBackgroundSync(options?: { onSyncComplete?: (result: SyncResult) => void }): () => void {
  const handleOnline = async () => {
    try {
      const result = await runSync();
      options?.onSyncComplete?.(result);
    } catch (e) {
      console.warn('Background auto-sync failed:', e);
    }
  };

  window.addEventListener('online', handleOnline);

  return () => {
    window.removeEventListener('online', handleOnline);
  };
}