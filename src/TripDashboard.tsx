import React, { useState, useRef } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { db, deleteTripWithTombstone, getCurrentUserId, getScopedTrips } from './db';
import type { Trip, TripRole } from './db';
import { useToast } from './context/ToastContext';
import { importTrip } from './utils/importTrip';
import { parseLocalDate } from './utils/dates';
import { countTripDays } from './utils/tripDays';
import { runSync } from './utils/syncEngine';
import ConfirmDialog from './components/ConfirmDialog';
import JoinTripDialog from './components/JoinTripDialog';
import { WelcomeOverlay } from './components/WelcomeOverlay';
import './TripDashboard.css';

/** "N days" chip on trip cards; renders nothing for unusable ranges. */
const TripDaysChip: React.FC<{ trip: Pick<Trip, 'startDate' | 'endDate'> }> = ({ trip }) => {
  const days = countTripDays(trip.startDate, trip.endDate);
  if (days === null) return null;
  return (
    <span className="trip-meta-item" data-testid="trip-days-chip">
      {days} {days === 1 ? 'day' : 'days'}
    </span>
  );
};

const TripDashboard: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { showToast } = useToast();
  const currentUserId = getCurrentUserId();
  const trips = useLiveQuery(() => getScopedTrips(currentUserId), [currentUserId]);
  const activityCounts = useLiveQuery(async () => {
    if (!trips) return {};
    const counts: Record<string, number> = {};
    for (const trip of trips) {
      if (trip.id) {
        // Shared trips show every member's activities, not just mine.
        const acts = await db.activities.where({ tripId: trip.id }).toArray();
        counts[trip.id] = acts.length;
      }
    }
    return counts;
  }, [trips]);
  // tripId -> my role, for badges and delete gating (owned trips absent).
  const accessByTrip = useLiveQuery(async () => {
    const rows = await db.tripAccess.where('userId').equals(currentUserId).toArray();
    const map: Record<string, TripRole> = {};
    for (const row of rows) map[row.tripId] = row.role;
    return map;
  }, [currentUserId]);
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [validationError, setValidationError] = useState('');
  const [importError, setImportError] = useState('');
  const [manualJoin, setManualJoin] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);

  // Deep link: /?join=CODE opens the join dialog with the code prefilled.
  const deepLinkCode = searchParams.get('join');
  const joinOpen = manualJoin || deepLinkCode !== null;
  const joinCode = deepLinkCode ?? '';

  const closeJoinDialog = () => {
    setManualJoin(false);
    if (searchParams.get('join')) {
      const next = new URLSearchParams(searchParams);
      next.delete('join');
      setSearchParams(next, { replace: true });
    }
  };

  const handleJoined = (tripId: string) => {
    closeJoinDialog();
    // The server delivers the whole trip on the next sync (fresh-membership
    // bypass), then we navigate there.
    void runSync().finally(() => navigate(`/trip/${tripId}`));
  };

  const addTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !startDate || !endDate) return;

    if (endDate < startDate) {
      setValidationError('End date must be after start date');
      return;
    }
    setValidationError('');

    await db.trips.add({
      id: crypto.randomUUID(),
      userId: currentUserId,
      name,
      startDate,
      endDate,
    });
    showToast('Trip created!');

    setName('');
    setStartDate('');
    setEndDate('');
    setShowAddForm(false);
  };

  const deleteTrip = async (tripId: string) => {
    await deleteTripWithTombstone(tripId, currentUserId);
    showToast('Trip deleted');
    setDeleteTarget(null);
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setImportError('');
      const tripId = await importTrip(file);
      navigate(`/trip/${tripId}`);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to import trip');
    }
    // Reset the input so the same file can be selected again
    e.target.value = '';
  };

  const getTripStatus = (trip: { startDate: string; endDate: string }) => {
    const today = new Date().toISOString().split('T')[0];
    if (today < trip.startDate) return 'upcoming';
    if (today > trip.endDate) return 'past';
    return 'active';
  };

  // Delete stays available for trips I own and for shared trips where the
  // server granted edit access; viewers never see the control.
  const canDeleteTrip = (trip: { id?: string; userId?: string }): boolean => {
    if (!trip.id) return false;
    if (!trip.userId || trip.userId === currentUserId) return true;
    const role = accessByTrip?.[trip.id];
    return role === 'owner' || role === 'editor';
  };

  return (
    <div className="dashboard-container">
      <WelcomeOverlay />
      <header className="dashboard-header">
        <h1>My Adventures</h1>
        <div className="dashboard-header-actions">
          <button className="btn-join" onClick={() => setManualJoin(true)}>
            Join Trip
          </button>
          <button className="btn-import" onClick={() => importRef.current?.click()}>
            Import Trip
          </button>
          <input
            ref={importRef}
            type="file"
            accept=".json,.zip"
            onChange={handleImport}
            style={{ display: 'none' }}
          />
          <button onClick={() => setShowAddForm(!showAddForm)}>
            {showAddForm ? 'Cancel' : 'New Trip'}
          </button>
        </div>
      </header>

      {importError && <p className="form-error" role="alert">{importError}</p>}

      {showAddForm && (
        <form className="add-trip-form" onSubmit={addTrip}>
          <div className="form-group">
            <label htmlFor="tripName">Where are you going?</label>
            <input
              id="tripName"
              type="text"
              placeholder="e.g. Summer in Japan"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="startDate">Start Date</label>
              <input
                id="startDate"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                required
                aria-describedby={validationError ? 'date-error' : undefined}
              />
            </div>
            <div className="form-group">
              <label htmlFor="endDate">End Date</label>
              <input
                id="endDate"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                required
                aria-describedby={validationError ? 'date-error' : undefined}
              />
            </div>
          </div>
          {validationError && <p className="form-error" id="date-error" role="alert">{validationError}</p>}
          <button type="submit" className="btn-submit">Create Trip</button>
        </form>
      )}

      <div className="trip-grid">
        {trips?.map((trip) => (
          <article key={trip.id} className={`trip-card trip-card--${getTripStatus(trip)}`}>
            <Link to={`/trip/${trip.id}`} className="trip-card-link">
              <h3>{trip.name}</h3>
              {trip.destination && <p className="trip-destination">{trip.destination}</p>}
              <p className="trip-dates">
                {parseLocalDate(trip.startDate).toLocaleDateString()} — {parseLocalDate(trip.endDate).toLocaleDateString()}
              </p>
              <div className="trip-card-meta">
                <TripDaysChip trip={trip} />
                {activityCounts?.[trip.id!] !== undefined && (
                  <span className="trip-meta-item">{activityCounts[trip.id!]} activities</span>
                )}
                {trip.budget ? <span className="trip-meta-item">${trip.budget} budget</span> : null}
                {trip.userId && trip.userId !== currentUserId && (
                  <span className={`trip-shared-badge${accessByTrip?.[trip.id!] === 'viewer' ? ' trip-shared-badge--view' : ''}`}>
                    {accessByTrip?.[trip.id!] === 'viewer' ? 'View only' : 'Shared'}
                  </span>
                )}
              </div>
            </Link>
            {canDeleteTrip(trip) && (
              <button
                className="trip-delete-btn"
                onClick={() => setDeleteTarget(trip.id!)}
                aria-label={`Delete ${trip.name}`}
              >
                &times;
              </button>
            )}
          </article>
        ))}
        {trips?.length === 0 && (
          <div className="empty-state">
            <div className="empty-state-icon" aria-hidden="true">
              <svg
                width="48"
                height="48"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="12" cy="12" r="10" />
                <path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20" />
                <path d="M2 12h20" />
              </svg>
            </div>
            <h2>No trips yet</h2>
            <p>Your next adventure is just a click away!</p>
            <button onClick={() => setShowAddForm(true)}>Create Your First Trip</button>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete trip?"
        message="This will permanently delete the trip and all its activities and documents."
        confirmLabel="Confirm"
        danger
        onConfirm={() => { if (deleteTarget) deleteTrip(deleteTarget); }}
        onCancel={() => setDeleteTarget(null)}
      />

      <JoinTripDialog
        key={joinCode || 'manual'}
        open={joinOpen}
        onClose={closeJoinDialog}
        initialCode={joinCode}
        onJoined={handleJoined}
      />
    </div>
  );
};

export default TripDashboard;
