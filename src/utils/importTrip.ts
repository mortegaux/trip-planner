import { db, ACTIVITY_CATEGORIES } from '../db';
import type { Trip, Activity, Document, ActivityCategory } from '../db';
import type { TripExportData } from './exportJson';
import { generateId } from './id';

/** Maximum accepted import file size: 50 MB. */
export const MAX_IMPORT_FILE_SIZE = 50 * 1024 * 1024;

const DOC_CATEGORIES: ReadonlyArray<Document['category']> = ['Flight', 'Hotel', 'Activity', 'Other'];

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

export function validateImportData(data: unknown): data is TripExportData {
  if (!isPlainObject(data)) return false;
  const d = data;
  if (d.version !== 1) return false;

  if (!isPlainObject(d.trip)) return false;
  const trip = d.trip;
  if (!isNonEmptyString(trip.name)) return false;
  if (!isNonEmptyString(trip.startDate)) return false;
  if (!isNonEmptyString(trip.endDate)) return false;

  if (!Array.isArray(d.activities)) return false;
  for (const activity of d.activities) {
    if (!isPlainObject(activity)) return false;
    if (typeof activity.title !== 'string') return false;
    if (typeof activity.date !== 'string') return false;
  }

  if (!Array.isArray(d.documents)) return false;
  for (const doc of d.documents) {
    if (!isPlainObject(doc)) return false;
    if (typeof doc.name !== 'string') return false;
  }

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

/**
 * Whitelist trip fields from untrusted import data.
 * NEVER spreads untrusted `id`/`userId` — a fresh id is always generated.
 */
export function sanitizeTrip(raw: Record<string, unknown>): Omit<Trip, 'id'> {
  const trip: Omit<Trip, 'id'> = {
    name: raw.name as string,
    startDate: raw.startDate as string,
    endDate: raw.endDate as string,
  };
  if (typeof raw.destination === 'string') trip.destination = raw.destination;
  if (typeof raw.budget === 'number' && Number.isFinite(raw.budget)) trip.budget = raw.budget;
  if (typeof raw.currency === 'string') trip.currency = raw.currency;
  if (typeof raw.homeCurrency === 'string') trip.homeCurrency = raw.homeCurrency;
  if (typeof raw.exchangeRate === 'number' && Number.isFinite(raw.exchangeRate)) {
    trip.exchangeRate = raw.exchangeRate;
  }
  return trip;
}

/**
 * Whitelist activity fields from untrusted import data.
 * Generates a fresh `id`, binds it to the new `tripId`, and clamps/validates
 * every numeric and enum field.
 */
export function sanitizeActivity(
  raw: Record<string, unknown>,
  tripId: string,
): Activity {
  const activity: Activity = {
    id: generateId(),
    tripId,
    title: raw.title as string,
    date: raw.date as string,
    status: 'confirmed',
    source: 'user',
  };

  if (typeof raw.time === 'string') activity.time = raw.time;
  if (typeof raw.location === 'string') activity.location = raw.location;
  if (typeof raw.notes === 'string') activity.notes = raw.notes;
  if (typeof raw.currency === 'string') activity.currency = raw.currency;

  if (typeof raw.cost === 'number' && Number.isFinite(raw.cost)) {
    activity.cost = Math.max(0, raw.cost);
  }
  if (typeof raw.lat === 'number' && Number.isFinite(raw.lat)) activity.lat = raw.lat;
  if (typeof raw.lng === 'number' && Number.isFinite(raw.lng)) activity.lng = raw.lng;
  if (typeof raw.sortOrder === 'number' && Number.isFinite(raw.sortOrder)) {
    activity.sortOrder = raw.sortOrder;
  }
  if (typeof raw.duration === 'number' && Number.isFinite(raw.duration)) {
    activity.duration = raw.duration;
  }

  if (
    typeof raw.category === 'string' &&
    (ACTIVITY_CATEGORIES as readonly string[]).includes(raw.category)
  ) {
    activity.category = raw.category as ActivityCategory;
  }

  if (raw.status === 'suggested' || raw.status === 'confirmed' || raw.status === 'rejected') {
    activity.status = raw.status;
  }
  if (raw.source === 'ai' || raw.source === 'user') {
    activity.source = raw.source;
  }

  if (typeof raw.completedAt === 'number' || raw.completedAt === null) {
    activity.completedAt = raw.completedAt as number | null;
  }
  if (isPlainObject(raw.aiMetadata)) {
    activity.aiMetadata = raw.aiMetadata;
  }

  return activity;
}

function sanitizeDocCategory(raw: unknown): Document['category'] {
  if (typeof raw === 'string' && (DOC_CATEGORIES as readonly string[]).includes(raw)) {
    return raw as Document['category'];
  }
  return 'Other';
}

export async function importTripFromJSON(jsonString: string): Promise<string> {
  const data = parseTripJSON(jsonString);
  if (!data) throw new Error('Invalid trip data');

  let tripId = '';
  await db.transaction('rw', [db.trips, db.activities], async () => {
    tripId = (await db.trips.add({
      ...sanitizeTrip(data.trip as Record<string, unknown>),
      id: generateId(),
    } as Trip)) as string;

    if (data.activities.length > 0) {
      const activitiesToImport = data.activities.map(a =>
        sanitizeActivity(a as Record<string, unknown>, tripId),
      );
      await db.activities.bulkAdd(activitiesToImport);
    }
  });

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

  // Pre-read ALL document blobs BEFORE opening the atomic transaction so a
  // failed read never leaves a partially-imported trip behind.
  const docBlobs: { meta: TripExportData['documents'][number]; blob: Blob }[] = [];
  for (const docMeta of data.documents) {
    const zipPath =
      typeof docMeta.zipPath === 'string' && docMeta.zipPath.length > 0
        ? docMeta.zipPath
        : `documents/${docMeta.name}`;
    const docFile = zip.file(zipPath);
    if (docFile) {
      const blob = await docFile.async('blob');
      docBlobs.push({ meta: docMeta, blob });
    }
  }

  let tripId = '';
  await db.transaction('rw', [db.trips, db.activities, db.documents], async () => {
    tripId = (await db.trips.add({
      ...sanitizeTrip(data.trip as Record<string, unknown>),
      id: generateId(),
    } as Trip)) as string;

    if (data.activities.length > 0) {
      const activitiesToImport = data.activities.map(a =>
        sanitizeActivity(a as Record<string, unknown>, tripId),
      );
      await db.activities.bulkAdd(activitiesToImport);
    }

    for (const { meta, blob } of docBlobs) {
      await db.documents.add({
        id: generateId(),
        tripId,
        name: meta.name,
        type: typeof meta.type === 'string' ? meta.type : 'application/octet-stream',
        data: blob,
        category: sanitizeDocCategory(meta.category),
      } as Document);
    }
  });

  return tripId;
}

export async function importTrip(input: File | string | object): Promise<string> {
  if (typeof input === 'string') {
    return importTripFromJSON(input);
  }
  if (typeof File !== 'undefined' && input instanceof File) {
    if (input.size > MAX_IMPORT_FILE_SIZE) {
      throw new Error(
        `Import file too large (max ${MAX_IMPORT_FILE_SIZE / (1024 * 1024)} MB)`,
      );
    }
    if (input.name.toLowerCase().endsWith('.zip')) {
      return importTripFromZip(input);
    }
    const text = await input.text();
    return importTripFromJSON(text);
  }
  return importTripFromJSON(JSON.stringify(input));
}