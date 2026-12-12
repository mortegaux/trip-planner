import Dexie, { type EntityTable } from 'dexie';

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
  entityType: 'trip' | 'activity' | 'document';
  deletedAt: string;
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
  syncMeta: EntityTable<SyncMeta, 'key'>;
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
      if (typeof t.id === 'number') t.id = crypto.randomUUID();
    }),
    tx.table('activities').toCollection().modify(a => {
      if (typeof a.id === 'number') a.id = crypto.randomUUID();
      if (typeof a.tripId === 'number') a.tripId = 'unknown';
    }),
    tx.table('documents').toCollection().modify(d => {
      if (typeof d.id === 'number') d.id = crypto.randomUUID();
      if (typeof d.tripId === 'number') d.tripId = 'unknown';
    }),
    tx.table('aiSessions').toCollection().modify(s => {
      if (typeof s.id === 'number') s.id = crypto.randomUUID();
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

// Automatic ID, userId, and updatedAt timestamp hooks
db.trips.hook('creating', function (primKey, obj: Trip) {
  if (!obj.id) obj.id = (typeof primKey === 'string' && primKey) ? primKey : crypto.randomUUID();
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
  if (!obj.id) obj.id = (typeof primKey === 'string' && primKey) ? primKey : crypto.randomUUID();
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
  if (!obj.id) obj.id = (typeof primKey === 'string' && primKey) ? primKey : crypto.randomUUID();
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

db.aiSessions.hook('creating', function (primKey, obj: AISession) {
  if (!obj.id) obj.id = (typeof primKey === 'string' && primKey) ? primKey : crypto.randomUUID();
  if (!obj.userId) obj.userId = getCurrentUserId();
  return obj.id;
});

db.deletedRecords.hook('creating', function (primKey, obj: DeletedRecord) {
  if (!obj.id) obj.id = (typeof primKey === 'string' && primKey) ? primKey : crypto.randomUUID();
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
 * Scoped query helpers for multi-tenancy.
 */
export async function getScopedTrips(userId: string = getCurrentUserId()): Promise<Trip[]> {
  const trips = await db.trips.where('userId').equals(userId).toArray();
  if (trips.length === 0) {
    const all = await db.trips.toArray();
    return all.filter(t => !t.userId || t.userId === userId);
  }
  return trips;
}

export async function getScopedActivities(tripId: string, userId: string = getCurrentUserId()): Promise<Activity[]> {
  const acts = await db.activities.where({ tripId }).toArray();
  return acts.filter(a => !a.userId || a.userId === userId);
}

export async function getScopedDocuments(tripId: string, userId: string = getCurrentUserId()): Promise<Document[]> {
  const docs = await db.documents.where({ tripId }).toArray();
  return docs.filter(d => !d.userId || d.userId === userId);
}

/**
 * Delete a trip and record tombstones for sync propagation.
 */
export async function deleteTripWithTombstone(tripId: string, userId: string = getCurrentUserId()): Promise<void> {
  const now = new Date().toISOString();
  const actIds = await db.activities.where({ tripId }).primaryKeys();
  const docIds = await db.documents.where({ tripId }).primaryKeys();

  await db.transaction('rw', [db.trips, db.activities, db.documents, db.deletedRecords], async () => {
    await db.deletedRecords.put({ id: tripId, userId, entityType: 'trip', deletedAt: now });
    for (const id of actIds) {
      await db.deletedRecords.put({ id, userId, entityType: 'activity', deletedAt: now });
    }
    for (const id of docIds) {
      await db.deletedRecords.put({ id, userId, entityType: 'document', deletedAt: now });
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
  await db.transaction('rw', [db.activities, db.deletedRecords], async () => {
    await db.deletedRecords.put({ id: activityId, userId, entityType: 'activity', deletedAt: now });
    await db.activities.delete(activityId);
  });
}

/**
 * Delete a document and record a tombstone for sync propagation.
 */
export async function deleteDocumentWithTombstone(docId: string, userId: string = getCurrentUserId()): Promise<void> {
  const now = new Date().toISOString();
  await db.transaction('rw', [db.documents, db.deletedRecords], async () => {
    await db.deletedRecords.put({ id: docId, userId, entityType: 'document', deletedAt: now });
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
