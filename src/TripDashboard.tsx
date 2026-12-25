import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate, Link } from 'react-router-dom';
import { db, deleteTripWithTombstone, getCurrentUserId, getScopedTrips } from './db';
import type { Trip, TripCoverTone } from './db';
import { useToast } from './context/ToastContext';
import { generateId } from './utils/id';
import { importTrip } from './utils/importTrip';
import { parseLocalDate } from './utils/dates';
import { countTripDays } from './utils/tripDays';
import { COMMON_CURRENCIES, convertCurrency, formatCurrency } from './utils/currency';
import { SAMPLE_TRIPS } from './data/samples';
import ConfirmDialog from './components/ConfirmDialog';
import DateRangePicker from './components/DateRangePicker';
import { WelcomeOverlay } from './components/WelcomeOverlay';
import { MapPin, Calendar, Plus, X, Search, Upload, Sparkles } from 'lucide-react';
import './TripDashboard.css';

const COVER_TONES: TripCoverTone[] = ['ocean', 'terracotta', 'forest', 'sunset', 'slate', 'plum'];

/** Deterministic cover tone derived from the trip id when none is chosen. */
function toneFromId(id: string): TripCoverTone {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return COVER_TONES[hash % COVER_TONES.length];
}

/** Local calendar day as YYYY-MM-DD (never toISOString, which is UTC). */
function localToday(): string {
  const now = new Date();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${mm}-${dd}`;
}

type TripStatus = 'upcoming' | 'active' | 'past';

function getTripStatus(trip: { startDate: string; endDate: string }, today: string): TripStatus {
  if (today < trip.startDate) return 'upcoming';
  if (today > trip.endDate) return 'past';
  return 'active';
}

const STATUS_LABEL: Record<TripStatus, string> = {
  upcoming: 'Upcoming',
  active: 'In Progress',
  past: 'Completed',
};

/** "N days" chip on trip cards; renders nothing for unusable ranges. */
const TripDaysChip: React.FC<{ trip: Pick<Trip, 'startDate' | 'endDate'> }> = ({ trip }) => {
  const days = countTripDays(trip.startDate, trip.endDate);
  if (days === null) return null;
  return (
    <span className="trip-meta-item" data-testid="trip-days-chip">
      {days} {days === 1 ? 'day' : 'days'}
    </span>
  );
};

const TripDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const currentUserId = getCurrentUserId();
  const trips = useLiveQuery(() => getScopedTrips(currentUserId), [currentUserId]);
  const activityCounts = useLiveQuery(async () => {
    if (!trips) return {};
    const counts: Record<string, number> = {};
    for (const trip of trips) {
      if (trip.id) {
        // Shared trips show every member's activities, not just mine.
        const acts = await db.activities.where({ tripId: trip.id }).toArray();
        counts[trip.id] = acts.length;
      }
    }
    return counts;
  }, [trips]);
  // tripId -> total activity spend, powering the mini spending bar.
  const spentByTrip = useLiveQuery(async () => {
    if (!trips) return {};
    const spent: Record<string, number> = {};
    for (const trip of trips) {
      if (trip.id) {
        const acts = await db.activities.where({ tripId: trip.id }).toArray();
        spent[trip.id] = acts.reduce((sum, a) => sum + (a.cost ?? 0), 0);
      }
    }
    return spent;
  }, [trips]);
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [destination, setDestination] = useState('');
  const [budget, setBudget] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [coverTone, setCoverTone] = useState<TripCoverTone | ''>('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [validationError, setValidationError] = useState('');
  const [importError, setImportError] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | TripStatus>('all');
  const [sampleLoading, setSampleLoading] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);
  // Focus management for the creation flow (WCAG 2.4.3): the picker trigger
  // receives focus when dates are missing on submit; the newest trip card
  // receives focus after a successful create so keyboard users land on the
  // result instead of <body>.
  const datesTriggerRef = useRef<HTMLButtonElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const [newTripFocusId, setNewTripFocusId] = useState<string | null>(null);

  // Move focus into the creation form when it opens (WCAG 2.4.3): the form
  // appears below the header and would otherwise be unfocused and, on short
  // viewports, off-screen.
  useEffect(() => {
    if (showAddForm) nameInputRef.current?.focus();
  }, [showAddForm]);

  useEffect(() => {
    if (!newTripFocusId) return;
    // The trip card arrives via a dexie live query a render or two after the
    // insert; retry briefly until it mounts, then focus it.
    let tries = 0;
    let timer: ReturnType<typeof setTimeout>;
    const focusCard = () => {
      const card = document.querySelector<HTMLElement>(`[data-trip-id="${newTripFocusId}"]`);
      if (card) {
        card.focus();
        setNewTripFocusId(null);
      } else if (tries++ < 10) {
        timer = setTimeout(focusCard, 50);
      }
    };
    timer = setTimeout(focusCard, 50);
    return () => clearTimeout(timer);
  }, [newTripFocusId, trips]);

  const today = localToday();

  const addTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    if (!startDate || !endDate) {
      setValidationError('Pick your travel dates to finish.');
      datesTriggerRef.current?.focus();
      return;
    }

    if (endDate < startDate) {
      setValidationError('End date must be after start date');
      return;
    }
    setValidationError('');

    const parsedBudget = parseFloat(budget);
    const newId = generateId();

    try {
      await db.trips.add({
        id: newId,
        userId: currentUserId,
        name: name.trim(),
        startDate,
        endDate,
        destination: destination.trim() || undefined,
        budget: parsedBudget > 0 ? parsedBudget : undefined,
        currency,
        coverTone: coverTone || undefined,
      });
    } catch {
      showToast('Could not save the trip. Please try again.');
      return;
    }
    showToast('Trip created!');
    setNewTripFocusId(newId);

    setName('');
    setStartDate('');
    setEndDate('');
    setDestination('');
    setBudget('');
    setCurrency('USD');
    setCoverTone('');
    setShowAddForm(false);
  };

  const deleteTrip = async (tripId: string) => {
    await deleteTripWithTombstone(tripId, currentUserId);
    showToast('Trip deleted');
    setDeleteTarget(null);
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setImportError('');
      const tripId = await importTrip(file);
      navigate(`/trip/${tripId}`);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to import trip');
    }
    // Reset the input so the same file can be selected again
    e.target.value = '';
  };

  const handleSampleTrip = async () => {
    try {
      setSampleLoading(true);
      const tripId = await importTrip(SAMPLE_TRIPS[0].data);
      navigate(`/trip/${tripId}`);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to import sample trip');
    } finally {
      setSampleLoading(false);
    }
  };

  const hasTrips = !!trips && trips.length > 0;

  const stats = useMemo(() => {
    if (!trips) return null;
    let upcoming = 0;
    let daysPlanned = 0;
    const byCurrency = new Map<string, number>();
    const budgetedTrips: Trip[] = [];
    for (const trip of trips) {
      if (getTripStatus(trip, today) === 'upcoming') upcoming++;
      const days = countTripDays(trip.startDate, trip.endDate);
      if (days !== null) daysPlanned += days;
      if (trip.budget && trip.budget > 0) {
        const code = trip.currency || 'USD';
        byCurrency.set(code, (byCurrency.get(code) ?? 0) + trip.budget);
        budgetedTrips.push(trip);
      }
    }
    let budgetDisplay: string;
    if (byCurrency.size === 0) {
      budgetDisplay = formatCurrency(0, 'USD');
    } else if (byCurrency.size === 1) {
      const [[code, total]] = [...byCurrency.entries()];
      budgetDisplay = formatCurrency(total, code);
    } else {
      const homes = new Set(budgetedTrips.map((t) => t.homeCurrency || 'USD'));
      const commonHome = homes.size === 1 ? [...homes][0] : null;
      const allConvertible = Boolean(
        commonHome && budgetedTrips.every((t) => {
          const code = t.currency || 'USD';
          return code === commonHome || (t.exchangeRate && t.exchangeRate > 0 && t.exchangeRate !== 1);
        }),
      );
      if (allConvertible && commonHome) {
        const converted = budgetedTrips.reduce((sum, t) => {
          const code = t.currency || 'USD';
          const amt = t.budget || 0;
          return sum + (code === commonHome ? amt : convertCurrency(amt, 1 / t.exchangeRate!));
        }, 0);
        budgetDisplay = `≈ ${formatCurrency(converted, commonHome)}`;
      } else {
        const entries = [...byCurrency.entries()];
        const shown = entries.slice(0, 2).map(([c, v]) => formatCurrency(v, c)).join(' · ');
        budgetDisplay = entries.length > 2 ? `${shown} +${entries.length - 2}` : shown;
      }
    }
    return { count: trips.length, upcoming, daysPlanned, budgetDisplay };
  }, [trips, today]);

  const visibleTrips = useMemo(() => {
    if (!trips) return [];
    const q = query.trim().toLowerCase();
    return trips.filter((trip) => {
      if (statusFilter !== 'all' && getTripStatus(trip, today) !== statusFilter) return false;
      if (!q) return true;
      return (
        trip.name.toLowerCase().includes(q) ||
        (trip.destination ?? '').toLowerCase().includes(q)
      );
    });
  }, [trips, query, statusFilter, today]);
  return (
    <div className="dashboard-container">
      <WelcomeOverlay />
      <header className="dashboard-header">
        <div className="dashboard-masthead">
          <p className="dashboard-kicker">
            <Sparkles size={14} aria-hidden="true" /> Travel Journal
          </p>
          <h1>My Adventures</h1>
          <p className="dashboard-subtitle">
            Plan every stop, track your budget, and carry your itinerary offline.
          </p>
        </div>
        <div className="dashboard-header-actions">
          <button type="button" className="btn-import" onClick={() => importRef.current?.click()}>
            <Upload size={15} aria-hidden="true" /> Import Trip
          </button>
          <input
            ref={importRef}
            type="file"
            accept=".json,.zip"
            onChange={handleImport}
            style={{ display: 'none' }}
          />
          <button
            type="button"
            className={`btn-new-trip${showAddForm ? ' btn-new-trip--cancel' : ''}`}
            onClick={() => setShowAddForm(!showAddForm)}
            aria-expanded={showAddForm}
            aria-controls="add-trip-form"
          >
            {showAddForm ? (<><X size={16} aria-hidden="true" /> Cancel</>) : (<><Plus size={16} aria-hidden="true" /> New Trip</>)}
          </button>
        </div>
      </header>

      {importError && <p className="form-error" role="alert">{importError}</p>}

      {showAddForm && (
        <form className="add-trip-form" id="add-trip-form" onSubmit={addTrip} aria-labelledby="add-trip-title">
          <h2 className="add-trip-title" id="add-trip-title">New trip</h2>
          <div className="form-group">
            <label htmlFor="tripName">Where are you going?</label>
            <input
              id="tripName"
              ref={nameInputRef}
              type="text"
              placeholder="e.g. Summer in Japan"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <DateRangePicker
            label="Dates"
            value={{ start: startDate, end: endDate }}
            onChange={({ start, end }) => {
              setStartDate(start);
              setEndDate(end);
              if (validationError) setValidationError('');
            }}
            describedBy={validationError ? 'date-error' : undefined}
            triggerRef={datesTriggerRef}
          />
          {validationError && <p className="form-error" id="date-error" role="alert">{validationError}</p>}
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="tripDestination">Destination</label>
              <input
                id="tripDestination"
                type="text"
                placeholder="e.g. Kyoto & Tokyo"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label htmlFor="tripBudget">Budget</label>
              <input
                id="tripBudget"
                type="number"
                min="0"
                step="any"
                placeholder="Optional"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label htmlFor="tripCurrency">Currency</label>
              <select
                id="tripCurrency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
              >
                {COMMON_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="form-group">
            <span className="cover-tone-label" id="cover-tone-label">Cover palette</span>
            <div className="cover-swatch-row" role="group" aria-labelledby="cover-tone-label">
              {COVER_TONES.map((tone) => (
                <button
                  key={tone}
                  type="button"
                  className={`cover-swatch${coverTone === tone ? ' is-selected' : ''}`}
                  style={{ background: `var(--cover-${tone})` }}
                  aria-pressed={coverTone === tone}
                  aria-label={`${tone} cover`}
                  onClick={() => setCoverTone(coverTone === tone ? '' : tone)}
                />
              ))}
            </div>
          </div>
          <button type="submit" className="btn-submit">Create Trip</button>
        </form>
      )}
      {hasTrips && stats && (
        <section className="stats-strip" aria-label="Trip statistics">
          <div className="stat-card">
            <span className="stat-value">{stats.count}</span>
            <span className="stat-label">{stats.count === 1 ? 'Trip' : 'Trips'}</span>
          </div>
          <div className="stat-card">
            <span className="stat-value">{stats.upcoming}</span>
            <span className="stat-label">Upcoming</span>
          </div>
          <div className="stat-card">
            <span className="stat-value">{stats.daysPlanned}</span>
            <span className="stat-label">Days Planned</span>
          </div>
          <div className="stat-card">
            <span className="stat-value">{stats.budgetDisplay}</span>
            <span className="stat-label">Total Budget</span>
          </div>
        </section>
      )}

      {hasTrips && (
        <search className="dashboard-toolbar">
          <div className="dashboard-search">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              aria-label="Search trips"
              placeholder="Search trips or destinations…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="dashboard-filters" role="group" aria-label="Filter trips by status">
            {(['all', 'upcoming', 'active', 'past'] as const).map((f) => (
              <button
                key={f}
                type="button"
                className={`filter-pill${statusFilter === f ? ' is-active' : ''}`}
                aria-pressed={statusFilter === f}
                onClick={() => setStatusFilter(f)}
              >
                {f === 'all' ? 'All' : f === 'upcoming' ? 'Upcoming' : f === 'active' ? 'Active' : 'Past'}
              </button>
            ))}
          </div>
        </search>
      )}

      <div className="trip-grid">
        {visibleTrips.map((trip) => {
          const tone = trip.coverTone ?? toneFromId(trip.id ?? trip.name);
          const status = getTripStatus(trip, today);
          const spent = spentByTrip?.[trip.id!] ?? 0;
          const budgetPct =
            trip.budget && trip.budget > 0 ? Math.min(100, Math.round((spent / trip.budget) * 100)) : 0;
          return (
            <article
              key={trip.id}
              className={`trip-card trip-card--${status}`}
              data-trip-id={trip.id}
              tabIndex={-1}
            >
              <div className="trip-card-cover" style={{ background: `var(--cover-${tone})` }}>
                <span className="trip-cover-pill">{STATUS_LABEL[status]}</span>
              </div>
              <Link to={`/trip/${trip.id}`} className="trip-card-link">
                <h3>{trip.name}</h3>
                {trip.destination && (
                  <p className="trip-destination">
                    <MapPin size={14} aria-hidden="true" /> {trip.destination}
                  </p>
                )}
                <p className="trip-dates">
                  <Calendar size={14} aria-hidden="true" />{' '}
                  {parseLocalDate(trip.startDate).toLocaleDateString()} — {parseLocalDate(trip.endDate).toLocaleDateString()}
                </p>
                <div className="trip-card-meta">
                  <TripDaysChip trip={trip} />
                  {activityCounts?.[trip.id!] !== undefined && (
                    <span className="trip-meta-item">{activityCounts[trip.id!]} activities</span>
                  )}
                  {trip.budget ? (
                    <span className="trip-meta-item">
                      {formatCurrency(trip.budget, trip.currency ?? 'USD')} budget
                    </span>
                  ) : null}
                </div>
                {trip.budget ? (
                  <div className="trip-spending" aria-hidden="true">
                    <div className="trip-spending-bar">
                      <div className="trip-spending-fill" style={{ width: `${budgetPct}%` }} />
                    </div>
                    <span className="trip-spending-label">
                      {formatCurrency(spent, trip.currency ?? 'USD')} spent ({budgetPct}%)
                    </span>
                  </div>
                ) : null}
              </Link>
              {trip.id && (
                <button
                  type="button"
                  className="trip-delete-btn"
                  onClick={() => setDeleteTarget(trip.id!)}
                  aria-label={`Delete ${trip.name}`}
                >
                  &times;
                </button>
              )}
            </article>
          );
        })}
        {trips?.length === 0 && (
          <div className="empty-state">
            <div className="empty-state-icon" aria-hidden="true">
              <Sparkles size={44} strokeWidth={1.5} />
            </div>
            <h2>No trips yet</h2>
            <p>Your next adventure is just a click away!</p>
            <div className="empty-state-actions">
              <button type="button" onClick={() => setShowAddForm(true)}>Create Your First Trip</button>
              <button type="button" className="btn-import" onClick={handleSampleTrip} disabled={sampleLoading}>
                {sampleLoading ? 'Loading sample…' : 'Try Sample Trip'}
              </button>
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete trip?"
        message="This will permanently delete the trip and all its activities and documents."
        confirmLabel="Delete trip"
        danger
        onConfirm={() => { if (deleteTarget) deleteTrip(deleteTarget); }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};

export default TripDashboard;
