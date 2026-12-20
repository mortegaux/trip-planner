import Dexie, { type EntityTable } from 'dexie';
import { generateId } from './utils/id';

/** Editorial cover gradient tone for trip cards (additive, theme-neutral). */
export type TripCoverTone = 'ocean' | 'terracotta' | 'forest' | 'sunset' | 'slate' | 'plum';

export interface Trip {
  id: string; // Changed to UUID for Sync
  userId?: string; // Scoped multi-tenancy identifier
  name: string;
  startDate: string;
  endDate: string;
  destination?: string;
  budget?: number;
  currency?: string;
  homeCurrency?: string;
  exchangeRate?: number;
  updatedAt?: string;
  /** Editorial cover gradient tone (additive; no schema version change). */
  coverTone?: TripCoverTone;
  /** Free-form trip notes (additive; no schema version change). */
  notes?: string;
}

export type ActivityCategory = 'Food' | 'Transport' | 'Sightseeing' | 'Shopping' | 'Accommodation' | 'Other';
export const ACTIVITY_CATEGORIES: ActivityCategory[] = ['Food', 'Transport', 'Sightseeing', 'Shopping', 'Accommodation', 'Other'];

export interface Activity {
  id: string; // Changed to UUID for Sync
  tripId: string; // Changed to UUID for Sync
  userId?: string; // Scoped multi-tenancy identifier
  title: string;
  time?: string;
  location?: string;
  notes?: string;
  date: string;
  cost?: number;
  currency?: string;
  lat?: number;
  lng?: number;
  sortOrder?: number;
  duration?: number;
  category?: ActivityCategory;
  /** Epoch ms when the activity was checked off (trip-execution T1).
   *  null after an un-check; `== null` covers both. */
  completedAt?: number | null;
  status: 'suggested' | 'confirmed' | 'rejected';
  source: 'ai' | 'user';
  aiMetadata?: Record<string, unknown>;
  updatedAt?: string;
}

export interface Document {
  id: string; // Changed to UUID for Sync
  tripId: string; // Changed to UUID for Sync
  userId?: string; // Scoped multi-tenancy identifier
  name: string;
  type: string;
  data: Blob;
  category: 'Flight' | 'Hotel' | 'Activity' | 'Other';
  updatedAt?: string;
}

/**
 * A packing-list item (ai-intelligence T5). Shape is sync-compatible (id,
 * tripId, userId, updatedAt) so it can ride the generic mirror later without a
 * further migration. Local-only in V1.
 */
export interface PackingItem {
  id: string;
  tripId: string;
  userId?: string;
  name: string;
  category: string;
  checked: boolean;
  quantity?: number;
  reason?: string;
  updatedAt?: string;
}

export interface AISession {
  id: string; // Changed to UUID for Sync
  userId?: string; // Scoped multi-tenancy identifier
  prompt: string;
  responseRaw: string;
  timestamp: Date;
  status: 'pending' | 'completed' | 'failed';
}

export interface DeletedRecord {
  id: string;
  userId?: string; // Scoped multi-tenancy identifier
  /** Trip the record belonged to; required by the trip-scoped sync contract. */
  tripId?: string;
  entityType: 'trip' | 'activity' | 'document';
  deletedAt: string;
}

export type TripRole = 'owner' | 'editor' | 'viewer';

/**
 * Local mirror of server-side trip memberships (shared-trips V1). Written
 * ONLY by the sync engine from the server's memberships array; UI code reads
 * it, never writes it. Keyed per user so an account switch on a shared device
 * never leaks the previous user's access.
 */
export interface TripAccess {
  userId: string;
  tripId: string;
  role: TripRole;
  updatedAt: string;
}

export interface SyncMeta {
  key: string;
  value: string;
}

export const DEFAULT_USER_ID = 'default-user';
const USER_ID_KEY = 'trip_planner_user_id';

export function getCurrentUserId(): string {
  try {
    if (typeof localStorage !== 'undefined') {
      const stored = localStorage.getItem(USER_ID_KEY);
      if (stored) return stored;
    }
  } catch {
    // Fallback if localStorage is unavailable
  }
  return DEFAULT_USER_ID;
}

export function setCurrentUserId(userId: string): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(USER_ID_KEY, userId);
    }
  } catch {
    // Fallback if localStorage is unavailable
  }
}

