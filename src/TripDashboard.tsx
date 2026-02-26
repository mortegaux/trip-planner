import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';

const TripDashboard: React.FC = () => {
  const trips = useLiveQuery(() => db.trips.toArray());
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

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
  };

  return (
    <div style={{ padding: '2rem', maxWidth: '800px', margin: '0 auto' }}>
      <h1>My Trips</h1>

      <form onSubmit={addTrip} style={{ marginBottom: '2rem', display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        <input
          type="text"
          placeholder="Trip Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
        <input
          type="date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          required
        />
        <input
          type="date"
          value={endDate}
          onChange={(e) => setEndDate(e.target.value)}
          required
        />
        <button type="submit">Add Trip</button>
      </form>

      <div style={{ display: 'grid', gap: '1rem' }}>
        {trips?.map((trip) => (
          <div key={trip.id} style={{ border: '1px solid #ccc', padding: '1rem', borderRadius: '8px' }}>
            <h3>{trip.name}</h3>
            <p>{trip.startDate} to {trip.endDate}</p>
          </div>
        ))}
        {trips?.length === 0 && <p>No trips yet. Start planning!</p>}
      </div>
    </div>
  );
};

export default TripDashboard;
