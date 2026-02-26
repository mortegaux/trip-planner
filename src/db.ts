import Dexie, { type EntityTable } from 'dexie';

export interface Trip {
  id?: number;
  name: string;
  startDate: string;
  endDate: string;
  destination?: string;
}

export const db = new Dexie('TripPlannerDB') as Dexie & {
  trips: EntityTable<Trip, 'id'>;
};

// Schema definition: 'id' is our primary key (auto-incremented)
db.version(1).stores({
  trips: '++id, name, startDate, endDate'
});
