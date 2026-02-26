import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import { db } from './db';
import ConfirmDialog from './components/ConfirmDialog';
import './TripDashboard.css';

const TripDashboard: React.FC = () => {
  const navigate = useNavigate();
  const trips = useLiveQuery(() => db.trips.toArray());
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<number | null>(null);
  const [validationError, setValidationError] = useState('');

  const addTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !startDate || !endDate) return;

    if (endDate < startDate) {
      setValidationError('End date must be after start date');
      return;
    }
    setValidationError('');

    await db.trips.add({
      name,
      startDate,
      endDate,
    });

    setName('');
    setStartDate('');
    setEndDate('');
    setShowAddForm(false);
  };

  const deleteTrip = async (tripId: number) => {
    await db.activities.where({ tripId }).delete();
    await db.documents.where({ tripId }).delete();
    await db.trips.delete(tripId);
    setDeleteTarget(null);
  };

  return (
    <div className="dashboard-container">
      <header className="dashboard-header">
        <h1>My Adventures</h1>
        <button onClick={() => setShowAddForm(!showAddForm)}>
          {showAddForm ? 'Cancel' : 'New Trip'}
        </button>
      </header>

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
              />
            </div>
          </div>
          {validationError && <p style={{ color: '#ef4444', margin: 0 }}>{validationError}</p>}
          <button type="submit" style={{ width: 'fit-content' }}>Create Trip</button>
        </form>
      )}

      <div className="trip-grid">
        {trips?.map((trip) => (
          <div
            key={trip.id}
            className="trip-card"
            onClick={() => navigate(`/trip/${trip.id}`)}
          >
            <div>
              <h3>{trip.name}</h3>
              <p className="trip-dates">
                {new Date(trip.startDate).toLocaleDateString()} — {new Date(trip.endDate).toLocaleDateString()}
              </p>
            </div>
            <button
              className="trip-delete-btn"
              onClick={(e) => { e.stopPropagation(); setDeleteTarget(trip.id!); }}
            >
              Delete
            </button>
          </div>
        ))}
        {trips?.length === 0 && (
          <div className="empty-state">
            <p>No trips yet. Your next adventure is just a click away!</p>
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