export const db = new Dexie('TripPlannerDB') as Dexie & {
  trips: EntityTable<Trip, 'id'>;
  activities: EntityTable<Activity, 'id'>;
  documents: EntityTable<Document, 'id'>;
  aiSessions: EntityTable<AISession, 'id'>;
  deletedRecords: EntityTable<DeletedRecord, 'id'>;
  // Compound primary key in the Dexie schema ('[userId+tripId]'); the type
  // parameter only needs to satisfy keyof TripAccess.
  tripAccess: EntityTable<TripAccess, 'tripId'>;
  syncMeta: EntityTable<SyncMeta, 'key'>;
  packingItems: EntityTable<PackingItem, 'id'>;
};

// Schema definition
db.version(5).stores({
  trips: '++id, name, startDate, endDate',
  activities: '++id, tripId, date',
  documents: '++id, tripId, category'
});

db.version(6).stores({
  trips: '++id, name, startDate, endDate',
  activities: '++id, tripId, date',
  documents: '++id, tripId, category'
}).upgrade(tx => {
  return tx.table('activities').toCollection().modify(activity => {
    if (activity.sortOrder === undefined) activity.sortOrder = 0;
    if (activity.duration === undefined) activity.duration = 60;
    if (activity.category === undefined) activity.category = 'Other';
  });
});

db.version(7).stores({
  trips: '++id, name, startDate, endDate',
  activities: '++id, tripId, date, sortOrder, category',
  documents: '++id, tripId, category'
});

db.version(8).stores({
  trips: '++id, name, startDate, endDate',
  activities: '++id, tripId, date, sortOrder, category, status, source',
  documents: '++id, tripId, category',
  aiSessions: '++id, timestamp'
}).upgrade(tx => {
  return tx.table('activities').toCollection().modify(activity => {
    if (activity.status === undefined) activity.status = 'confirmed';
    if (activity.source === undefined) activity.source = 'user';
  });
});

// Version 9: The Great UUID Migration
db.version(9).stores({
  trips: 'id, name, startDate, endDate',
  activities: 'id, tripId, date, sortOrder, category',
  documents: 'id, tripId, category',
  aiSessions: 'id, timestamp'
}).upgrade(tx => {
  return Promise.all([
    tx.table('trips').toCollection().modify(t => {
      if (typeof t.id === 'number') t.id = generateId();
    }),
    tx.table('activities').toCollection().modify(a => {
      if (typeof a.id === 'number') a.id = generateId();
      if (typeof a.tripId === 'number') a.tripId = 'unknown';
    }),
    tx.table('documents').toCollection().modify(d => {
      if (typeof d.id === 'number') d.id = generateId();
      if (typeof d.tripId === 'number') d.tripId = 'unknown';
    }),
    tx.table('aiSessions').toCollection().modify(s => {
      if (typeof s.id === 'number') s.id = generateId();
    })
  ]);
});

// Version 10: Sync Layer - Timestamps, Tombstones, and Metadata
db.version(10).stores({
  trips: 'id, name, startDate, endDate, updatedAt',
  activities: 'id, tripId, date, sortOrder, category, updatedAt',
  documents: 'id, tripId, category, updatedAt',
  aiSessions: 'id, timestamp',
  deletedRecords: 'id, entityType, deletedAt',
  syncMeta: 'key'
}).upgrade(tx => {
  const now = new Date().toISOString();
  return Promise.all([
    tx.table('trips').toCollection().modify(t => {
      if (!t.updatedAt) t.updatedAt = now;
    }),
    tx.table('activities').toCollection().modify(a => {
      if (!a.updatedAt) a.updatedAt = now;
    }),
    tx.table('documents').toCollection().modify(d => {
      if (!d.updatedAt) d.updatedAt = now;
    })
  ]);
});

// Version 11: Multi-Tenancy - userId scoping on all models
db.version(11).stores({
  trips: 'id, userId, name, startDate, endDate, updatedAt',
  activities: 'id, tripId, userId, date, sortOrder, category, updatedAt',
  documents: 'id, tripId, userId, category, updatedAt',
  aiSessions: 'id, userId, timestamp',
  deletedRecords: 'id, userId, entityType, deletedAt',
  syncMeta: 'key'
}).upgrade(tx => {
  const defaultUser = getCurrentUserId();
  return Promise.all([
    tx.table('trips').toCollection().modify(t => {
      if (!t.userId) t.userId = defaultUser;
    }),
    tx.table('activities').toCollection().modify(a => {
      if (!a.userId) a.userId = defaultUser;
    }),
    tx.table('documents').toCollection().modify(d => {
      if (!d.userId) d.userId = defaultUser;
    }),
    tx.table('aiSessions').toCollection().modify(s => {
      if (!s.userId) s.userId = defaultUser;
    }),
    tx.table('deletedRecords').toCollection().modify(r => {
      if (!r.userId) r.userId = defaultUser;
    })
  ]);
});

