import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import { db } from './db';
import './TripDashboard.css';

const TripDashboard: React.FC = () => {
  const navigate = useNavigate();
  const trips = useLiveQuery(() => db.trips.toArray());
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);

  const addTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !startDate || !endDate) return;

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
          </div>
        ))}
        {trips?.length === 0 && (
          <div className="empty-state">
            <p>No trips yet. Your next adventure is just a click away!</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default TripDashboard;
