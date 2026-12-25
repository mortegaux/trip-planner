import React, { useEffect, useId, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { parseLocalDate } from '../utils/dates';
import './DateRangePicker.css';

/**
 * Accessible date-range picker (travel-site style).
 *
 * Replaces paired native date inputs for trip creation/edit: a trigger styled
 * like a form input opens a modal calendar where the user clicks a start day
 * then an end day. Clicking an earlier day after a start restarts the range,
 * so an end-before-start state is structurally impossible.
 *
 * Accessibility:
 *  - Native <dialog> + showModal(): focus trap and Esc-to-close come free;
 *    focus returns to the trigger on close.
 *  - Grid pattern (APG date picker dialog): role="grid", roving tabindex,
 *    arrows move by day, PageUp/PageDown by month, Home/End within the week.
 *  - Range endpoints carry aria-selected on the gridcell; today carries
 *    aria-current="date". A polite live region announces each selection step.
 *  - Day cells are >= 40px (WCAG 2.5.8); every button is type="button" so
 *    nothing inside the picker can submit the surrounding form.
 */

export interface DateRangeValue {
  /** yyyy-mm-dd, or '' when unset. */
  start: string;
  end: string;
}

interface DateRangePickerProps {
  label: string;
  value: DateRangeValue;
  onChange: (range: DateRangeValue) => void;
  /** id of an external error element to describe the trigger with. */
  describedBy?: string;
  /** Lets the parent focus the trigger (e.g. after a validation failure). */
  triggerRef?: React.MutableRefObject<HTMLButtonElement | null>;
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEKDAYS_SHORT = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

const pad = (n: number) => String(n).padStart(2, '0');
const toISO = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const todayISO = () => toISO(new Date());

/** Full accessible name for a day: "June 5, 2026". */
const fmtFull = (d: Date) => `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
/** Compact display for the trigger: "Jun 5" (year appended when needed). */
const fmtShort = (d: Date) => `${MONTHS_SHORT[d.getMonth()]} ${d.getDate()}`;

interface DayCell {
  iso: string;
  day: number;
  date: Date;
}

/** Build the week grid for a viewed month (week starts Sunday). */
function buildWeeks(year: number, month: number): (DayCell | null)[][] {
  const first = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (DayCell | null)[] = [];
  for (let i = 0; i < first.getDay(); i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    const date = new Date(year, month, d);
    cells.push({ iso: toISO(date), day: d, date });
  }
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (DayCell | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** Keep the day-of-month valid when moving across months (Jan 31 -> Feb 28). */
function clampDayToMonth(d: Date): Date {
  const daysInMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  return new Date(d.getFullYear(), d.getMonth(), Math.min(d.getDate(), daysInMonth));
}

const DateRangePicker: React.FC<DateRangePickerProps> = ({ label, value, onChange, describedBy, triggerRef }) => {
  const { start, end } = value;
  const [open, setOpen] = useState(false);
  const today = todayISO();

  const initialView = () => {
    const anchor = start ? parseLocalDate(start) : new Date();
    return { year: anchor.getFullYear(), month: anchor.getMonth() };
  };
  const [view, setView] = useState(initialView);
  const [focusISO, setFocusISO] = useState<string>(() => (start || today));
  const [announcement, setAnnouncement] = useState('');

  const dialogRef = useRef<HTMLDialogElement>(null);
  const internalTriggerRef = useRef<HTMLButtonElement>(null);
  const labelId = useId();
  const headingId = useId();
  const weeks = buildWeeks(view.year, view.month);

  // Native <dialog> lifecycle, same pattern as ConfirmDialog: state drives
  // showModal()/close(), and the close event syncs state back (Esc, Done,
  // backdrop all funnel through it).
  //
  // The sync listens NATIVELY, not via React's onClose prop: React's synthetic
  // close handling is not reliable for the native `close` event (Esc-closed
  // dialogs left state stale and the trigger could never reopen). We hook both
  // `cancel` (fires on Esc) and `close` (fires on programmatic close): some
  // environments fire one without the other, and setOpen(false) twice is a
  // harmless bail-out. A stale `open=true` makes showModal() unreachable, so
  // this is load-bearing.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const syncClose = () => setOpen(false);
    dialog.addEventListener('cancel', syncClose);
    dialog.addEventListener('close', syncClose);
    return () => {
      dialog.removeEventListener('cancel', syncClose);
      dialog.removeEventListener('close', syncClose);
    };
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Keep the roving focus target on a rendered day.
  useEffect(() => {
    if (!open) return;
    const grid = dialogRef.current?.querySelector('.drp-gridwrap');
    if (!grid) return;
    let target = grid.querySelector<HTMLButtonElement>(`[data-iso="${focusISO}"]`);
    if (!target) {
      const day = pad(Number(focusISO.slice(8, 10)));
      target = grid.querySelector<HTMLButtonElement>(`[data-iso="${view.year}-${pad(view.month + 1)}-${day}"]`);
    }
    target?.focus();
  }, [open, focusISO, view.year, view.month]);

  const openDialog = () => {
    const anchor = start ? parseLocalDate(start) : new Date();
    setView({ year: anchor.getFullYear(), month: anchor.getMonth() });
    setFocusISO(start || today);
    setAnnouncement(start && end
      ? `Current dates: ${fmtFull(anchor)} to ${fmtFull(parseLocalDate(end))}. Choose a start day to begin a new range.`
      : 'Choose a start day. Use arrow keys to move between days.');
    setOpen(true);
  };

  const closeDialog = () => {
    setOpen(false);
  };

  const selectDay = (iso: string) => {
    if (!start || (start && end)) {
      // New range (or restarting after a completed/partial one).
      onChange({ start: iso, end: '' });
      setFocusISO(iso);
      setAnnouncement(`Start date set to ${fmtFull(parseLocalDate(iso))}. Now choose an end date.`);
      return;
    }
    if (iso < start) {
      // Clicked before the start: restart instead of rejecting.
      onChange({ start: iso, end: '' });
      setFocusISO(iso);
      setAnnouncement(`Start date moved to ${fmtFull(parseLocalDate(iso))}. Now choose an end date.`);
      return;
    }
    onChange({ start, end: iso });
    setFocusISO(iso);
    setAnnouncement(iso === start
      ? `Single-day trip set: ${fmtFull(parseLocalDate(iso))}.`
      : `Trip dates set: ${fmtFull(parseLocalDate(start))} to ${fmtFull(parseLocalDate(iso))}.`);
  };

  const handleClear = () => {
    onChange({ start: '', end: '' });
    setAnnouncement('Dates cleared.');
  };

  const handleGridKeyDown = (e: React.KeyboardEvent) => {
    const focusDate = parseLocalDate(focusISO);
    let next: Date | null = null;
    switch (e.key) {
      case 'ArrowRight': next = addDays(focusDate, 1); break;
      case 'ArrowLeft': next = addDays(focusDate, -1); break;
      case 'ArrowDown': next = addDays(focusDate, 7); break;
      case 'ArrowUp': next = addDays(focusDate, -7); break;
      case 'Home': next = addDays(focusDate, -focusDate.getDay()); break;
      case 'End': next = addDays(focusDate, 6 - focusDate.getDay()); break;
      case 'PageUp': next = clampDayToMonth(addMonthsSafe(focusDate, -1)); break;
      case 'PageDown': next = clampDayToMonth(addMonthsSafe(focusDate, 1)); break;
      default: return;
    }
    e.preventDefault();
    const nextISO = toISO(next);
    setFocusISO(nextISO);
    if (next.getMonth() !== view.month || next.getFullYear() !== view.year) {
      setView({ year: next.getFullYear(), month: next.getMonth() });
    }
  };

  function addMonthsSafe(d: Date, n: number): Date {
    return new Date(d.getFullYear(), d.getMonth() + n, d.getDate());
  }

  // ---- Trigger display ----
  const startD = start ? parseLocalDate(start) : null;
  const endD = end ? parseLocalDate(end) : null;
  let displayText = 'Add dates';
  if (startD && endD) {
    const sameYear = startD.getFullYear() === endD.getFullYear();
    displayText = sameYear
      ? `${fmtShort(startD)} – ${fmtShort(endD)}, ${endD.getFullYear()}`
      : `${fmtShort(startD)}, ${startD.getFullYear()} – ${fmtShort(endD)}, ${endD.getFullYear()}`;
  } else if (startD) {
    displayText = `${fmtShort(startD)}, ${startD.getFullYear()}`;
  }

  return (
    <div className="drp">
      <span className="drp-label" id={labelId}>{label}</span>
      <button
        type="button"
        ref={(el) => {
          internalTriggerRef.current = el;
          if (triggerRef) triggerRef.current = el;
        }}
        className="drp-trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-labelledby={labelId}
        aria-describedby={describedBy}
        onClick={openDialog}
      >
        <Calendar size={16} aria-hidden="true" />
        <span className={start ? 'drp-value' : 'drp-value drp-value--empty'}>{displayText}</span>
      </button>

      <span className="drp-sr-only" role="status" aria-live="polite">{announcement}</span>

      <dialog
        ref={dialogRef}
        className="drp-dialog"
        aria-labelledby={headingId}
        onClick={(e) => {
          // Click on the backdrop (the dialog element itself) closes.
          if (e.target === dialogRef.current) closeDialog();
        }}
      >
        <div className="drp-calendar">
          <h2 className="drp-heading" id={headingId}>{label}</h2>

          <div className="drp-head">
            <button
              type="button"
              className="drp-nav"
              aria-label="Previous month"
              onClick={() => setView((v) => (v.month === 0 ? { year: v.year - 1, month: 11 } : { year: v.year, month: v.month - 1 }))}
            >
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
            <span className="drp-month" aria-live="polite">
              {MONTHS[view.month]} {view.year}
            </span>
            <button
              type="button"
              className="drp-nav"
              aria-label="Next month"
              onClick={() => setView((v) => (v.month === 11 ? { year: v.year + 1, month: 0 } : { year: v.year, month: v.month + 1 }))}
            >
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </div>

          <div
            className="drp-gridwrap"
            role="grid"
            aria-labelledby={headingId}
            onKeyDown={handleGridKeyDown}
          >
            <div className="drp-row" role="row">
              {WEEKDAYS.map((wd, i) => (
                <span className="drp-weekday" role="columnheader" key={wd} aria-label={wd}>
                  {WEEKDAYS_SHORT[i]}
                </span>
              ))}
            </div>
            {weeks.map((week, wi) => (
              <div className="drp-row" role="row" key={`${view.year}-${view.month}-w${wi}`}>
                {week.map((cell, ci) => {
                  if (!cell) return <span className="drp-cell drp-cell--blank" role="gridcell" key={`b-${wi}-${ci}`} />;
                  const isStart = cell.iso === start;
                  const isEnd = cell.iso === end;
                  const inRange = Boolean(start && end && cell.iso > start && cell.iso < end);
                  const isToday = cell.iso === today;
                  const cellClasses = [
                    'drp-cell',
                    isStart ? 'is-start' : '',
                    isEnd ? 'is-end' : '',
                    inRange ? 'is-in-range' : '',
                  ].filter(Boolean).join(' ');
                  return (
                    <span
                      className={cellClasses}
                      role="gridcell"
                      key={cell.iso}
                      aria-selected={isStart || isEnd || undefined}
                    >
                      <button
                        type="button"
                        data-iso={cell.iso}
                        tabIndex={cell.iso === focusISO ? 0 : -1}
                        className={`drp-day${isToday ? ' is-today' : ''}`}
                        aria-label={isToday ? `${fmtFull(cell.date)}, today` : fmtFull(cell.date)}
                        aria-current={isToday ? 'date' : undefined}
                        onFocus={() => setFocusISO(cell.iso)}
                        onClick={() => selectDay(cell.iso)}
                      >
                        {cell.day}
                      </button>
                    </span>
                  );
                })}
              </div>
            ))}
          </div>

          <div className="drp-foot">
            <button type="button" className="drp-clear" onClick={handleClear}>
              Clear dates
            </button>
            <button type="button" className="drp-done" onClick={closeDialog}>
              Done
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
};

export default DateRangePicker;