import React, { useEffect, useRef, useState } from 'react';
import type { Trip, TripCoverTone } from '../db';
import { COMMON_CURRENCIES } from '../utils/currency';
import DateRangePicker from './DateRangePicker';
import './EditTripDialog.css';

const COVER_TONES: TripCoverTone[] = ['ocean', 'terracotta', 'forest', 'sunset', 'slate', 'plum'];

interface EditTripDialogProps {
  open: boolean;
  trip: Trip;
  onSave: (updates: Partial<Trip>) => Promise<void> | void;
  onClose: () => void;
}

interface EditTripFormProps {
  trip: Trip;
  onSave: (updates: Partial<Trip>) => Promise<void> | void;
  onCancel: () => void;
}

const EditTripForm: React.FC<EditTripFormProps> = ({ trip, onSave, onCancel }) => {
  const [name, setName] = useState(trip.name);
  const [destination, setDestination] = useState(trip.destination || '');
  const [startDate, setStartDate] = useState(trip.startDate);
  const [endDate, setEndDate] = useState(trip.endDate);
  const [budget, setBudget] = useState(trip.budget != null ? String(trip.budget) : '');
  const [currency, setCurrency] = useState(trip.currency || 'USD');
  const [coverTone, setCoverTone] = useState<TripCoverTone>(trip.coverTone || 'ocean');
  const [notes, setNotes] = useState(trip.notes || '');
  const [dateError, setDateError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName || !startDate || !endDate) return;
    if (endDate < startDate) {
      setDateError('End date must be on or after the start date.');
      return;
    }
    setDateError('');
    setSaving(true);
    try {
      await onSave({
        name: trimmedName,
        destination: destination.trim() || undefined,
        startDate,
        endDate,
        budget: budget === '' ? undefined : Math.max(0, Number(budget) || 0),
        currency,
        coverTone,
        notes,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="edit-trip-form">
      <div className="form-group">
        <label htmlFor="edit-trip-name">Trip Name</label>
        <input
          id="edit-trip-name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
      </div>
      <div className="form-group">
        <label htmlFor="edit-trip-destination">Destination</label>
        <input
          id="edit-trip-destination"
          type="text"
          value={destination}
          onChange={(e) => setDestination(e.target.value)}
        />
      </div>
      <DateRangePicker
        label="Dates"
        value={{ start: startDate, end: endDate }}
        onChange={({ start, end }) => {
          setStartDate(start);
          setEndDate(end);
          if (dateError) setDateError('');
        }}
        describedBy={dateError ? 'edit-trip-date-error' : undefined}
      />
      {dateError && (
        <p className="edit-trip-error" id="edit-trip-date-error" role="alert">
          {dateError}
        </p>
      )}
      <div className="form-row">
        <div className="form-group">
          <label htmlFor="edit-trip-budget">Budget</label>
          <input
            id="edit-trip-budget"
            type="number"
            min="0"
            step="any"
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
          />
        </div>
        <div className="form-group">
          <label htmlFor="edit-trip-currency">Currency</label>
          <select
            id="edit-trip-currency"
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
          >
            {COMMON_CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>{c.code} - {c.name}</option>
            ))}
          </select>
        </div>
      </div>
      <div className="form-group">
        <span className="edit-trip-cover-label" id="edit-trip-cover-label">Cover color</span>
        <div className="edit-trip-swatches" role="group" aria-labelledby="edit-trip-cover-label">
          {COVER_TONES.map((tone) => (
            <button
              key={tone}
              type="button"
              className="edit-trip-swatch"
              style={{ background: `var(--cover-${tone})` }}
              aria-pressed={coverTone === tone}
              aria-label={`${tone} cover`}
              title={tone}
              onClick={() => setCoverTone(tone)}
            />
          ))}
        </div>
      </div>
      <div className="form-group">
        <label htmlFor="edit-trip-notes">Notes</label>
        <textarea
          id="edit-trip-notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
        />
      </div>
      <div className="edit-trip-actions">
        <button type="button" className="cancel-btn" onClick={onCancel}>Cancel</button>
        <button type="submit" disabled={saving}>Save Changes</button>
      </div>
    </form>
  );
};

const EditTripDialog: React.FC<EditTripDialogProps> = ({ open, trip, onSave, onClose }) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closingRef = useRef(false);
  // Latest onClose without re-binding the native listener (see below).
  const onCloseRef = useRef(onClose);
  useEffect(() => {
  onCloseRef.current = onClose;
  // Write in an effect: react-hooks v7 forbids ref writes during render.
});

  // Sync the native `close`/`cancel` events directly. React's synthetic onClose
  // is not reliable for them (Esc-closed dialogs left the parent state stale,
  // and the dialog could never reopen), so we listen on the element itself.
  // Mount-only: the <dialog> node lives for the component's whole lifetime,
  // and a mount-scoped listener can't miss an asynchronously queued event.
  // `cancel` fires on Esc, `close` on programmatic close; hooking both covers
  // environments that fire one without the other.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleClose = () => {
      if (closingRef.current) {
        closingRef.current = false;
        return;
      }
      onCloseRef.current();
    };
    dialog.addEventListener('cancel', handleClose);
    dialog.addEventListener('close', handleClose);
    return () => {
      dialog.removeEventListener('cancel', handleClose);
      dialog.removeEventListener('close', handleClose);
    };
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      // Fresh cycle: a close event from a previous cycle may never have
      // arrived (not all environments fire it), so never carry a stale flag.
      closingRef.current = false;
      dialog.showModal();
    } else if (!open && dialog.open) {
      // The native <dialog> fires `close` asynchronously; keep the flag set
      // until that event arrives so it isn't mistaken for a user cancel.
      // The flag is reset inside handleClose, NOT synchronously here.
      closingRef.current = true;
      dialog.close();
    }
  }, [open]);

  // State-driven close: tell the parent directly so it stays the single
  // source of truth even where the native close event never fires. The
  // effect below then closes the dialog.
  const handleCancel = () => {
    onCloseRef.current();
  };

  return (
    <dialog
      ref={dialogRef}
      className="edit-trip-dialog"
      aria-labelledby="edit-trip-title"
    >
      <h2 id="edit-trip-title">Edit Trip</h2>
      {/* Keyed by trip + open state so form state resets cleanly on every
          open without setState-in-useEffect. */}
      <EditTripForm
        key={`${trip.id}-${open ? 'open' : 'closed'}`}
        trip={trip}
        onSave={onSave}
        onCancel={handleCancel}
      />
    </dialog>
  );
};

export default EditTripDialog;