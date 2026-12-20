import type { Trip, Activity, Document } from '../db';

export interface TripExportData {
  version: number;
  exportedAt: string;
  trip: Omit<Trip, 'id'>;
  activities: Omit<Activity, 'id' | 'tripId'>[];
  documents: (Omit<Document, 'id' | 'tripId' | 'data'> & { zipPath?: string })[];
}

/**
 * Documents as they appear inside trip.json: the Document metadata minus the
 * binary `data` payload, with an optional `zipPath` pointing at the entry
 * inside the ZIP archive.
 */
export type ExportDocument = TripExportData['documents'][number];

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

/**
 * Sanitize a document name for use as a ZIP entry name:
 * - strips path separators and traversal segments (`/`, `\`, `.`, `..`)
 * - falls back to 'document' when nothing meaningful remains
 */
export function sanitizeDocumentName(name: string): string {
  const cleaned = String(name ?? '')
    .split(/[/\\]/)
    .filter(segment => segment !== '' && segment !== '.' && segment !== '..')
    .join('_');
  return cleaned.length > 0 ? cleaned : 'document';
}

/**
 * Deduplicate a list of entry names so no two collide:
 * `ticket.pdf`, `ticket (2).pdf`, `ticket (3).pdf`, ...
 */
export function dedupeEntryNames(names: string[]): string[] {
  const seen = new Map<string, number>();
  return names.map(raw => {
    const key = raw.toLowerCase();
    const count = seen.get(key) ?? 0;
    seen.set(key, count + 1);
    if (count === 0) return raw;
    const dot = raw.lastIndexOf('.');
    if (dot > 0) {
      return `${raw.slice(0, dot)} (${count + 1})${raw.slice(dot)}`;
    }
    return `${raw} (${count + 1})`;
  });
}

export async function exportTripAsZip(
  trip: Trip,
  activities: Activity[],
  documents: Document[],
): Promise<Blob> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();

  // Sanitize + deduplicate document entry names up front so trip.json and
  // the actual ZIP entries stay in sync.
  const sanitizedNames = dedupeEntryNames(documents.map(d => sanitizeDocumentName(d.name)));
  const exportDocs = documents.map((d, i) => ({
    ...omitKeys(d, ['id', 'tripId', 'data']),
    zipPath: `documents/${sanitizedNames[i]}`,
  }));

  const payload: TripExportData = {
    ...buildExportData(trip, activities, []),
    documents: exportDocs,
  };
  zip.file('trip.json', JSON.stringify(payload, null, 2));

  documents.forEach((doc, i) => {
    zip.file(`documents/${sanitizedNames[i]}`, doc.data);
  });

  return zip.generateAsync({ type: 'blob' });
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  // Defer cleanup so the download has time to start in all browsers.
  setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 1000);
}