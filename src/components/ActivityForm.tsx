import { useState } from 'react';
import './ActivityForm.css';

interface ActivityFormData {
  title: string;
  date: string;
  time: string;
  cost: number;
  lat: number | undefined;
  lng: number | undefined;
}

interface ActivityFormProps {
  tripStartDate: string;
  tripEndDate: string;
  selectedLocation?: { lat: number; lng: number };
  onSubmit: (data: ActivityFormData) => void;
}

const ActivityForm: React.FC<ActivityFormProps> = ({ tripStartDate, tripEndDate, selectedLocation, onSubmit }) => {
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [cost, setCost] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !date) return;
    onSubmit({
      title,
      date,
      time,
      cost: Number(cost) || 0,
      lat: selectedLocation?.lat,
      lng: selectedLocation?.lng,
    });
    setTitle('');
    setDate('');
    setTime('');
    setCost('');
  };

  return (
    <section>
      <h2>Add Activity</h2>
      <form onSubmit={handleSubmit} className="add-trip-form activity-form">
        <div className="form-group">
          <label htmlFor="activity-title">Title</label>
          <input id="activity-title" type="text" value={title} onChange={(e) => setTitle(e.target.value)} required />
        </div>
        <div className="form-row">
          <div className="form-group">
            <label htmlFor="activity-date">Date</label>
            <input id="activity-date" type="date" min={tripStartDate} max={tripEndDate} value={date} onChange={(e) => setDate(e.target.value)} required />
          </div>
          <div className="form-group">
            <label htmlFor="activity-time">Time</label>
            <input id="activity-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </div>
          <div className="form-group">
            <label htmlFor="activity-cost">Cost ($)</label>
            <input id="activity-cost" type="number" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="0" />
          </div>
        </div>
        {selectedLocation && (
          <p className="location-indicator">
            Location set: {selectedLocation.lat.toFixed(4)}, {selectedLocation.lng.toFixed(4)}
          </p>
        )}
        <button type="submit" style={{ width: 'fit-content' }}>Add to Itinerary</button>
      </form>
    </section>
  );
};

export default ActivityForm;
