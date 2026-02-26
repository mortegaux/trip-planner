import type { Trip, Activity, Document } from '../db';

export interface TripExportData {
  version: number;
  exportedAt: string;
  trip: Omit<Trip, 'id'>;
  activities: Omit<Activity, 'id' | 'tripId'>[];
  documents: Omit<Document, 'id' | 'tripId' | 'data'>[];
}

function omitKeys<T extends object, K extends keyof T>(
  obj: T,
  keys: K[],
): Omit<T, K> {
  const result = { ...obj };
  for (const key of keys) {
    delete result[key];
  }
  return result;
}

export function buildExportData(
  trip: Trip,
  activities: Activity[],
  documents: Document[],
): TripExportData {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    trip: omitKeys(trip, ['id']),
    activities: activities.map(a => omitKeys(a, ['id', 'tripId'])),
    documents: documents.map(d => omitKeys(d, ['id', 'tripId', 'data'])),
  };
}

export function serializeTripJSON(
  trip: Trip,
  activities: Activity[],
  documents: Document[],
): string {
  return JSON.stringify(buildExportData(trip, activities, documents), null, 2);
}

export async function exportTripAsZip(
  trip: Trip,
  activities: Activity[],
  documents: Document[],
): Promise<Blob> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const jsonData = serializeTripJSON(trip, activities, documents);
  zip.file('trip.json', jsonData);

  for (const doc of documents) {
    zip.file(`documents/${doc.name}`, doc.data);
  }

  return zip.generateAsync({ type: 'blob' });
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
