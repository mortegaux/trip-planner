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
}

export interface Document {
  id?: number;
  tripId: number;
  name: string;
  type: string;
  data: Blob;
  category: 'Flight' | 'Hotel' | 'Activity' | 'Other';
}

export const db = new Dexie('TripPlannerDB') as Dexie & {
  trips: EntityTable<Trip, 'id'>;
  activities: EntityTable<Activity, 'id'>;
  documents: EntityTable<Document, 'id'>;
};

// Schema definition:
// Version 5 adds lat/lng to activities
db.version(5).stores({
  trips: '++id, name, startDate, endDate',
  activities: '++id, tripId, date',
  documents: '++id, tripId, category'
});

// Version 6 adds sortOrder, duration, category to activities
// and homeCurrency, exchangeRate to trips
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

// Version 7: Add indices for sorting and filtering
db.version(7).stores({
  trips: '++id, name, startDate, endDate',
  activities: '++id, tripId, date, sortOrder, category',
  documents: '++id, tripId, category'
});
