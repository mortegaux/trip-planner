/**
 * Sharing API client (shared-trips V1).
 *
 * Thin wrapper over /api/shares with the same discipline as authClient:
 * identity rides on the session cookie only, no server URL means no network,
 * and errors are normalized to human sentences across the UI boundary.
 */
import { getServerUrl } from './cloudConfig';
import type { TripRole } from '../db';

export interface ShareMember {
  id: string;
  name?: string | null;
  email: string;
  /** Absent on the owner entry (the owner has no membership row). */
  role?: 'editor' | 'viewer';
  addedAt?: number;
}

export interface ShareMembersResponse {
  owner: { id: string; name?: string | null; email: string } | null;
  members: ShareMember[];
  yourRole: TripRole;
}

export interface ShareInvite {
  code: string;
  role: 'editor' | 'viewer';
  createdAt: number;
  expiresAt: number | null;
  maxUses: number;
  uses: number;
}

export interface CreateInviteOptions {
  role: 'editor' | 'viewer';
  expiresInDays?: number;
  maxUses?: number;
}

export interface CreateInviteResponse extends ShareInvite {
  joinPath: string;
}

export interface JoinResponse {
  tripId: string;
  role: TripRole;
  joined: boolean;
}

/** A public read-only link (external-share V1). */
export interface PublicLink {
  token: string;
  tripId: string;
  createdAt: number;
  expiresAt: number | null;
  revokedAt: number | null;
}

export interface CreatePublicLinkResponse {
  link: PublicLink;
  /** App-relative path, e.g. /view/XXXX-.... */
  path: string;
}

/** Normalized outcome: never throws across the UI boundary. */
export type ShareResult<T> =
  | { ok: true; data: T }
  | { ok: false; status?: number; message: string };

function noServer(): ShareResult<never> {
  return { ok: false, message: 'No sync server configured. Add one in Settings first.' };
}

async function call<T>(path: string, init: RequestInit): Promise<ShareResult<T>> {
  const serverUrl = getServerUrl();
  if (!serverUrl) return noServer();

  let response: Response;
  try {
    response = await fetch(`${serverUrl}${path}`, {
      ...init,
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...(init.headers || {}) },
    });
  } catch {
    return { ok: false, message: 'Could not reach the sync server.' };
  }

  let body: Record<string, unknown> | null = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    if (response.status === 401) {
      return { ok: false, status: 401, message: 'Sign in to manage trip sharing.' };
    }
    const message =
      body && typeof body.error === 'string' ? body.error : `Request failed (${response.status}).`;
    return { ok: false, status: response.status, message };
  }

  return { ok: true, data: (body ?? null) as T };
}

export function listMembers(tripId: string): Promise<ShareResult<ShareMembersResponse>> {
  return call<ShareMembersResponse>(`/api/shares/trips/${encodeURIComponent(tripId)}/members`, {
    method: 'GET',
  });
}

export function listInvites(tripId: string): Promise<ShareResult<ShareInvite[]>> {
  return call<{ invites: ShareInvite[] }>(
    `/api/shares/trips/${encodeURIComponent(tripId)}/invites`,
    { method: 'GET' }
  ).then((res) =>
    // `?? []` so a malformed server envelope degrades to an empty list
    // instead of crashing the dialog (and the app) on render.
    res.ok ? { ok: true, data: res.data?.invites ?? [] } : res
  );
}

export function createInvite(
  tripId: string,
  options: CreateInviteOptions
): Promise<ShareResult<CreateInviteResponse>> {
  return call<CreateInviteResponse>(`/api/shares/trips/${encodeURIComponent(tripId)}/invites`, {
    method: 'POST',
    body: JSON.stringify(options),
  });
}

export function revokeInvite(tripId: string, code: string): Promise<ShareResult<{ revoked: boolean }>> {
  return call<{ revoked: boolean }>(
    `/api/shares/trips/${encodeURIComponent(tripId)}/invites/${encodeURIComponent(code)}`,
    { method: 'DELETE' }
  );
}

export function joinTrip(code: string): Promise<ShareResult<JoinResponse>> {
  return call<JoinResponse>('/api/shares/join', {
    method: 'POST',
    body: JSON.stringify({ code }),
  });
}

export function setMemberRole(
  tripId: string,
  userId: string,
  role: 'editor' | 'viewer'
): Promise<ShareResult<{ member: ShareMember }>> {
  return call<{ member: ShareMember }>(
    `/api/shares/trips/${encodeURIComponent(tripId)}/members/${encodeURIComponent(userId)}`,
    { method: 'PATCH', body: JSON.stringify({ role }) }
  );
}

export function removeMember(tripId: string, userId: string): Promise<ShareResult<{ removed?: boolean; left?: boolean }>> {
  return call<{ removed?: boolean; left?: boolean }>(
    `/api/shares/trips/${encodeURIComponent(tripId)}/members/${encodeURIComponent(userId)}`,
    { method: 'DELETE' }
  );
}

// ---------------------------------------------------------------------------
// Public links (external-share V1): owner-side management on the configured
// server. The public READ route is same-origin and lives in publicClient.ts.
// ---------------------------------------------------------------------------

export function createPublicLink(
  tripId: string,
  options?: { expiresInDays?: number }
): Promise<ShareResult<CreatePublicLinkResponse>> {
  return call<CreatePublicLinkResponse>(
    `/api/shares/trips/${encodeURIComponent(tripId)}/public-links`,
    { method: 'POST', body: JSON.stringify(options || {}) }
  );
}

export function listPublicLinks(tripId: string): Promise<ShareResult<PublicLink[]>> {
  return call<{ links: PublicLink[] }>(
    `/api/shares/trips/${encodeURIComponent(tripId)}/public-links`,
    { method: 'GET' }
  ).then((res) =>
    // `?? []` keeps a malformed envelope from crashing the dialog.
    res.ok ? { ok: true, data: res.data?.links ?? [] } : res
  );
}

export function revokePublicLink(token: string): Promise<ShareResult<{ revoked: boolean }>> {
  return call<{ revoked: boolean }>(
    `/api/shares/public-links/${encodeURIComponent(token)}`,
    { method: 'DELETE' }
  );
}