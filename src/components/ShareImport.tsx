import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { db } from '../db';
import type { Activity } from '../db';
import { decodeSharePayload } from '../utils/shareLink';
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

const ShareImport: React.FC = () => {
  const { data } = useParams<{ data: string }>();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [importing, setImporting] = useState(false);

  let shareData: ShareData | null = null;
  try {
    if (data) {
      shareData = decodeSharePayload<ShareData>(data);
    }
  } catch {
    // Invalid data — handled below
  }

  const isValid = shareData && shareData.v === 1 && shareData.t?.name && shareData.t?.startDate && shareData.t?.endDate;

  const handleImport = async () => {
    if (!shareData || !isValid) return;
    setImporting(true);
    try {
      const tripId = crypto.randomUUID();
      await db.trips.add({
        id: tripId,
        name: shareData.t.name,
        startDate: shareData.t.startDate,
        endDate: shareData.t.endDate,
        destination: shareData.t.destination,
        budget: shareData.t.budget,
        currency: shareData.t.currency,
      });

      if (shareData.a.length > 0) {
        const activities = shareData.a.map(a => ({
          id: crypto.randomUUID(),
          ...a,
          tripId,
          sortOrder: 0,
          status: 'confirmed',
          source: 'user',
        } as Activity));
        await db.activities.bulkAdd(activities);
      }

      navigate(`/trip/${tripId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to import trip');
      setImporting(false);
    }
  };

  if (!isValid) {
    return (
      <div className="share-import-container">
        <h1>Invalid Share Link</h1>
        <p>This link doesn't contain valid trip data.</p>
        <button onClick={() => navigate('/')}>Go to Dashboard</button>
      </div>
    );
  }

  return (
    <div className="share-import-container">
      <h1>Shared Trip</h1>
      <div className="share-preview">
        <h2>{shareData!.t.name}</h2>
        <p>{shareData!.t.startDate} — {shareData!.t.endDate}</p>
        {shareData!.t.destination && <p>Destination: {shareData!.t.destination}</p>}
        {shareData!.t.budget && <p>Budget: {shareData!.t.budget} {shareData!.t.currency || 'USD'}</p>}
        <p>{shareData!.a.length} activities</p>
      </div>
      {error && <p className="form-error">{error}</p>}
      <button className="btn-submit" onClick={handleImport} disabled={importing}>
        {importing ? 'Importing...' : 'Import this trip'}
      </button>
      <button className="back-btn" onClick={() => navigate('/')}>Cancel</button>
    </div>
  );
};

export default ShareImport;
