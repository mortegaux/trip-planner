/**
 * ICS (RFC 5545) calendar export for trip itineraries.
 *
 * Privacy: the generated calendar NEVER includes notes, costs, or budget —
 * only titles, dates, times, locations, and categories.
 */
import { downloadBlob } from './exportJson';

export interface IcsTripInput {
  name: string;
  destination?: string;
  startDate?: string;
  endDate?: string;
}

export interface IcsActivityInput {
  id?: string;
  title: string;
  date?: string;
  time?: string;
  location?: string;
  category?: string;
  duration?: number | null;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^(\d{1,2}):(\d{2})$/;

/** RFC 5545 text escaping: backslash, semicolon, comma, newlines. */
function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n/g, '\\n')
    .replace(/\n/g, '\\n');
}

/**
 * RFC 5545 line folding: lines longer than 75 UTF-8 bytes are folded with
 * `\r\n ` (CRLF + single space continuation).
 */
function foldLine(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) {
    return line;
  }
  const parts: string[] = [];
  let current = '';
  let currentBytes = 0;
  for (const char of line) {
    const charBytes = encoder.encode(char).length;
    if (currentBytes + charBytes > 75) {
      parts.push(current);
      current = ' ' + char;
      currentBytes = encoder.encode(current).length;
    } else {
      current += char;
      currentBytes += charBytes;
    }
  }
  if (current) {
    parts.push(current);
  }
  return parts.join('\r\n');
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toCompactDate(date: string): string {
  return date.replace(/-/g, '');
}

/** Strict YYYY-MM-DD parse; returns null when invalid. */
function parseDate(date: string | undefined): { y: number; m: number; d: number } | null {
  if (!date || !DATE_RE.test(date)) {
    return null;
  }
  const y = Number(date.slice(0, 4));
  const m = Number(date.slice(5, 7));
  const d = Number(date.slice(8, 10));
  if (m < 1 || m > 12 || d < 1 || d > 31) {
    return null;
  }
  return { y, m, d };
}

/** Next calendar day after the given date, via Date.UTC rollover. */
function nextDayCompact(date: string): string {
  const parsed = parseDate(date);
  if (!parsed) {
    return '';
  }
  const next = new Date(Date.UTC(parsed.y, parsed.m - 1, parsed.d + 1));
  return `${next.getUTCFullYear()}${pad2(next.getUTCMonth() + 1)}${pad2(next.getUTCDate())}`;
}

function utcStamp(date: Date): string {
  return (
    `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}` +
    `T${pad2(date.getUTCHours())}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}Z`
  );
}

function sanitizeId(id: string | undefined): string {
  const safe = (id ?? '').replace(/[^a-zA-Z0-9@._-]/g, '');
  return safe || 'activity';
}

/**
 * Generate a complete RFC 5545 iCalendar document for a trip.
 *
 * Each dated activity becomes a VEVENT (timed when `time` parses, otherwise
 * all-day spanning [date, nextDay)). If no activity has a valid date but the
 * trip has a valid start/end range, a single all-day VEVENT covers the trip.
 */
export function generateTripICS(trip: IcsTripInput, activities: IcsActivityInput[]): string {
  const dtStamp = utcStamp(new Date());
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//trip-planner//itinerary//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(trip.name || 'Trip Itinerary')}`,
  ];

  const dated = activities.filter(a => a.date && DATE_RE.test(a.date));

  if (dated.length > 0) {
    for (let i = 0; i < dated.length; i++) {
      const activity = dated[i];
      const date = activity.date as string;
      lines.push('BEGIN:VEVENT');
      lines.push(
        activity.id
          ? `UID:${sanitizeId(activity.id)}@trip-planner.local`
          : `UID:evt-${i}-${toCompactDate(date)}@trip-planner.local`,
      );
      lines.push(`DTSTAMP:${dtStamp}`);

      const timeMatch = activity.time ? TIME_RE.exec(activity.time) : null;
      let timed = false;
      if (timeMatch) {
        const h = Number(timeMatch[1]);
        const min = Number(timeMatch[2]);
        const parsed = parseDate(date);
        if (h >= 0 && h <= 23 && min >= 0 && min <= 59 && parsed) {
          const duration =
            activity.duration != null && activity.duration > 0 ? activity.duration : 60;
          const start = new Date(Date.UTC(parsed.y, parsed.m - 1, parsed.d, h, min, 0));
          const end = new Date(start.getTime() + duration * 60 * 1000);
          const startCompact =
            `${start.getUTCFullYear()}${pad2(start.getUTCMonth() + 1)}${pad2(start.getUTCDate())}` +
            `T${pad2(start.getUTCHours())}${pad2(start.getUTCMinutes())}00`;
          const endCompact =
            `${end.getUTCFullYear()}${pad2(end.getUTCMonth() + 1)}${pad2(end.getUTCDate())}` +
            `T${pad2(end.getUTCHours())}${pad2(end.getUTCMinutes())}00`;
          lines.push(`DTSTART:${startCompact}`);
          lines.push(`DTEND:${endCompact}`);
          timed = true;
        }
      }
      if (!timed) {
        lines.push(`DTSTART;VALUE=DATE:${toCompactDate(date)}`);
        lines.push(`DTEND;VALUE=DATE:${nextDayCompact(date)}`);
      }

      lines.push(`SUMMARY:${escapeIcsText(activity.title || 'Activity')}`);
      if (activity.location) {
        lines.push(`LOCATION:${escapeIcsText(activity.location)}`);
      }
      if (activity.category) {
        lines.push(`CATEGORIES:${escapeIcsText(activity.category)}`);
      }
      lines.push('END:VEVENT');
    }
  } else {
    const start = parseDate(trip.startDate);
    const end = parseDate(trip.endDate);
    if (start && end) {
      lines.push('BEGIN:VEVENT');
      lines.push(`UID:trip-${sanitizeId(trip.name)}@trip-planner.local`);
      lines.push(`DTSTAMP:${dtStamp}`);
      lines.push(`DTSTART;VALUE=DATE:${toCompactDate(trip.startDate as string)}`);
      lines.push(`DTEND;VALUE=DATE:${nextDayCompact(trip.endDate as string)}`);
      lines.push(`SUMMARY:${escapeIcsText(trip.name || 'Trip Itinerary')}`);
      if (trip.destination) {
        lines.push(`LOCATION:${escapeIcsText(trip.destination)}`);
      }
      lines.push('END:VEVENT');
    }
  }

  lines.push('END:VCALENDAR');
  return lines.map(foldLine).join('\r\n') + '\r\n';
}

/** Slugify a trip name for the .ics filename. */
function slugify(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .trim();
  return slug || 'trip-itinerary';
}

/** Generate the ICS document and trigger a browser download. */
export function downloadTripICS(trip: IcsTripInput, activities: IcsActivityInput[]): void {
  const ics = generateTripICS(trip, activities);
  downloadBlob(
    new Blob([ics], { type: 'text/calendar;charset=utf-8' }),
    `${slugify(trip.name)}.ics`,
  );
}