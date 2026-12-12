import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { setServerUrl, clearServerUrl } from '../utils/cloudConfig';
import {
  getAuthClient,
  getSession,
  signInWithEmail,
  signUpWithEmail,
  signOut,
  markSignedOut,
  resetSignedOut,
  resetAuthClient,
  isSignedOut,
} from '../utils/authClient';

interface CapturedCall {
  url: string;
  method: string;
  credentials?: string;
  headers: Headers;
  body: unknown;
}

function mockFetch(handler: (call: CapturedCall) => { status: number; body: unknown }) {
  const calls: CapturedCall[] = [];
  const mock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const headers = new Headers(
      input instanceof Request ? input.headers : init?.headers,
    );
    const method = (
      input instanceof Request ? input.method : init?.method
    ) || 'GET';
    let body: unknown = null;
    const rawBody = input instanceof Request ? await input.clone().text() : init?.body;
    if (typeof rawBody === 'string') {
      try {
        body = JSON.parse(rawBody);
      } catch {
        body = rawBody;
      }
    }
    const call: CapturedCall = {
      url,
      method,
      credentials: (init?.credentials as string) ?? (input instanceof Request ? input.credentials : undefined),
      headers,
      body,
    };
    calls.push(call);
    const { status, body: responseBody } = handler(call);
    return new Response(JSON.stringify(responseBody), {
      status,
      headers: { 'content-type': 'application/json' },
    });
  });
  vi.stubGlobal('fetch', mock);
  return calls;
}

describe('authClient', () => {
  beforeEach(() => {
    clearServerUrl();
    resetSignedOut();
    resetAuthClient();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('local-only mode', () => {
    it('has no client and makes no network calls', async () => {
      const calls = mockFetch(() => ({ status: 200, body: {} }));
      expect(getAuthClient()).toBeNull();
      expect(await getSession()).toBeNull();
      expect(calls).toHaveLength(0);
    });

    it('sign-in and sign-out report a friendly error', async () => {
      mockFetch(() => ({ status: 200, body: {} }));
      const signIn = await signInWithEmail('a@b.c', 'password123');
      expect(signIn.ok).toBe(false);
      const out = await signOut();
      expect(out.ok).toBe(false);
    });
  });

  describe('signed in with a server configured', () => {
    beforeEach(() => {
      setServerUrl('https://trip.example.com');
    });

    it('signs in via /api/auth/sign-in/email with cookies and no identity headers', async () => {
      const calls = mockFetch(() => ({
        status: 200,
        body: { token: 'tok', user: { id: 'u1', email: 'a@b.c', name: 'A' } },
      }));

      const result = await signInWithEmail('a@b.c', 'password123');

      expect(result.ok).toBe(true);
      expect(calls).toHaveLength(1);
      expect(calls[0].url).toBe('https://trip.example.com/api/auth/sign-in/email');
      expect(calls[0].method).toBe('POST');
      expect(calls[0].credentials).toBe('include');
      expect(calls[0].headers.has('x-user-id')).toBe(false);
      expect(calls[0].body).toMatchObject({ email: 'a@b.c', password: 'password123' });
    });

    it('surfaces sign-in failures with the status code', async () => {
      mockFetch(() => ({
        status: 401,
        body: { message: 'Invalid email or password.', code: 'INVALID_EMAIL_OR_PASSWORD' },
      }));

      const result = await signInWithEmail('a@b.c', 'wrongpass1');

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.status).toBe(401);
        expect(result.message).toContain('Invalid email or password.');
      }
    });

    it('signs up via /api/auth/sign-up/email', async () => {
      const calls = mockFetch(() => ({
        status: 200,
        body: { token: 'tok', user: { id: 'u2', email: 'new@b.c', name: 'N' } },
      }));

      const result = await signUpWithEmail('new@b.c', 'password123', 'N');

      expect(result.ok).toBe(true);
      expect(calls[0].url).toBe('https://trip.example.com/api/auth/sign-up/email');
      expect(calls[0].body).toMatchObject({ email: 'new@b.c', name: 'N' });
    });

    it('signs out via /api/auth/sign-out', async () => {
      const calls = mockFetch(() => ({ status: 200, body: { data: true } }));

      const result = await signOut();

      expect(result.ok).toBe(true);
      expect(calls[0].url).toBe('https://trip.example.com/api/auth/sign-out');
    });

    it('reads the session from /api/auth/get-session', async () => {
      const calls = mockFetch(() => ({
        status: 200,
        body: { session: { id: 's1', token: 'tok' }, user: { id: 'u1', email: 'a@b.c' } },
      }));

      const session = await getSession();

      expect(session?.user.id).toBe('u1');
      expect(calls[0].url).toContain('/api/auth/get-session');
    });

    it('returns null session when the server says no session', async () => {
      mockFetch(() => ({ status: 200, body: { session: null, user: null } }));
      expect(await getSession()).toBeNull();
    });

    it('rebuilds the client when the server URL changes', () => {
      const first = getAuthClient();
      setServerUrl('https://other.example.com');
      const second = getAuthClient();
      expect(first).not.toBe(second);
    });

    it('targets the configured server URL', async () => {
      const calls = mockFetch(() => ({
        status: 200,
        body: { token: 't', user: { id: 'u', email: 'e' } },
      }));
      setServerUrl('https://other.example.com');
      resetAuthClient();

      const result = await signInWithEmail('e', 'password123');

      expect(result.ok).toBe(true);
      expect(calls[0].url).toBe('https://other.example.com/api/auth/sign-in/email');
    });
  });

  describe('signed-out state flag', () => {
    it('tracks mark/reset', () => {
      expect(isSignedOut()).toBe(false);
      markSignedOut();
      expect(isSignedOut()).toBe(true);
      resetSignedOut();
      expect(isSignedOut()).toBe(false);
    });

    it('a successful sign-in clears the flag', async () => {
      setServerUrl('https://trip.example.com');
      mockFetch(() => ({ status: 200, body: { token: 't', user: { id: 'u', email: 'e' } } }));
      markSignedOut();
      await signInWithEmail('e', 'password123');
      expect(isSignedOut()).toBe(false);
    });
  });
});