// Version 12: Shared trips - tripAccess mirror + trip-scoped tombstones
db.version(12).stores({
  trips: 'id, userId, name, startDate, endDate, updatedAt',
  activities: 'id, tripId, userId, date, sortOrder, category, updatedAt',
  documents: 'id, tripId, userId, category, updatedAt',
  aiSessions: 'id, userId, timestamp',
  deletedRecords: 'id, userId, tripId, entityType, deletedAt',
  tripAccess: '[userId+tripId], userId, role, updatedAt',
  syncMeta: 'key'
}).upgrade(async tx => {
  // Backfill tripId onto existing tombstones so the trip-scoped server
  // contract can validate them. Trip tombstones carry their own id; child
  // tombstones resolve through their (still-local) parent record when present.
  const activities = await tx.table('activities').toArray();
  const documents = await tx.table('documents').toArray();
  const tripIdByActivity = new Map(activities.map(a => [a.id, a.tripId]));
  const tripIdByDocument = new Map(documents.map(d => [d.id, d.tripId]));

  return tx.table('deletedRecords').toCollection().modify((tombstone: DeletedRecord) => {
    if (tombstone.tripId) return;
    if (tombstone.entityType === 'trip') {
      tombstone.tripId = tombstone.id;
    } else if (tombstone.entityType === 'activity') {
      const resolved = tripIdByActivity.get(tombstone.id);
      if (resolved) tombstone.tripId = resolved;
    } else if (tombstone.entityType === 'document') {
      const resolved = tripIdByDocument.get(tombstone.id);
      if (resolved) tombstone.tripId = resolved;
    }
  });
});

// Version 13: AI packing lists (ai-intelligence T5). Additive: a new
// packingItems table. Shape is sync-compatible for a future generic-mirror
// pass; local-only in V1. No data migration required (new table starts empty).
db.version(13).stores({
  trips: 'id, userId, name, startDate, endDate, updatedAt',
  activities: 'id, tripId, userId, date, sortOrder, category, updatedAt',
  documents: 'id, tripId, userId, category, updatedAt',
  aiSessions: 'id, userId, timestamp',
  deletedRecords: 'id, userId, tripId, entityType, deletedAt',
  tripAccess: '[userId+tripId], userId, role, updatedAt',
  syncMeta: 'key',
  packingItems: 'id, tripId, userId, checked, updatedAt'
});

// Automatic ID, userId, and updatedAt timestamp hooks
db.trips.hook('creating', function (primKey, obj: Trip) {
  if (!obj.id) obj.id = (typeof primKey === 'string' && primKey) ? primKey : generateId();
  if (!obj.userId) obj.userId = getCurrentUserId();
  if (!obj.updatedAt) obj.updatedAt = new Date().toISOString();
  return obj.id;
});
db.trips.hook('updating', function (this: unknown, modifications: unknown) {
  const mods = modifications as Record<string, unknown>;
  if (!mods.updatedAt) {
    return { ...mods, updatedAt: new Date().toISOString() };
  }
});

db.activities.hook('creating', function (primKey, obj: Activity) {
  if (!obj.id) obj.id = (typeof primKey === 'string' && primKey) ? primKey : generateId();
  if (!obj.userId) obj.userId = getCurrentUserId();
  if (!obj.updatedAt) obj.updatedAt = new Date().toISOString();
  return obj.id;
});
db.activities.hook('updating', function (this: unknown, modifications: unknown) {
  const mods = modifications as Record<string, unknown>;
  if (!mods.updatedAt) {
    return { ...mods, updatedAt: new Date().toISOString() };
  }
});

db.documents.hook('creating', function (primKey, obj: Document) {
  if (!obj.id) obj.id = (typeof primKey === 'string' && primKey) ? primKey : generateId();
  if (!obj.userId) obj.userId = getCurrentUserId();
  if (!obj.updatedAt) obj.updatedAt = new Date().toISOString();
  return obj.id;
});
db.documents.hook('updating', function (this: unknown, modifications: unknown) {
  const mods = modifications as Record<string, unknown>;
  if (!mods.updatedAt) {
    return { ...mods, updatedAt: new Date().toISOString() };
  }
});

