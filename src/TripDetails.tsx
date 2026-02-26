import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import './TripDashboard.css'; // Reusing some base styles

const TripDetails: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const tripId = Number(id);

  const trip = useLiveQuery(() => db.trips.get(tripId), [tripId]);
  const activities = useLiveQuery(() => db.activities.where({ tripId }).toArray(), [tripId]);

  const [newActivity, setNewActivity] = useState({ title: '', date: '', time: '' });

  const addActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newActivity.title || !newActivity.date) return;

    await db.activities.add({
      tripId,
      title: newActivity.title,
      date: newActivity.date,
      time: newActivity.time,
    });

    setNewActivity({ title: '', date: '', time: '' });
  };

  if (!trip) return <div>Trip not found</div>;

  // Group activities by date
  const groupedActivities = activities?.reduce((acc, curr) => {
    if (!acc[curr.date]) acc[curr.date] = [];
    acc[curr.date].push(curr);
    return acc;
  }, {} as Record<string, typeof activities>);

  return (
    <div className="dashboard-container">
      <header className="dashboard-header">
        <button onClick={() => navigate('/')}>&larr; Back to Trips</button>
        <h1>{trip.name}</h1>
      </header>

      <section style={{ marginBottom: '2rem' }}>
        <h2>Add Activity</h2>
        <form onSubmit={addActivity} className="add-trip-form" style={{ padding: '1.5rem' }}>
          <div className="form-group">
            <label>Activity Title</label>
            <input
              type="text"
              placeholder="e.g. Visit Senso-ji Temple"
              value={newActivity.title}
              onChange={(e) => setNewActivity({ ...newActivity, title: e.target.value })}
              required
            />
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>Date</label>
              <input
                type="date"
                min={trip.startDate}
                max={trip.endDate}
                value={newActivity.date}
                onChange={(e) => setNewActivity({ ...newActivity, date: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label>Time (Optional)</label>
              <input
                type="time"
                value={newActivity.time}
                onChange={(e) => setNewActivity({ ...newActivity, time: e.target.value })}
              />
            </div>
          </div>
          <button type="submit" style={{ width: 'fit-content' }}>Add to Itinerary</button>
        </form>
      </section>

      <section className="itinerary-list">
        <h2>Itinerary</h2>
        {Object.entries(groupedActivities || {}).sort().map(([date, dayActivities]) => (
          <div key={date} style={{ marginBottom: '2rem' }}>
            <h3 style={{ borderBottom: '2px solid var(--primary-color)', paddingBottom: '0.5rem' }}>
              {new Date(date).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
            </h3>
            <div className="trip-grid" style={{ gridTemplateColumns: '1fr' }}>
              {dayActivities.sort((a, b) => (a.time || '').localeCompare(b.time || '')).map((activity) => (
                <div key={activity.id} className="trip-card" style={{ padding: '1rem', cursor: 'default' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong>{activity.title}</strong>
                    {activity.time && <span style={{ opacity: 0.7 }}>{activity.time}</span>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
        {!activities?.length && <p>No activities planned yet. Add one above!</p>}
      </section>
    </div>
  );
};

export default TripDetails;
