import { useState, useEffect, useRef } from 'react';
import type { Activity, ActivityCategory } from '../db';
import { ACTIVITY_CATEGORIES } from '../db';
import { COMMON_CURRENCIES, convertCurrency, formatCurrency } from '../utils/currency';
import './EditActivityDialog.css';

interface EditActivityDialogProps {
  activity: Activity | null;
  tripStartDate: string;
  tripEndDate: string;
  currency?: string;
  homeCurrency?: string;
  exchangeRate?: number;
  onSave: (id: string, updates: Partial<Activity>) => void;
  onClose: () => void;
}

interface EditActivityFormProps {
  activity: Activity;
  tripStartDate: string;
  tripEndDate: string;
  currency?: string;
  homeCurrency?: string;
  exchangeRate?: number;
  onSave: (id: string, updates: Partial<Activity>) => void;
  onCancel: () => void;
}

const EditActivityForm: React.FC<EditActivityFormProps> = ({ activity, tripStartDate, tripEndDate, currency, homeCurrency, exchangeRate, onSave, onCancel }) => {
  const [title, setTitle] = useState(activity.title);
  const [date, setDate] = useState(activity.date);
  const [time, setTime] = useState(activity.time || '');
  const [cost, setCost] = useState(String(activity.cost || ''));
  const [location, setLocation] = useState(activity.location || '');
  const [notes, setNotes] = useState(activity.notes || '');
  const [duration, setDuration] = useState(String(activity.duration || 60));
  const [category, setCategory] = useState<ActivityCategory>(activity.category || 'Other');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activity.id || !title.trim() || !date) return;
    onSave(activity.id, {
      title: title.trim(),
      date,
      time,
      cost: Math.max(0, Number(cost) || 0),
      location,
      notes,
      duration: Number(duration) || 60,
      category,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="edit-activity-form">
      <div className="form-group">
        <label htmlFor="edit-title">Title</label>
        <input id="edit-title" type="text" value={title} onChange={(e) => setTitle(e.target.value)} required />
      </div>
      <div className="form-row">
        <div className="form-group">
          <label htmlFor="edit-date">Date</label>
          <input id="edit-date" type="date" min={tripStartDate} max={tripEndDate} value={date} onChange={(e) => setDate(e.target.value)} required />
        </div>
        <div className="form-group">
          <label htmlFor="edit-time">Time</label>
          <input id="edit-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </div>
        <div className="form-group">
          <label htmlFor="edit-cost">
            {(() => {
              const code = currency || 'USD';
              if (code === 'USD') return 'Cost ($)';
              const info = COMMON_CURRENCIES.find((c) => c.code === code);
              return `Cost (${code}${info ? ` ${info.symbol}` : ''})`;
            })()}
          </label>
          <input id="edit-cost" type="number" min="0" step="any" value={cost} onChange={(e) => setCost(e.target.value)} />
          {currency && homeCurrency && currency !== homeCurrency && exchangeRate && exchangeRate > 0 && Number(cost) > 0 && (
            <span className="cost-conversion-hint">
              ≈ {formatCurrency(convertCurrency(Number(cost), 1 / exchangeRate), homeCurrency)}
            </span>
          )}
        </div>
      </div>
      <div className="form-row">
        <div className="form-group">
          <label htmlFor="edit-location">Location</label>
          <input id="edit-location" type="text" value={location} onChange={(e) => setLocation(e.target.value)} />
        </div>
        <div className="form-group">
          <label htmlFor="edit-duration">Duration (min)</label>
          <input id="edit-duration" type="number" min="1" value={duration} onChange={(e) => setDuration(e.target.value)} />
        </div>
        <div className="form-group">
          <label htmlFor="edit-category">Category</label>
          <select id="edit-category" value={category} onChange={(e) => setCategory(e.target.value as ActivityCategory)}>
            {ACTIVITY_CATEGORIES.map(cat => <option key={cat} value={cat}>{cat}</option>)}
          </select>
        </div>
      </div>
      <div className="form-group">
        <label htmlFor="edit-notes">Notes</label>
        <textarea id="edit-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
      </div>
      <div className="edit-activity-actions">
        <button type="button" className="cancel-btn" onClick={onCancel}>Cancel</button>
        <button type="submit">Save Changes</button>
      </div>
    </form>
  );
};

const EditActivityDialog: React.FC<EditActivityDialogProps> = ({ activity, tripStartDate, tripEndDate, currency, homeCurrency, exchangeRate, onSave, onClose }) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closingRef = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (activity && !dialog.open) {
      dialog.showModal();
    } else if (!activity && dialog.open) {
      // The native <dialog> fires `close` asynchronously; keep the flag set
      // until that event arrives so it isn't mistaken for a user cancel.
      closingRef.current = true;
      dialog.close();
    }
  }, [activity]);

  const handleClose = () => {
    if (closingRef.current) {
      closingRef.current = false;
      return;
    }
    onClose();
  };

  const handleCancel = () => {
    dialogRef.current?.close();
  };

  return (
    <dialog
      ref={dialogRef}
      className="edit-activity-dialog"
      aria-labelledby="edit-activity-title"
      onClose={handleClose}
    >
      <h2 id="edit-activity-title">Edit Activity</h2>
      {activity && (
        <EditActivityForm
          key={activity.id}
          activity={activity}
          tripStartDate={tripStartDate}
          tripEndDate={tripEndDate}
          currency={currency}
          homeCurrency={homeCurrency}
          exchangeRate={exchangeRate}
          onSave={onSave}
          onCancel={handleCancel}
        />
      )}
    </dialog>
  );
};

export default EditActivityDialog;
