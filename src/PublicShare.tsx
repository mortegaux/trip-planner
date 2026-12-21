/**
 * PublicSharePage: the standalone read-only trip view behind an external
 * share link (/view/:token).
 *
 * Deliberately outside the app shell: no topbar, no sync, no auth prompts,
 * no install banner. Visitors need nothing but the link. The only side
 * effect is adopting the visitor's saved theme (if any) so repeat visitors
 * see familiar colors; everything else is a single same-origin GET.
 */
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CalendarPlus, ClipboardCopy, Printer, Check } from 'lucide-react';
import { fetchPublicTrip, type PublicTripResponse } from './utils/publicClient';
import { parseLocalDate } from './utils/dates';
import { THEMES } from './context/ThemeContext';
import { themeStorageKey } from './utils/themeStorage';
import { downloadTripICS } from './utils/exportIcs';
import { copyToClipboard, formatItineraryText } from './utils/shareFormat';
import './PublicShare.css';

type PageState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: PublicTripResponse };

function formatDay(date: string): string {
  if (!date) return 'Unscheduled';
  const d = parseLocalDate(date);
  if (Number.isNaN(d.getTime())) return date;
  return d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
}

function formatRange(start: string, end: string): string {
  if (!start || !end) return '';
  const s = parseLocalDate(start);
  const e = parseLocalDate(end);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return '';
  const opts: Intl.DateTimeFormatOptions = { month: 'long', day: 'numeric' };
  return `${s.toLocaleDateString(undefined, opts)} - ${e.toLocaleDateString(undefined, { ...opts, year: 'numeric' })}`;
}

const PublicSharePage: React.FC = () => {
  const { token } = useParams<{ token: string }>();
  // Lazy init (not an effect) handles the missing-token case without a
  // synchronous setState-in-effect.
  const [state, setState] = useState<PageState>(() =>
    token
      ? { status: 'loading' }
      : { status: 'error', message: 'This link is not valid.' }
  );
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;

    // Adopt the visitor's saved theme when they have used this app before.
    try {
      const stored = window.localStorage.getItem(themeStorageKey);
      if (typeof stored === 'string' && (THEMES as readonly string[]).includes(stored)) {
        document.documentElement.setAttribute('data-theme', stored);
      }
    } catch {
      // Storage unavailable (private mode): default theme applies.
    }

    if (!token) return;

    void (async () => {
      const res = await fetchPublicTrip(token);
      if (cancelled) return;
      setState(res.ok ? { status: 'ready', data: res.data } : { status: 'error', message: res.message });
    })();

    return () => {
      cancelled = true;
    };
  }, [token]);

  if (state.status === 'loading') {
    return (
      <div className="public-share-page">
        <p className="public-share-status" role="status">Loading trip...</p>
      </div>
    );
  }

  if (state.status === 'error') {
    return (
      <div className="public-share-page">
        <main className="public-share-error" aria-labelledby="public-share-error-title">
          <h1 id="public-share-error-title">Link unavailable</h1>
          <p>{state.message}</p>
          <p className="public-share-hint">
            Public links can expire or be revoked by the trip owner. Ask them
            for a fresh link if you need access.
          </p>
        </main>
      </div>
    );
  }

  const { trip, days } = state.data;
  const totalActivities = days.reduce((sum, day) => sum + day.activities.length, 0);
  const flatActivities = days.flatMap(d => d.activities);

  const handleAddToCalendar = () => {
    downloadTripICS(trip, flatActivities);
  };

  const handleCopyItinerary = async () => {
    const ok = await copyToClipboard(formatItineraryText(trip, flatActivities, window.location.href));
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="public-share-page">
      <header className="public-share-header">
        <p className="public-share-brand">Trip Planner</p>
        <h1>{trip.name}</h1>
        {trip.destination && <p className="public-share-destination">{trip.destination}</p>}
        {(trip.startDate || trip.endDate) && (
          <p className="public-share-dates">{formatRange(trip.startDate, trip.endDate)}</p>
        )}
        <div className="public-share-actions">
          <button type="button" className="public-share-action-btn" onClick={handleAddToCalendar}>
            <CalendarPlus size={15} aria-hidden="true" />
            Add to Calendar (.ics)
          </button>
          <button type="button" className="public-share-action-btn" onClick={handleCopyItinerary}>
            {copied ? <Check size={15} aria-hidden="true" /> : <ClipboardCopy size={15} aria-hidden="true" />}
            {copied ? 'Copied!' : 'Copy Itinerary'}
          </button>
          <button type="button" className="public-share-action-btn" onClick={handlePrint}>
            <Printer size={15} aria-hidden="true" />
            Print
          </button>
        </div>
      </header>

      <main className="public-share-main" aria-label={`${trip.name} itinerary`}>
        {totalActivities === 0 ? (
          <p className="public-share-status">No activities have been added to this trip yet.</p>
        ) : (
          days.map((day) => (
            <section key={day.date || 'unscheduled'} className="public-share-day" aria-labelledby={`day-${day.date || 'unscheduled'}`}>
              <h2 id={`day-${day.date || 'unscheduled'}`}>{formatDay(day.date)}</h2>
              <ul className="public-share-activities">
                {day.activities.map((activity, index) => (
                  <li key={`${day.date}-${index}`} className="public-share-activity">
                    {activity.time && <span className="public-share-time">{activity.time}</span>}
                    <span className="public-share-activity-main">
                      <span className="public-share-title">{activity.title || 'Untitled'}</span>
                      {(activity.location || activity.category) && (
                        <span className="public-share-meta">
                          {activity.location && <span>{activity.location}</span>}
                          {activity.location && activity.category && <span aria-hidden="true"> - </span>}
                          {activity.category && <span className="public-share-category">{activity.category}</span>}
                          {activity.duration != null && <span className="public-share-duration"> ({activity.duration} min)</span>}
                        </span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </main>

      <footer className="public-share-footer">
        Read-only view shared by the trip owner. No account needed.
      </footer>
    </div>
  );
};

export default PublicSharePage;