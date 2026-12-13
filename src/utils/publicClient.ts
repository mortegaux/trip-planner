/**
 * Public share client (external-share V1).
 *
 * The public view page runs for visitors with NO account and NO configured
 * server, so this client talks to the SAME ORIGIN with a relative URL
 * (`/api/public/...`). In the deployed stack web + API share an origin; in
 * dev the vite proxy forwards /api to the local server. It deliberately does
 * not use getServerUrl(): a viewer must never have to configure anything.
 */
import type { ShareResult } from './sharesClient';

/** One allowlisted activity field set (see server/publicShare.js). */
export interface PublicActivity {
  title: string;
  time: string;
  date: string;
  location: string;
  category: string;
  duration: number | null;
}

export interface PublicTripDay {
  date: string;
  activities: PublicActivity[];
}

export interface PublicTripResponse {
  trip: {
    name: string;
    destination: string;
    startDate: string;
    endDate: string;
  };
  days: PublicTripDay[];
}

/**
 * Fetch a public trip snapshot. Never throws: transport failures and 404s
 * come back as normalized { ok: false, message } sentences.
 */
export async function fetchPublicTrip(token: string): Promise<ShareResult<PublicTripResponse>> {
  let response: Response;
  try {
    response = await fetch(`/api/public/trips/${encodeURIComponent(token)}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
  } catch {
    return { ok: false, message: 'Could not load this trip. Check your connection and try again.' };
  }

  let body: { error?: string } | null = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      message:
        body && typeof body.error === 'string'
          ? body.error
          : 'This link is no longer available.',
    };
  }

  const data = body as unknown as PublicTripResponse;
  if (!data || typeof data !== 'object' || !data.trip || !Array.isArray(data.days)) {
    return { ok: false, message: 'This link returned an unexpected response.' };
  }
  return { ok: true, data };
}