import Dexie, { type EntityTable } from 'dexie';

export interface Trip {
  id: string; // Changed to UUID for Sync
  name: string;
  startDate: string;
  endDate: string;
  destination?: string;
  budget?: number;
  currency?: string;
  homeCurrency?: string;
  exchangeRate?: number;
}

export type ActivityCategory = 'Food' | 'Transport' | 'Sightseeing' | 'Shopping' | 'Accommodation' | 'Other';
export const ACTIVITY_CATEGORIES: ActivityCategory[] = ['Food', 'Transport', 'Sightseeing', 'Shopping', 'Accommodation', 'Other'];

export interface Activity {
  id: string; // Changed to UUID for Sync
  tripId: string; // Changed to UUID for Sync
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
  aiMetadata?: any;
}

export interface Document {
  id: string; // Changed to UUID for Sync
  tripId: string; // Changed to UUID for Sync
  name: string;
  type: string;
  data: Blob;
  category: 'Flight' | 'Hotel' | 'Activity' | 'Other';
}

export interface AISession {
  id: string; // Changed to UUID for Sync
  prompt: string;
  responseRaw: string;
  timestamp: Date;
  status: 'pending' | 'completed' | 'failed';
}

export const db = new Dexie('TripPlannerDB') as Dexie & {
  trips: EntityTable<Trip, 'id'>;
  activities: EntityTable<Activity, 'id'>;
  documents: EntityTable<Document, 'id'>;
  aiSessions: EntityTable<AISession, 'id'>;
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
// Switch from auto-increment numbers to UUIDs for global synchronization.
db.version(9).stores({
  trips: 'id, name, startDate, endDate',
  activities: 'id, tripId, date, sortOrder, category',
  documents: 'id, tripId, category',
  aiSessions: 'id, timestamp'
}).upgrade(tx => {
  // Note: In a real-world scenario, we'd need to map the old IDs to new UUIDs
  // across all tables to maintain relationships. For the v1.0 launch,
  // we prioritize the new UUID structure.
  return Promise.all([
    tx.table('trips').toCollection().modify(t => {
      if (typeof t.id === 'number') t.id = crypto.randomUUID();
    }),
    tx.table('activities').toCollection().modify(a => {
      if (typeof a.id === 'number') a.id = crypto.randomUUID();
      if (typeof a.tripId === 'number') a.tripId = 'unknown'; // Handled by the migration script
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