db.packingItems.hook('creating', function (primKey, obj: PackingItem) {
  if (!obj.id) obj.id = (typeof primKey === 'string' && primKey) ? primKey : generateId();
  if (!obj.userId) obj.userId = getCurrentUserId();
  if (!obj.updatedAt) obj.updatedAt = new Date().toISOString();
  return obj.id;
});
db.packingItems.hook('updating', function (this: unknown, modifications: unknown) {
  const mods = modifications as Record<string, unknown>;
  if (!mods.updatedAt) {
    return { ...mods, updatedAt: new Date().toISOString() };
  }
});

db.aiSessions.hook('creating', function (primKey, obj: AISession) {
  if (!obj.id) obj.id = (typeof primKey === 'string' && primKey) ? primKey : generateId();
  if (!obj.userId) obj.userId = getCurrentUserId();
  return obj.id;
});

db.deletedRecords.hook('creating', function (primKey, obj: DeletedRecord) {
  if (!obj.id) obj.id = (typeof primKey === 'string' && primKey) ? primKey : generateId();
  if (!obj.userId) obj.userId = getCurrentUserId();
  return obj.id;
});

/**
 * Re-attribute local records to a signed-in account.
 *
 * Only records with no userId or the DEFAULT_USER_ID are touched; records
 * owned by any other user are never modified. Idempotent: once everything
 * belongs to `userId`, a second run migrates nothing. The Dexie v11 backfill
 * makes undefined-userId records rare in practice, but the guard is kept so
 * legacy stores migrate completely.
 */
export async function migrateLocalIdentity(userId: string): Promise<{ migrated: number }> {
  const needsMigration = (record: { userId?: string }): boolean =>
    !record.userId || record.userId === DEFAULT_USER_ID;

  let migrated = 0;

  await db.transaction(
    'rw',
    [db.trips, db.activities, db.documents, db.aiSessions, db.deletedRecords],
    async () => {
      for (const trip of await db.trips.toArray()) {
        if (needsMigration(trip)) {
          await db.trips.update(trip.id, { userId });
          migrated++;
        }
      }
      for (const activity of await db.activities.toArray()) {
        if (needsMigration(activity)) {
          await db.activities.update(activity.id, { userId });
          migrated++;
        }
      }
      for (const doc of await db.documents.toArray()) {
        if (needsMigration(doc)) {
          await db.documents.update(doc.id, { userId });
          migrated++;
        }
      }
      for (const session of await db.aiSessions.toArray()) {
        if (needsMigration(session)) {
          await db.aiSessions.update(session.id, { userId });
          migrated++;
        }
      }
      for (const tombstone of await db.deletedRecords.toArray()) {
        if (needsMigration(tombstone)) {
          await db.deletedRecords.update(tombstone.id, { userId });
          migrated++;
        }
      }
    },
  );

  return { migrated };
}

/**
 * Scoped query helpers for multi-tenancy + shared trips.
 *
 * A trip is visible when the user owns it locally OR holds a server-granted
 * membership row (tripAccess). Within an accessible trip, ALL records are
 * visible regardless of which member created them - that is the point of
 * sharing. Records of trips the user cannot access are never returned.
 */

/** True when userId may see tripId (local ownership or membership row). */
export async function hasTripAccess(tripId: string, userId: string = getCurrentUserId()): Promise<boolean> {
  const trip = await db.trips.get(tripId);
  if (trip && (!trip.userId || trip.userId === userId)) return true;
  const access = await db.tripAccess
    .where('[userId+tripId]')
    .equals([userId, tripId])
    .first();
  return access !== undefined;
}

export async function getScopedTrips(userId: string = getCurrentUserId()): Promise<Trip[]> {
  const [owned, accessRows, all] = await Promise.all([
    db.trips.where('userId').equals(userId).toArray(),
    db.tripAccess.where('userId').equals(userId).toArray(),
    db.trips.toArray(),
  ]);
  const ownedIds = new Set(owned.map((t) => t.id));
  const accessIds = new Set(accessRows.map((a) => a.tripId));
  // Legacy trips without a userId remain visible (pre-identity local data).
  return all.filter((t) => ownedIds.has(t.id) || accessIds.has(t.id) || !t.userId);
}

export async function getScopedActivities(tripId: string, userId: string = getCurrentUserId()): Promise<Activity[]> {
  if (!(await hasTripAccess(tripId, userId))) return [];
  return db.activities.where({ tripId }).toArray();
}

