import { db } from '../db';
import type { Trip, Activity, Document } from '../db';
import type { TripExportData } from './exportJson';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function validateImportData(data: any): data is TripExportData {
  if (!data || typeof data !== 'object') return false;
  if (data.version !== 1) return false;
  if (!data.trip || typeof data.trip !== 'object') return false;
  if (!data.trip.name || !data.trip.startDate || !data.trip.endDate) return false;
  if (!Array.isArray(data.activities)) return false;
  if (!Array.isArray(data.documents)) return false;
  return true;
}

export function parseTripJSON(jsonString: string): TripExportData | null {
  try {
    const data = JSON.parse(jsonString);
    if (!validateImportData(data)) return null;
    return data;
  } catch {
    return null;
  }
}

export async function importTripFromJSON(jsonString: string): Promise<string> {
  const data = parseTripJSON(jsonString);
  if (!data) throw new Error('Invalid trip data');

  const tripId = await db.trips.add({ 
    ...data.trip as Trip, 
    id: crypto.randomUUID() 
  }) as string;

  if (data.activities.length > 0) {
    const activitiesWithTripId = data.activities.map(a => ({ 
      ...a, 
      id: crypto.randomUUID(),
      tripId, 
      status: a.status || 'confirmed', 
      source: a.source || 'user' 
    }) as Activity);
    await db.activities.bulkAdd(activitiesWithTripId);
  }

  return tripId;
}

export async function importTripFromZip(zipBlob: Blob): Promise<string> {
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(zipBlob);

  const jsonFile = zip.file('trip.json');
  if (!jsonFile) throw new Error('ZIP does not contain trip.json');

  const jsonString = await jsonFile.async('string');
  const data = parseTripJSON(jsonString);
  if (!data) throw new Error('Invalid trip data in ZIP');

  const tripId = await db.trips.add({ 
    ...data.trip as Trip, 
    id: crypto.randomUUID() 
  }) as string;

  if (data.activities.length > 0) {
    const activitiesWithTripId = data.activities.map(a => ({ 
      ...a, 
      id: crypto.randomUUID(),
      tripId, 
      status: a.status || 'confirmed', 
      source: a.source || 'user' 
    }) as Activity);
    await db.activities.bulkAdd(activitiesWithTripId);
  }

  // Import documents from ZIP
  for (const docMeta of data.documents) {
    const docFile = zip.file(`documents/${docMeta.name}`);
    if (docFile) {
      const blob = await docFile.async('blob');
      await db.documents.add({
        id: crypto.randomUUID(),
        tripId,
        name: docMeta.name,
        type: docMeta.type,
        data: blob,
        category: docMeta.category,
      } as Document);
    }
  }

  return tripId;
}

export async function importTrip(file: File): Promise<string> {
  if (file.name.endsWith('.zip')) {
    return importTripFromZip(file);
  }
  const text = await file.text();
  return importTripFromJSON(text);
}
