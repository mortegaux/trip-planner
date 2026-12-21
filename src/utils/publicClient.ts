/**
 * Public share client (external-share V1).
 *
 * The public view page runs for visitors with NO account and NO configured
 * server, so this client talks to the SAME ORIGIN with a relative URL
 * (`/api/public/...`). In the deployed stack web + API share an origin; in
 * dev the vite proxy forwards /api to the local server. It deliberately does
 * not use getServerUrl(): a viewer must never have to configure anything.
 */

/** Normalized result for every public-client call: never throws. */
export type PublicResult<T> = { ok: true; data: T } | { ok: false; status?: number; message: string };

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

/** A link returned by the server when a trip is published. */
export interface PublishedPublicLink {
  token: string;
  path: string;
  createdAt: number;
  expiresAt: number | null;
  manageToken: string;
}

/** A published link remembered locally for a trip. */
export interface SavedPublicLink extends PublishedPublicLink {
  tripId: string;
}

/**
 * Fetch a public trip snapshot. Never throws: transport failures and 404s
 * come back as normalized { ok: false, message } sentences.
 */
export async function fetchPublicTrip(token: string): Promise<PublicResult<PublicTripResponse>> {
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

/**
 * Publish a trip snapshot for anonymous viewing. Never throws: network
 * errors, non-JSON bodies, and non-OK responses are normalized.
 */
export async function publishPublicTrip(input: {
  trip: { name: string; destination?: string; startDate?: string; endDate?: string };
  activities: Array<{
    title: string;
    date?: string;
    time?: string;
    location?: string;
    category?: string;
    duration?: number | null;
  }>;
  expiresInDays?: number | null;
}): Promise<PublicResult<PublishedPublicLink>> {
  let response: Response;
  try {
    response = await fetch('/api/public/trips', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(input),
    });
  } catch {
    return { ok: false, message: 'Could not publish this trip. Check your connection and try again.' };
  }

  let body: {
    link?: { token?: string; createdAt?: number; expiresAt?: number | null };
    path?: string;
    manageToken?: string;
    error?: string;
  } | null = null;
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
          : 'Could not publish this trip. Please try again.',
    };
  }

  if (!body?.link?.token || typeof body.path !== 'string' || typeof body.manageToken !== 'string') {
    return { ok: false, message: 'The server returned an unexpected response.' };
  }
  return {
    ok: true,
    data: {
      token: body.link.token,
      path: body.path,
      createdAt: typeof body.link.createdAt === 'number' ? body.link.createdAt : Date.now(),
      expiresAt: body.link.expiresAt ?? null,
      manageToken: body.manageToken,
    },
  };
}

/**
 * Revoke a published link using its manage token. Never throws.
 */
export async function revokePublicTrip(
  token: string,
  manageToken: string,
): Promise<PublicResult<{ revoked: boolean }>> {
  let response: Response;
  try {
    response = await fetch(`/api/public/trips/${encodeURIComponent(token)}`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Manage-Token': manageToken,
      },
    });
  } catch {
    return { ok: false, message: 'Could not revoke this link. Check your connection and try again.' };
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
          : 'Could not revoke this link. Please try again.',
    };
  }

  const data = body as unknown as { revoked?: boolean };
  return { ok: true, data: { revoked: data?.revoked === true } };
}

const STORAGE_KEY = 'tp_public_links_v1';

function readRegistry(): SavedPublicLink[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(
      (item): item is SavedPublicLink =>
        !!item && typeof item === 'object' && typeof (item as SavedPublicLink).token === 'string',
    );
  } catch {
    return [];
  }
}

function writeRegistry(links: SavedPublicLink[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(links));
  } catch {
    // storage full or unavailable: registry is best-effort
  }
}

/** All locally saved public links for a trip. */
export function getSavedPublicLinks(tripId: string): SavedPublicLink[] {
  return readRegistry().filter(link => link.tripId === tripId);
}

/** Save (or refresh) a public link for a trip; returns the trip's links. */
export function savePublicLink(link: SavedPublicLink): SavedPublicLink[] {
  const all = readRegistry().filter(existing => existing.token !== link.token);
  all.push(link);
  writeRegistry(all);
  return all.filter(existing => existing.tripId === link.tripId);
}

/** Remove a saved public link for a trip; returns the trip's remaining links. */
export function removeSavedPublicLink(tripId: string, token: string): SavedPublicLink[] {
  const all = readRegistry().filter(
    existing => !(existing.tripId === tripId && existing.token === token),
  );
  writeRegistry(all);
  return all.filter(existing => existing.tripId === tripId);
}