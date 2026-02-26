import Dexie, { type EntityTable } from 'dexie';

export interface Trip {
  id?: number;
  name: string;
  startDate: string;
  endDate: string;
  destination?: string;
  budget?: number; // Total budget for the trip
}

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
}

export interface Document {
  id?: number;
  tripId: number;
  name: string;
  type: string; // mime type
  data: Blob;
  category: 'Flight' | 'Hotel' | 'Activity' | 'Other';
}

export const db = new Dexie('TripPlannerDB') as Dexie & {
  trips: EntityTable<Trip, 'id'>;
  activities: EntityTable<Activity, 'id'>;
  documents: EntityTable<Document, 'id'>;
};

// Schema definition:
// Version 4 adds budget fields to trips and activities
db.version(4).stores({
  trips: '++id, name, startDate, endDate',
  activities: '++id, tripId, date',
  documents: '++id, tripId, category'
});
