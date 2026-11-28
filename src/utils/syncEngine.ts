import { db, cleanupOrphanedRecords, getCurrentUserId } from '../db';
import type { Trip, Activity, Document, DeletedRecord } from '../db';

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
  deleted: Array<{ id: string; entityType: 'trip' | 'activity' | 'document'; deletedAt: string }>;
}

export interface SyncResponse {
  success: boolean;
  serverTimestamp: string;
  userId?: string;
  pushed: {
    applied: {
      trips: number;
      activities: number;
      documents: number;
      deleted: number;
    };
    conflicts: Array<{
      id: string;
      entityType: 'trip' | 'activity' | 'document';
      reason: string;
      serverUpdatedAt?: string;
    }>;
  };
  pull: SyncPullPayload;
}

export interface SyncResult {
  success: boolean;
  serverTimestamp?: string;
  pushedCount: number;
  pulledCount: number;
  conflictsResolved: number;
  error?: string;
}

export type SyncStateListener = (status: {
  isSyncing: boolean;
  lastSyncTime: string | null;
  error: string | null;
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
 * Retrieve the timestamp of the last successful sync.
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
        if (del.entityType === 'trip') {
          const local = await db.trips.get(del.id);
          if (local) {
            const localTime = new Date(local.updatedAt || 0).getTime();
            const delTime = new Date(del.deletedAt).getTime();
            if (delTime >= localTime) {
              await db.trips.delete(del.id);
              pulledCount++;
            } else {
              conflictsResolved++;
            }
          }
        } else if (del.entityType === 'activity') {
          const local = await db.activities.get(del.id);
          if (local) {
            const localTime = new Date(local.updatedAt || 0).getTime();
            const delTime = new Date(del.deletedAt).getTime();
            if (delTime >= localTime) {
              await db.activities.delete(del.id);
              pulledCount++;
            } else {
              conflictsResolved++;
            }
          }
        } else if (del.entityType === 'document') {
          const local = await db.documents.get(del.id);
          if (local) {
            const localTime = new Date(local.updatedAt || 0).getTime();
            const delTime = new Date(del.deletedAt).getTime();
            if (delTime >= localTime) {
              await db.documents.delete(del.id);
              pulledCount++;
            } else {
              conflictsResolved++;
            }
          }
        }
      }
    }
  });

  return { pulledCount, conflictsResolved };
}

/**
 * Main Sync Function: Mirror local IndexedDB state with remote PostgreSQL database.
 */
export async function runSync(options?: {
  apiBaseUrl?: string;
  userId?: string;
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

  isSyncing = true;
  lastSyncError = null;
  const currentLastSync = await getLastSyncTime();
  notifySyncState(currentLastSync);

  const syncUserId = options?.userId || getCurrentUserId();

  try {
    // 1. Clean up local orphaned child records before syncing
    await cleanupOrphanedRecords(syncUserId);

    // 2. Fetch local dirty records and tombstones scoped to user
    const allTrips = (await db.trips.toArray()).filter(t => !t.userId || t.userId === syncUserId);
    const allActivities = (await db.activities.toArray()).filter(a => !a.userId || a.userId === syncUserId);
    const allDocuments = (await db.documents.toArray()).filter(d => !d.userId || d.userId === syncUserId);
    const allTombstones = (await db.deletedRecords.toArray()).filter(r => !r.userId || r.userId === syncUserId);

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

    const apiBase = options?.apiBaseUrl || '';
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (options?.userId) {
      headers['x-user-id'] = options.userId;
    }

    // 3. Execute Unified Sync Request with Node.js proxy
    const response = await fetch(`${apiBase}/api/sync`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        lastSyncTime: currentLastSync,
        push: pushPayload,
      }),
      signal: options?.signal,
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Sync Server Error (${response.status}): ${errText}`);
    }

    const data: SyncResponse = await response.json();

    // 4. Merge pulled changes & resolve conflicts (LWW)
    const { pulledCount, conflictsResolved } = await mergePulledChanges(
      data.pull,
      localTombstoneMap
    );

    // 5. Clear tombstones that were successfully pushed
    const pushedTombstoneIds = allTombstones.map(t => t.id);
    if (pushedTombstoneIds.length > 0) {
      await db.deletedRecords.bulkDelete(pushedTombstoneIds);
    }

    // 6. Update last sync time
    if (data.serverTimestamp) {
      await setLastSyncTime(data.serverTimestamp);
    }

    const totalPushed =
      (data.pushed?.applied?.trips || 0) +
      (data.pushed?.applied?.activities || 0) +
      (data.pushed?.applied?.documents || 0) +
      (data.pushed?.applied?.deleted || 0);

    const result: SyncResult = {
      success: true,
      serverTimestamp: data.serverTimestamp,
      pushedCount: totalPushed,
      pulledCount,
      conflictsResolved: conflictsResolved + (data.pushed?.conflicts?.length || 0),
    };

    notifySyncState(data.serverTimestamp);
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
