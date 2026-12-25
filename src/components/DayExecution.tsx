/**
 * Day-of execution panel (trip-execution T3). Answers "what is next now",
 * shows today's checklist with check-off, and captures quick timestamped
 * notes. All logic comes from the pure getExecutionState helper; the panel
 * only re-renders it against a clock that refreshes every 30s.
 */
import { useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import type { Activity, Trip } from '../db';
import { getExecutionState, formatQuickNoteLine, upNextBadge } from '../utils/tripExecution';
import { parseLocalDate } from '../utils/dates';
import { suggestDayOfAI } from '../utils/aiBridge';
import type { DayOfResult } from '../utils/aiBridge';
import './DayExecution.css';

const CheckIcon: React.FC = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <rect x="1.5" y="1.5" width="13" height="13" rx="3" />
    <polyline points="4.5,8.5 7,11 11.5,5.5" />
  </svg>
);

const SquareIcon: React.FC = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <rect x="1.5" y="1.5" width="13" height="13" rx="3" />
  </svg>
);

interface DayExecutionProps {
  trip: Trip;
  activities: Activity[];
  canEdit: boolean;
  onToggleComplete: (activity: Activity) => void;
  /** Receives the formatted "[HH:MM] text" line to append to notes. */
  onSaveQuickNote: (activity: Activity, line: string) => void;
}

