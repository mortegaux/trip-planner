import Dexie, { type EntityTable } from 'dexie';

export interface Trip {
  id?: number;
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
  id?: number;
  tripId: number;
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
  // Vision 2.0 fields
  status: 'suggested' | 'confirmed' | 'rejected';
  source: 'ai' | 'user';
  aiMetadata?: any;
}

export interface Document {
  id?: number;
  tripId: number;
  name: string;
  type: string;
  data: Blob;
  category: 'Flight' | 'Hotel' | 'Activity' | 'Other';
}

export interface AISession {
  id?: number;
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

// Version 8: Vision 2.0 Foundation
// Adds aiSessions store and upgrades activities for AI orchestration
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
