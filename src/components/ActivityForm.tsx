import { useEffect, useRef, useState } from 'react';
import type { ActivityCategory } from '../db';
import { ACTIVITY_CATEGORIES } from '../db';
import './ActivityForm.css';

interface ActivityFormData {
  title: string;
  date: string;
  time: string;
  cost: number;
  lat: number | undefined;
  lng: number | undefined;
  location: string;
  notes: string;
  duration: number;
  category: ActivityCategory;
}

interface ActivityFormProps {
  tripStartDate: string;
  tripEndDate: string;
  selectedLocation?: { lat: number; lng: number };
  /** Pre-fills the date and opens the form (day-timeline quick-add). */
  initialDate?: string;
  onSubmit: (data: ActivityFormData) => void;
}

const ActivityForm: React.FC<ActivityFormProps> = ({ tripStartDate, tripEndDate, selectedLocation, initialDate, onSubmit }) => {
  // Quick-add remounts this form with a fresh key (see TripDetails), so the
  // initial date/open state is read once at mount - no effect needed.
  const [collapsed, setCollapsed] = useState(!initialDate);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(initialDate ?? '');
  const [time, setTime] = useState('');
  const [cost, setCost] = useState('');
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [duration, setDuration] = useState('60');
  const [category, setCategory] = useState<ActivityCategory>('Other');

  // Bring the freshly opened form into view (mobile panes are single-column).
  // scrollIntoView touches the DOM, not React state, so an effect is right.
  const sectionRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (initialDate) sectionRef.current?.scrollIntoView({ block: 'nearest' });
  }, [initialDate]);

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
      location,
      notes,
      duration: Number(duration) || 60,
      category,
    });
    setTitle('');
    setDate('');
    setTime('');
    setCost('');
    setLocation('');
    setNotes('');
    setDuration('60');
    setCategory('Other');
    setCollapsed(true);
  };

  return (
    <section className="activity-form-section" ref={sectionRef}>
      {collapsed ? (
        <button className="add-activity-toggle" onClick={() => setCollapsed(false)}>
          + Add Activity
        </button>
      ) : (
        <>
          <div className="activity-form-header">
            <h2>Add Activity</h2>
            <button type="button" className="cancel-btn activity-form-cancel" onClick={() => setCollapsed(true)}>Cancel</button>
          </div>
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
            <div className="form-row">
              <div className="form-group">
                <label htmlFor="activity-location">Location</label>
                <input id="activity-location" type="text" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Senso-ji Temple" />
              </div>
              <div className="form-group">
                <label htmlFor="activity-duration">Duration (min)</label>
                <input id="activity-duration" type="number" min="1" value={duration} onChange={(e) => setDuration(e.target.value)} placeholder="60" />
              </div>
              <div className="form-group">
                <label htmlFor="activity-category">Category</label>
                <select id="activity-category" value={category} onChange={(e) => setCategory(e.target.value as ActivityCategory)}>
                  {ACTIVITY_CATEGORIES.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                </select>
              </div>
            </div>
            <div className="form-group">
              <label htmlFor="activity-notes">Notes</label>
              <textarea id="activity-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="Optional notes..." />
            </div>
            {selectedLocation && (
              <p className="location-indicator">
                Location set: {selectedLocation.lat.toFixed(4)}, {selectedLocation.lng.toFixed(4)}
              </p>
            )}
            <button type="submit" className="btn-submit">Add to Itinerary</button>
          </form>
        </>
      )}
    </section>
  );
};

export default ActivityForm;
