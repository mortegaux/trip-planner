import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import './TripDashboard.css';

const TripDetails: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const tripId = Number(id);

  const trip = useLiveQuery(() => db.trips.get(tripId), [tripId]);
  const activities = useLiveQuery(() => db.activities.where({ tripId }).toArray(), [tripId]);
  const documents = useLiveQuery(() => db.documents.where({ tripId }).toArray(), [tripId]);

  const [newActivity, setNewActivity] = useState({ title: '', date: '', time: '' });
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docCategory, setDocCategory] = useState<'Flight' | 'Hotel' | 'Activity' | 'Other'>('Other');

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

  const uploadDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docFile) return;

    await db.documents.add({
      tripId,
      name: docFile.name,
      type: docFile.type,
      data: docFile, // Dexie can store File/Blob directly
      category: docCategory,
    });

    setDocFile(null);
    setDocCategory('Other');
  };

  const downloadDoc = (doc: any) => {
    const url = URL.createObjectURL(doc.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = doc.name;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!trip) return <div>Trip not found</div>;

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

      <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: '2rem' }}>
        {/* Left Column: Itinerary */}
        <div>
          <section style={{ marginBottom: '2rem' }}>
            <h2>Add Activity</h2>
            <form onSubmit={addActivity} className="add-trip-form" style={{ padding: '1.5rem' }}>
              <div className="form-group">
                <label>Title</label>
                <input
                  type="text"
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
                  <label>Time</label>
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

          <section>
            <h2>Itinerary</h2>
            {Object.entries(groupedActivities || {}).sort().map(([date, dayActivities]) => (
              <div key={date} style={{ marginBottom: '1.5rem' }}>
                <h3 style={{ borderBottom: '2px solid var(--primary-color)', paddingBottom: '0.5rem' }}>
                  {new Date(date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
                </h3>
                {dayActivities.sort((a, b) => (a.time || '').localeCompare(b.time || '')).map((activity) => (
                  <div key={activity.id} className="trip-card" style={{ padding: '0.75rem', marginBottom: '0.5rem', cursor: 'default' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <strong>{activity.title}</strong>
                      <span style={{ opacity: 0.7 }}>{activity.time}</span>
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </section>
        </div>

        {/* Right Column: Documents */}
        <div>
          <section style={{ marginBottom: '2rem' }}>
            <h2>Documents</h2>
            <form onSubmit={uploadDocument} className="add-trip-form" style={{ padding: '1.5rem' }}>
              <div className="form-group">
                <label>Upload File</label>
                <input
                  type="file"
                  onChange={(e) => setDocFile(e.target.files?.[0] || null)}
                  required
                />
              </div>
              <div className="form-group">
                <label>Category</label>
                <select 
                  value={docCategory} 
                  onChange={(e) => setDocCategory(e.target.value as any)}
                  style={{ borderRadius: '8px', padding: '0.6em', background: 'var(--card-bg)', color: 'var(--text-color)', border: '1px solid var(--border-color)' }}
                >
                  <option value="Flight">Flight</option>
                  <option value="Hotel">Hotel</option>
                  <option value="Activity">Activity</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <button type="submit" style={{ width: 'fit-content' }}>Upload</button>
            </form>

            <div style={{ marginTop: '1.5rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {documents?.map((doc) => (
                <div key={doc.id} className="trip-card" style={{ padding: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'default' }}>
                  <div>
                    <span style={{ fontSize: '0.7rem', textTransform: 'uppercase', fontWeight: 'bold', display: 'block', color: 'var(--primary-color)' }}>{doc.category}</span>
                    <span style={{ fontSize: '0.9rem' }}>{doc.name}</span>
                  </div>
                  <button onClick={() => downloadDoc(doc)} style={{ padding: '0.4rem 0.8rem', fontSize: '0.8rem' }}>View</button>
                </div>
              ))}
              {!documents?.length && <p style={{ opacity: 0.6 }}>No documents yet.</p>}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

export default TripDetails;
