import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { db, ACTIVITY_CATEGORIES } from '../db';
import type { Activity, ActivityCategory } from '../db';
import { decodeSharePayload } from '../utils/shareLink';
import { formatCurrency } from '../utils/currency';
import { generateId } from '../utils/id';
import './ShareImport.css';

interface ShareData {
  v: number;
  t: {
    name: string;
    startDate: string;
    endDate: string;
    destination?: string;
    budget?: number;
    currency?: string;
  };
  a: Array<{
    title: string;
    date: string;
    time?: string;
    cost?: number;
    lat?: number;
    lng?: number;
    location?: string;
    duration?: number;
    category?: string;
  }>;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

/**
 * Strictly validate an untrusted share payload. Share links are attacker-
 * controllable input: reject anything that is not exactly the expected shape.
 */
function validateShareData(value: unknown): value is ShareData {
  if (!isPlainObject(value)) return false;
  if (value.v !== 1) return false;

  const t = value.t;
  if (!isPlainObject(t)) return false;
  if (!isNonEmptyString(t.name)) return false;
  if (!isNonEmptyString(t.startDate)) return false;
  if (!isNonEmptyString(t.endDate)) return false;

  if (!Array.isArray(value.a)) return false;
  for (const activity of value.a) {
    if (!isPlainObject(activity)) return false;
    if (!isNonEmptyString(activity.title)) return false;
    if (typeof activity.date !== 'string') return false;
  }

  return true;
}

const ShareImport: React.FC = () => {
  const { data } = useParams<{ data: string }>();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [importing, setImporting] = useState(false);

  let shareData: ShareData | null = null;
  try {
    if (data) {
      const decoded = decodeSharePayload<unknown>(data);
      if (validateShareData(decoded)) {
        shareData = decoded;
      }
    }
  } catch {
    // Invalid data — handled below
  }

  const isValid = shareData !== null;

  const handleImport = async () => {
    if (!shareData || !isValid) return;
    setImporting(true);
    try {
      // Atomic import: the trip and its activities land together or not at all.
      const tripId = generateId();
      await db.transaction('rw', [db.trips, db.activities], async () => {
        await db.trips.add({
          id: tripId,
          name: shareData!.t.name,
          startDate: shareData!.t.startDate,
          endDate: shareData!.t.endDate,
          destination: typeof shareData!.t.destination === 'string' ? shareData!.t.destination : undefined,
          budget:
            typeof shareData!.t.budget === 'number' && Number.isFinite(shareData!.t.budget)
              ? shareData!.t.budget
              : undefined,
          currency: typeof shareData!.t.currency === 'string' ? shareData!.t.currency : undefined,
        });

        if (shareData!.a.length > 0) {
          // Sequential per-day sortOrder: 0, 1, ... within each date.
          const sortOrderCounters = new Map<string, number>();
          const activities = shareData!.a.map(a => {
            const raw = a as Record<string, unknown>;
            const activity: Activity = {
              id: generateId(),
              tripId,
              title: a.title,
              date: a.date,
              status: 'confirmed',
              source: 'user',
              sortOrder: sortOrderCounters.get(a.date) ?? 0,
            };
            sortOrderCounters.set(a.date, (sortOrderCounters.get(a.date) ?? 0) + 1);

            // Whitelist fields — NEVER spread untrusted data.
            if (typeof raw.time === 'string') activity.time = raw.time;
            if (typeof raw.location === 'string') activity.location = raw.location;
            if (typeof raw.cost === 'number' && Number.isFinite(raw.cost)) {
              activity.cost = Math.max(0, raw.cost);
            }
            if (typeof raw.lat === 'number' && Number.isFinite(raw.lat)) activity.lat = raw.lat;
            if (typeof raw.lng === 'number' && Number.isFinite(raw.lng)) activity.lng = raw.lng;
            if (typeof raw.duration === 'number' && Number.isFinite(raw.duration)) {
              activity.duration = raw.duration;
            }
            if (
              typeof raw.category === 'string' &&
              (ACTIVITY_CATEGORIES as readonly string[]).includes(raw.category)
            ) {
              activity.category = raw.category as ActivityCategory;
            } else {
              activity.category = 'Other';
            }

            return activity;
          });
          await db.activities.bulkAdd(activities);
        }
      });

      navigate(`/trip/${tripId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to import trip');
      setImporting(false);
    }
  };

  if (!isValid || !shareData) {
    return (
      <div className="share-import-container">
        <h1>Invalid Share Link</h1>
        <p>This link doesn't contain valid trip data.</p>
        <button type="button" onClick={() => navigate('/')}>Go to Dashboard</button>
      </div>
    );
  }

  return (
    <div className="share-import-container">
      <h1>Shared Trip</h1>
      <div className="share-preview">
        <h2>{shareData.t.name}</h2>
        <p>{shareData.t.startDate} — {shareData.t.endDate}</p>
        {shareData.t.destination && <p>Destination: {shareData.t.destination}</p>}
        {typeof shareData.t.budget === 'number' && (
          <p>Budget: {formatCurrency(shareData.t.budget, shareData.t.currency || 'USD')}</p>
        )}
        <p>{shareData.a.length} activities</p>
      </div>
      {error && <p className="form-error">{error}</p>}
      <button type="button" className="btn-submit" onClick={handleImport} disabled={importing}>
        {importing ? 'Importing...' : 'Import this trip'}
      </button>
      <button type="button" className="back-btn" onClick={() => navigate('/')}>Cancel</button>
    </div>
  );
};

export default ShareImport;