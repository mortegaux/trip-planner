import { useEffect, useRef, useState } from 'react';
import type { ActivityCategory } from '../db';
import { ACTIVITY_CATEGORIES } from '../db';
import { COMMON_CURRENCIES, convertCurrency, formatCurrency } from '../utils/currency';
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
  /** Clears the map-picked location when provided (renders a Clear button). */
  onClearLocation?: () => void;
  /** Increment to programmatically open & focus the form (e.g. from map pin). */
  openSignal?: number;
  currency?: string;
  homeCurrency?: string;
  exchangeRate?: number;
  onSubmit: (data: ActivityFormData) => void;
}

const ActivityForm: React.FC<ActivityFormProps> = ({
  tripStartDate, tripEndDate, selectedLocation, initialDate, onClearLocation,
  openSignal, currency, homeCurrency, exchangeRate, onSubmit,
}) => {
  const [collapsed, setCollapsed] = useState(!initialDate);
  const [prevOpenSignal, setPrevOpenSignal] = useState(openSignal ?? 0);
  if ((openSignal ?? 0) !== prevOpenSignal) {
    setPrevOpenSignal(openSignal ?? 0);
    if (openSignal) setCollapsed(false);
  }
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
    if (initialDate || openSignal) sectionRef.current?.scrollIntoView({ block: 'nearest' });
  }, [initialDate, openSignal]);

  // WCAG 2.4.3 Focus Order: expanding swaps the toggle button for the form,
  // unmounting whatever had focus and dropping it to <body>. Move focus to the
  // first field on expand and back to the toggle on collapse (Cancel/submit),
  // measured 2026-12-13: without this, keyboard users lost their place every
  // time the form opened. prevCollapsed keeps the initial mount (quick-add
  // opens with initialDate) from stealing focus.
  const titleRef = useRef<HTMLInputElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const prevCollapsed = useRef(collapsed);
  useEffect(() => {
    if (prevCollapsed.current && !collapsed) {
      titleRef.current?.focus();
    } else if (!prevCollapsed.current && collapsed) {
      toggleRef.current?.focus();
    }
    prevCollapsed.current = collapsed;
  }, [collapsed]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !date) return;
    onSubmit({
      title: title.trim(),
      date,
      time,
      cost: Math.max(0, Number(cost) || 0),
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
        <button ref={toggleRef} type="button" className="add-activity-toggle" onClick={() => setCollapsed(false)}>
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
              <input ref={titleRef} id="activity-title" type="text" value={title} onChange={(e) => setTitle(e.target.value)} required />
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
                <label htmlFor="activity-cost">
                  {(() => {
                    const code = currency || 'USD';
                    if (code === 'USD') return 'Cost ($)';
                    const info = COMMON_CURRENCIES.find((c) => c.code === code);
                    return `Cost (${code}${info ? ` ${info.symbol}` : ''})`;
                  })()}
                </label>
                <input id="activity-cost" type="number" min="0" step="any" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="0" />
                {currency && homeCurrency && currency !== homeCurrency && exchangeRate && exchangeRate > 0 && Number(cost) > 0 && (
                  <span className="cost-conversion-hint">
                    ≈ {formatCurrency(convertCurrency(Number(cost), 1 / exchangeRate), homeCurrency)}
                  </span>
                )}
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
                <div className="duration-presets" role="group" aria-label="Duration presets">
                  {([['30m', '30'], ['1h', '60'], ['2h', '120'], ['3h', '180']] as const).map(([label, value]) => (
                    <button
                      key={value}
                      type="button"
                      className={`duration-preset${duration === value ? ' duration-preset--active' : ''}`}
                      onClick={() => setDuration(value)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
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
                <span className="location-indicator-label">Pinned location</span>{' '}
                <span className="location-indicator-coords">
                  {selectedLocation.lat.toFixed(4)}, {selectedLocation.lng.toFixed(4)}
                </span>
                {onClearLocation && (
                  <button type="button" className="location-clear-btn" onClick={onClearLocation}>Clear</button>
                )}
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
