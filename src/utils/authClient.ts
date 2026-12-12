/**
 * better-auth client wrappers for the opt-in cloud layer.
 *
 * Identity comes ONLY from the server session cookie; no identity headers are
 * ever sent (the server derives the user from the session alone). The client
 * is built lazily against the configured server URL and rebuilt when that URL
 * changes, so local-only mode never touches the network.
 */
import { createAuthClient } from 'better-auth/client';
import { getServerUrl } from './cloudConfig';

export interface AuthUser {
  id: string;
  email: string;
  name?: string;
}

export interface AuthSessionData {
  user: AuthUser;
  session: Record<string, unknown>;
}

/** Normalized outcome of an auth call: never throws across the UI boundary. */
export type AuthResult<T> =
  | { ok: true; data: T }
  | { ok: false; status?: number; code?: string; message: string };

type AuthClientInstance = ReturnType<typeof createAuthClient>;

let client: AuthClientInstance | null = null;
let clientBaseURL: string | null = null;
let signedOut = false;

/** True once a session or sync call has returned 401 (session no longer valid). */
export function isSignedOut(): boolean {
  return signedOut;
}

/** Record that the session is no longer valid (called by sync on 401). */
export function markSignedOut(): void {
  signedOut = true;
}

/** Clear the signed-out flag after a successful sign-in or server change. */
export function resetSignedOut(): void {
  signedOut = false;
}

/**
 * Discard the cached client so the next call rebuilds it against the current
 * server URL (and, in tests, against the current fetch implementation -
 * better-auth binds `fetch` at client construction time).
 */
export function resetAuthClient(): void {
  client = null;
  clientBaseURL = null;
}

interface FetchErrorShape {
  status?: number;
  statusCode?: number;
  code?: string;
  message?: string;
}

function toAuthResult(response: {
  data?: unknown;
  error?: FetchErrorShape | null;
}): AuthResult<unknown> {
  if (response.error) {
    return {
      ok: false,
      status: response.error.status ?? response.error.statusCode,
      code: response.error.code,
      message: response.error.message || 'Authentication request failed.',
    };
  }
  return { ok: true, data: response.data ?? null };
}

/**
 * The better-auth client for the configured server, or null in local-only
 * mode. Rebuilt whenever the configured server URL changes.
 */
export function getAuthClient(): AuthClientInstance | null {
  const serverUrl = getServerUrl();
  if (!serverUrl) return null;
  const baseURL = `${serverUrl}/api/auth`;
  if (!client || clientBaseURL !== baseURL) {
    client = createAuthClient({
      baseURL,
      fetchOptions: { credentials: 'include' },
    });
    clientBaseURL = baseURL;
    signedOut = false;
  }
  return client;
}

/** Current session from the server; null in local-only mode or when signed out. */
export async function getSession(): Promise<AuthSessionData | null> {
  const authClient = getAuthClient();
  if (!authClient) return null;
  try {
    const res = await authClient.getSession();
    if (res.error) return null;
    // Unauthenticated servers answer 200 with { session: null, user: null }.
    const data = res.data as AuthSessionData | null;
    if (!data?.session || !data?.user) return null;
    return data;
  } catch {
    return null;
  }
}

export async function signInWithEmail(
  email: string,
  password: string,
): Promise<AuthResult<unknown>> {
  const authClient = getAuthClient();
  if (!authClient) return { ok: false, message: 'No server configured.' };
  try {
    const res = await authClient.signIn.email({ email, password });
    const result = toAuthResult(res);
    if (result.ok) resetSignedOut();
    return result;
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : 'Sign-in failed.' };
  }
}

export async function signUpWithEmail(
  email: string,
  password: string,
  name: string,
): Promise<AuthResult<unknown>> {
  const authClient = getAuthClient();
  if (!authClient) return { ok: false, message: 'No server configured.' };
  try {
    const res = await authClient.signUp.email({ email, password, name });
    const result = toAuthResult(res);
    if (result.ok) resetSignedOut();
    return result;
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : 'Sign-up failed.' };
  }
}

export async function signOut(): Promise<AuthResult<unknown>> {
  const authClient = getAuthClient();
  if (!authClient) return { ok: false, message: 'No server configured.' };
  try {
    const res = await authClient.signOut();
    const result = toAuthResult(res);
    if (result.ok) resetSignedOut();
    return result;
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : 'Sign-out failed.' };
  }
}