export async function getScopedDocuments(tripId: string, userId: string = getCurrentUserId()): Promise<Document[]> {
  if (!(await hasTripAccess(tripId, userId))) return [];
  return db.documents.where({ tripId }).toArray();
}

/**
 * Delete a trip's local data WITHOUT tombstones: used when the server revokes
 * access (the trip is gone from memberships). The local copy must not survive
 * and must never be re-pushed.
 */
export async function purgeTripLocally(tripId: string, userId: string = getCurrentUserId()): Promise<void> {
  await db.transaction('rw', [db.trips, db.activities, db.documents, db.tripAccess], async () => {
    await db.activities.where({ tripId }).delete();
    await db.documents.where({ tripId }).delete();
    await db.trips.delete(tripId);
    await db.tripAccess.where('[userId+tripId]').equals([userId, tripId]).delete();
  });
}

/**
 * Delete a trip and record tombstones for sync propagation.
 */
export async function deleteTripWithTombstone(tripId: string, userId: string = getCurrentUserId()): Promise<void> {
  const now = new Date().toISOString();
  const actIds = await db.activities.where({ tripId }).primaryKeys();
  const docIds = await db.documents.where({ tripId }).primaryKeys();

  await db.transaction('rw', [db.trips, db.activities, db.documents, db.deletedRecords], async () => {
    await db.deletedRecords.put({ id: tripId, userId, tripId, entityType: 'trip', deletedAt: now });
    for (const id of actIds) {
      await db.deletedRecords.put({ id, userId, tripId, entityType: 'activity', deletedAt: now });
    }
    for (const id of docIds) {
      await db.deletedRecords.put({ id, userId, tripId, entityType: 'document', deletedAt: now });
    }
    await db.activities.where({ tripId }).delete();
    await db.documents.where({ tripId }).delete();
    await db.trips.delete(tripId);
  });
}

/**
 * Delete an activity and record a tombstone for sync propagation.
 */
export async function deleteActivityWithTombstone(activityId: string, userId: string = getCurrentUserId()): Promise<void> {
  const now = new Date().toISOString();
  const activity = await db.activities.get(activityId);
  await db.transaction('rw', [db.activities, db.deletedRecords], async () => {
    await db.deletedRecords.put({
      id: activityId,
      userId,
      tripId: activity?.tripId,
      entityType: 'activity',
      deletedAt: now,
    });
    await db.activities.delete(activityId);
  });
}

/**
 * Delete a document and record a tombstone for sync propagation.
 */
export async function deleteDocumentWithTombstone(docId: string, userId: string = getCurrentUserId()): Promise<void> {
  const now = new Date().toISOString();
  const doc = await db.documents.get(docId);
  await db.transaction('rw', [db.documents, db.deletedRecords], async () => {
    await db.deletedRecords.put({
      id: docId,
      userId,
      tripId: doc?.tripId,
      entityType: 'document',
      deletedAt: now,
    });
    await db.documents.delete(docId);
  });
}

/**
 * Client-side cleanup routine to purge orphaned records (activities or documents
 * whose parent trip was deleted).
 */
export async function cleanupOrphanedRecords(userId: string = getCurrentUserId()): Promise<{ orphanedActivities: number; orphanedDocuments: number }> {
  const trips = await getScopedTrips(userId);
  const validTripIds = new Set(trips.map(t => t.id));

  const allActivities = await db.activities.toArray();
  const userActivities = allActivities.filter(a => !a.userId || a.userId === userId);
  const orphanedActivities = userActivities.filter(a => !validTripIds.has(a.tripId));

  const allDocuments = await db.documents.toArray();
  const userDocuments = allDocuments.filter(d => !d.userId || d.userId === userId);
  const orphanedDocuments = userDocuments.filter(d => !validTripIds.has(d.tripId));

  if (orphanedActivities.length > 0 || orphanedDocuments.length > 0) {
    const now = new Date().toISOString();
    await db.transaction('rw', [db.activities, db.documents, db.deletedRecords], async () => {
      for (const act of orphanedActivities) {
        await db.deletedRecords.put({ id: act.id, userId: act.userId || userId, entityType: 'activity', deletedAt: now });
        await db.activities.delete(act.id);
      }
      for (const doc of orphanedDocuments) {
        await db.deletedRecords.put({ id: doc.id, userId: doc.userId || userId, entityType: 'document', deletedAt: now });
        await db.documents.delete(doc.id);
      }
    });
  }

  return {
    orphanedActivities: orphanedActivities.length,
    orphanedDocuments: orphanedDocuments.length,
  };
}