const DayExecution: React.FC<DayExecutionProps> = ({
  trip,
  activities,
  canEdit,
  onToggleComplete,
  onSaveQuickNote,
}) => {
  // Clock for the up-next badge; refreshed on an interval (subscription
  // callback, not an effect-body setState).
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const [noteTarget, setNoteTarget] = useState<Activity | null>(null);
  const [noteText, setNoteText] = useState('');
  const dialogRef = useRef<HTMLDialogElement>(null);

  // Day-of AI suggestions (ai-intelligence T6): informational, never written to
  // the itinerary. Regenerated on demand via the header "Suggest" button.
  const [daySuggestions, setDaySuggestions] = useState<DayOfResult | null>(null);
  const [suggestLoading, setSuggestLoading] = useState(false);
  const [suggestError, setSuggestError] = useState<string | null>(null);

  // Open/close the native dialog in response to noteTarget (DOM sync, not
  // state sync). Chrome never fires `open` on showModal. The close sync below
  // listens natively on both `cancel` (Esc) and `close` (programmatic):
  // React's synthetic onClose is not reliable for them, and Esc-closed notes
  // would otherwise leave noteTarget stale.
  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    const syncClose = () => setNoteTarget(null);
    dlg.addEventListener('cancel', syncClose);
    dlg.addEventListener('close', syncClose);
    return () => {
      dlg.removeEventListener('cancel', syncClose);
      dlg.removeEventListener('close', syncClose);
    };
  }, []);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (noteTarget && !dlg.open) dlg.showModal();
    if (!noteTarget && dlg.open) dlg.close();
  }, [noteTarget]);

  const state = getExecutionState(trip, activities, now);

  const handleSaveNote = () => {
    const text = noteText.trim();
    if (!noteTarget || !text) return;
    onSaveQuickNote(noteTarget, formatQuickNoteLine(text, new Date()));
    setNoteText('');
    setNoteTarget(null);
  };

  const handleSuggest = async () => {
    setSuggestLoading(true);
    setSuggestError(null);
    try {
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const dayContext = `Day ${state.dayIndex} of ${state.totalDays}. ${state.completedCount} of ${state.totalCount} activities done today.`;
      const result = await suggestDayOfAI({ trip, activities, now: hhmm, dayContext });
      setDaySuggestions(result);
    } catch (e: unknown) {
      setSuggestError(
        e instanceof Error ? e.message : 'Something went wrong while getting suggestions.'
      );
    } finally {
      setSuggestLoading(false);
    }
  };

  if (state.phase === 'before') {
    return (
      <section className="day-execution" aria-label="Day mode">
        <p className="execution-phase-message" role="status">
          The trip starts in {state.daysUntilStart} {state.daysUntilStart === 1 ? 'day' : 'days'}
          {' '}({parseLocalDate(trip.startDate).toLocaleDateString()}). Day mode wakes up on the day itself.
        </p>
      </section>
    );
  }

  if (state.phase === 'after') {
    return (
      <section className="day-execution" aria-label="Day mode">
        <p className="execution-phase-message" role="status">
          This trip ended {state.daysSinceEnd} {state.daysSinceEnd === 1 ? 'day' : 'days'} ago.
          Day mode is for the days you are actually traveling.
        </p>
      </section>
    );
  }

  if (state.phase === 'undated') {
    return (
      <section className="day-execution" aria-label="Day mode">
        <p className="execution-phase-message" role="status">
          Add start and end dates to this trip to use day mode.
        </p>
      </section>
    );
  }

  const progressPct = state.totalCount > 0 ? Math.round((state.completedCount / state.totalCount) * 100) : 0;

  return (
    <section className="day-execution" aria-label="Day mode" data-testid="day-execution">
      <header className="execution-header">
        <div className="execution-day-line">
          <span className="execution-day-chip" data-testid="execution-day-chip">
            Day {state.dayIndex} of {state.totalDays}
          </span>
          <span className="execution-date">
            {parseLocalDate(state.todayISO!).toLocaleDateString(undefined, {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
            })}
          </span>
          <button
            className="execution-suggest-btn"
            onClick={handleSuggest}
            disabled={suggestLoading}
            aria-busy={suggestLoading}
            title="Get AI suggestions for today"
          >
            <Sparkles size={15} aria-hidden="true" />
            Suggest
          </button>
        </div>
        <div className="execution-progress">
          <span className="execution-progress-text" data-testid="execution-progress">
            {state.completedCount} of {state.totalCount} done
          </span>
          <div
            className="execution-progress-track"
            role="progressbar"
            aria-valuenow={progressPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Today's completion"
          >
            <div className="execution-progress-fill" style={{ width: `${progressPct}%` }} />
          </div>
        </div>
      </header>

      {state.upNext ? (
        <div className="up-next-card" data-testid="up-next-card">
          <span className={`up-next-badge up-next-badge--${state.upNext.status}`}>
            {upNextBadge(state.upNext)}
          </span>
          <h2 className="up-next-title">{state.upNext.activity.title}</h2>
          <p className="up-next-meta">
            {state.upNext.activity.time && <span className="up-next-time">{state.upNext.activity.time}</span>}
            {state.upNext.activity.location && <span className="up-next-location">{state.upNext.activity.location}</span>}
          </p>
          {canEdit && (
            <div className="up-next-actions">
              <button
                className="up-next-check"
                onClick={() => onToggleComplete(state.upNext!.activity)}
              >
                Check off
              </button>
              <button
                className="up-next-note"
                onClick={() => {
                  setNoteText('');
                  setNoteTarget(state.upNext!.activity);
                }}
              >
                Quick note
              </button>
            </div>
          )}
        </div>
      ) : state.totalCount > 0 ? (
        <p className="execution-phase-message execution-all-done" role="status">
          All done for today.
        </p>
      ) : (
        <p className="execution-phase-message">No activities planned for today.</p>
      )}

      {state.todayActivities.length > 0 && (
        <>
          <h3 className="execution-checklist-heading">Today's plan</h3>
          <ul className="execution-checklist">
            {state.todayActivities.map((activity) => {
              const done = activity.completedAt != null;
              return (
                <li key={activity.id} className={`execution-checklist-item ${done ? 'done' : ''}`}>
                  <button
                    className={`activity-check ${done ? 'activity-check--done' : ''}`}
                    onClick={() => onToggleComplete(activity)}
                    disabled={!canEdit}
                    aria-pressed={done}
                    aria-label={done ? `Mark "${activity.title}" not done` : `Mark "${activity.title}" done`}
                  >
                    {done ? <CheckIcon /> : <SquareIcon />}
                  </button>
                  <span className="execution-item-title">{activity.title}</span>
                  {activity.time && <span className="execution-item-time">{activity.time}</span>}
                </li>
              );
            })}
          </ul>
        </>
      )}

      {(suggestLoading || suggestError || daySuggestions) && (
        <section className="day-suggestions" aria-label="AI suggestions">
          <h3 className="execution-checklist-heading">Suggestions</h3>
          {suggestLoading && (
            <p className="execution-phase-message" role="status">
              Thinking of things to do...
            </p>
          )}
          {suggestError && (
            <p className="execution-phase-message execution-suggest-error" role="alert">
              {suggestError}
            </p>
          )}
          {daySuggestions && !suggestLoading && (
            <>
              {daySuggestions.nextUp && (
                <p className="day-sugg-nextup" role="status">
                  {daySuggestions.nextUp}
                </p>
              )}
              {daySuggestions.suggestions.length > 0 ? (
                <ul className="day-sugg-list">
                  {daySuggestions.suggestions.map((s, i) => (
                    <li key={i} className="day-sugg-item">
                      <span className="day-sugg-title">{s.title}</span>
                      {(s.time || s.location) && (
                        <span className="day-sugg-meta">
                          {[s.time, s.location].filter(Boolean).join(' - ')}
                        </span>
                      )}
                      {s.reason && <span className="day-sugg-reason">{s.reason}</span>}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="execution-phase-message">No suggestions right now.</p>
              )}
            </>
          )}
        </section>
      )}

      <dialog ref={dialogRef} className="quick-note-dialog">
        <form
          method="dialog"
          onSubmit={(e) => {
            e.preventDefault();
            handleSaveNote();
          }}
        >
          <h2>Quick note{noteTarget ? `: ${noteTarget.title}` : ''}</h2>
          <label htmlFor="quick-note-text" className="sr-only">
            Note text
          </label>
          <textarea
            id="quick-note-text"
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            rows={3}
            placeholder="What happened? Saved with a timestamp."
          />
          <div className="quick-note-actions">
            <button type="button" className="cancel-btn" onClick={() => setNoteTarget(null)}>
              Cancel
            </button>
            <button type="submit" className="btn-submit" disabled={!noteText.trim()}>
              Save note
            </button>
          </div>
        </form>
      </dialog>
    </section>
  );
};

export default DayExecution;