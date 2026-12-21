/**
 * Plain-text itinerary formatting and share helpers.
 *
 * Privacy: formatted text and portable share payloads NEVER include notes,
 * costs, budget, or documents (cost only when explicitly opted in).
 */
import type { Trip, Activity } from '../db';
import { encodeSharePayload } from './shareLink';

/**
 * Copy text to the clipboard. Returns true on success. Falls back to a
 * readonly offscreen textarea + document.execCommand('copy') when the
 * async clipboard API is unavailable or fails.
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to the legacy path
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.top = '0';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export interface ShareTextTrip {
  name: string;
  destination?: string;
  startDate?: string;
  endDate?: string;
}

export interface ShareTextActivity {
  title: string;
  date?: string;
  time?: string;
  location?: string;
  category?: string;
  duration?: number | null;
}

/**
 * Format a trip itinerary as plain text, grouped by date (ascending,
 * 'Unscheduled' last) with activities sorted by time within each day.
 */
export function formatItineraryText(
  trip: ShareTextTrip,
  activities: ShareTextActivity[],
  shareUrl?: string,
): string {
  const lines: string[] = [trip.name];
  if (trip.destination) {
    lines.push(`Destination: ${trip.destination}`);
  }
  if (trip.startDate && trip.endDate) {
    lines.push(`Dates: ${trip.startDate} to ${trip.endDate}`);
  }
  if (shareUrl) {
    lines.push(`View itinerary: ${shareUrl}`);
  }

  const groups = new Map<string, ShareTextActivity[]>();
  for (const activity of activities) {
    const key = activity.date || 'Unscheduled';
    const bucket = groups.get(key);
    if (bucket) {
      bucket.push(activity);
    } else {
      groups.set(key, [activity]);
    }
  }

  const sortedDates = [...groups.keys()].sort((a, b) => {
    if (a === 'Unscheduled') return 1;
    if (b === 'Unscheduled') return -1;
    return a.localeCompare(b);
  });

  for (const date of sortedDates) {
    lines.push(`\n${date}`);
    const dayActivities = [...(groups.get(date) ?? [])].sort((a, b) =>
      (a.time || '').localeCompare(b.time || ''),
    );
    for (const activity of dayActivities) {
      lines.push(
        `- ${activity.time ? `${activity.time} — ` : ''}${activity.title || 'Untitled'}` +
          `${activity.location ? ` (${activity.location})` : ''}` +
          `${activity.duration ? ` [${activity.duration} min]` : ''}`,
      );
    }
  }

  return lines.join('\n');
}

/** Build a mailto: URL with the itinerary as the body (capped at 1600 chars). */
export function buildMailtoUrl(
  trip: ShareTextTrip,
  activities: ShareTextActivity[],
  shareUrl?: string,
): string {
  const subject = trip.destination
    ? `${trip.name} (${trip.destination}) — Trip Itinerary`
    : `${trip.name} — Trip Itinerary`;
  const fullBody = formatItineraryText(trip, activities, shareUrl);
  const body = fullBody.length > 1600 ? `${fullBody.slice(0, 1599)}…` : fullBody;
  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/**
 * Build a portable share URL carrying a compact trip + activity payload.
 * Costs are only included when explicitly opted in; notes are never included.
 */
export function buildPortableShareUrl(
  trip: Trip,
  activities: Activity[],
  options?: { includeCosts?: boolean },
): { url: string; tooLarge: boolean } {
  const includeCosts = options?.includeCosts === true;

  const tripPayload: Record<string, unknown> = {
    name: trip.name,
    startDate: trip.startDate,
    endDate: trip.endDate,
    ...(trip.destination ? { destination: trip.destination } : {}),
    ...(includeCosts && trip.budget != null
      ? { budget: trip.budget, currency: trip.currency }
      : {}),
  };

  const activityPayload = activities.map(activity => {
    const base: Record<string, unknown> = {
      title: activity.title,
      date: activity.date,
      time: activity.time,
      location: activity.location,
      duration: activity.duration,
      category: activity.category,
      lat: activity.lat,
      lng: activity.lng,
    };
    if (includeCosts) {
      base.cost = activity.cost;
    }
    return base;
  });

  const payload = { v: 1, t: tripPayload, a: activityPayload };
  const url = `${window.location.origin}/share/${encodeSharePayload(payload)}`;
  return { url, tooLarge: url.length > 8000 };
}