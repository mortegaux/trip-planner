import React, { useState, useRef } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate, Link } from 'react-router-dom';
import { db, deleteTripWithTombstone, getCurrentUserId, getScopedTrips } from './db';
import { useToast } from './context/ToastContext';
import { importTrip } from './utils/importTrip';
import { parseLocalDate } from './utils/dates';
import ConfirmDialog from './components/ConfirmDialog';
import { WelcomeOverlay } from './components/WelcomeOverlay';
import './TripDashboard.css';

const TripDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const currentUserId = getCurrentUserId();
  const trips = useLiveQuery(() => getScopedTrips(currentUserId), [currentUserId]);
  const activityCounts = useLiveQuery(async () => {
    if (!trips) return {};
    const counts: Record<string, number> = {};
    for (const trip of trips) {
      if (trip.id) {
        const acts = await db.activities.where({ tripId: trip.id }).toArray();
        counts[trip.id] = acts.filter(a => !a.userId || a.userId === currentUserId).length;
      }
    }
    return counts;
  }, [trips, currentUserId]);
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [validationError, setValidationError] = useState('');
  const [importError, setImportError] = useState('');
  const importRef = useRef<HTMLInputElement>(null);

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

  return (
    <div className="dashboard-container">
      <WelcomeOverlay />
      <header className="dashboard-header">
        <h1>My Adventures</h1>
        <div className="dashboard-header-actions">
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
                {activityCounts?.[trip.id!] !== undefined && (
                  <span className="trip-meta-item">{activityCounts[trip.id!]} activities</span>
                )}
                {trip.budget ? <span className="trip-meta-item">${trip.budget} budget</span> : null}
              </div>
            </Link>
            <button
              className="trip-delete-btn"
              onClick={() => setDeleteTarget(trip.id!)}
              aria-label={`Delete ${trip.name}`}
            >
              &times;
            </button>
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
    </div>
  );
};

export default TripDashboard;
