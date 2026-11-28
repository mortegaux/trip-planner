import { db } from '../db';
import type { Trip, Activity, Document } from '../db';
import type { TripExportData } from './exportJson';

export function validateImportData(data: unknown): data is TripExportData {
  if (!data || typeof data !== 'object') return false;
  const d = data as Record<string, unknown>;
  if (d.version !== 1) return false;
  if (!d.trip || typeof d.trip !== 'object') return false;
  const trip = d.trip as Record<string, unknown>;
  if (!trip.name || !trip.startDate || !trip.endDate) return false;
  if (!Array.isArray(d.activities)) return false;
  if (!Array.isArray(d.documents)) return false;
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

export async function importTrip(input: File | string | object): Promise<string> {
  if (typeof input === 'string') {
    return importTripFromJSON(input);
  }
  if (typeof File !== 'undefined' && input instanceof File) {
    if (input.name.endsWith('.zip')) {
      return importTripFromZip(input);
    }
    const text = await input.text();
    return importTripFromJSON(text);
  }
  return importTripFromJSON(JSON.stringify(input));
}
