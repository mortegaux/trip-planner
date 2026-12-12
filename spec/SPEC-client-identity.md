# Spec: client-identity — V1

Module: `client-identity` (see `spec/capability-map.md`, approved 2026-12-12)
Status: PROPOSED - awaiting Mike's review
Extends: blueprint gate G3 (`docs/plans/2026-12-12-rearchitecture-v2.md`)

## Objective

Connect the offline-first client to the rebuilt, integration-tested cloud
layer. A user can opt into a server, create or sign into an account, and have
their locally-planned trips sync to it; signing out returns the app to
zero-config local-only mode with no data loss.

User stories:

1. As a new user, I point the app at my server URL and create an account.
2. As a signed-in user, my trips, activities, and documents sync to the
   server and are recoverable from another device.
3. As an existing user with local trips (`default-user` records), signing in
   attributes my data to my account exactly once.
4. As a local-only user, everything keeps working offline with zero
   configuration and zero network calls.
5. As a user whose session expired, the app tells me I am signed out instead
   of crashing or silently failing.

## Tech Stack

- React 19 + Vite (existing), TypeScript strict
- `better-auth` vanilla client (`better-auth/client`) - same vetted package
  family as the server; no hand-rolled auth HTTP
- Dexie (existing) for local store; vitest + existing test harness
- No new backend work: the server contract from commit `0b3a30b` is frozen
  for this module

## Commands

- Build: `npm run build`
- Test: `npm test`
- Lint: `npm run lint`
- Dev: `npm run dev`

## Project Structure

New:

```
src/utils/cloudConfig.ts      → server URL storage, isCloudEnabled()
src/utils/authClient.ts       → better-auth client wrappers (session-aware)
src/components/AccountDialog.tsx → server URL config, sign in/up/out, sync status
```

Changed:

```
src/utils/syncEngine.ts       → rewrite transport: credentials, session identity,
                                new server contract, 401 handling
src/db.ts                     → migrateLocalIdentity(userId)
src/components/SyncIndicator.tsx → entry point to AccountDialog, "Local only" state
src/utils/aiBridge.ts         → friendly errors (sign-in required / AI not configured)
src/App.tsx                   → session hydration at boot
vite.config.ts + src/App.tsx  → base and router basename return to '/'
```

Tests live beside source in `src/__tests__/` (existing convention).

## Code Style

One pattern, repeated: small modules, exported pure-ish functions, no default
exports, errors surfaced as typed results rather than thrown across UI
boundaries.

```ts
// src/utils/cloudConfig.ts
const SERVER_URL_KEY = 'tp-server-url';

export function getServerUrl(): string | null {
  return localStorage.getItem(SERVER_URL_KEY);
}

export function setServerUrl(url: string): void {
  localStorage.setItem(SERVER_URL_KEY, url.replace(/\/+$/, ''));
}

export function isCloudEnabled(): boolean {
  return getServerUrl() !== null;
}
```

## Testing Strategy

- Vitest with the existing jsdom harness; Dexie tests use the existing
  indexeddb test setup (real Dexie, not mocks).
- `authClient` and `syncEngine`: mocked `fetch` asserting URL, method,
  headers (credentials present, NO `x-user-id`), and body shape.
- Migration: real Dexie, assert re-attribution once, other users' records
  untouched, re-run is a no-op.
- `AccountDialog`: render tests for the four states (no server, signed out,
  signed in, error).
- The existing 94 frontend tests must stay green; syncEngine tests that
  encode the old server contract are rewritten to the new one in the same
  commit that changes the engine.

## Boundaries

- Always: derive identity only from the server session; keep the app fully
  functional offline with no server configured; send `credentials: 'include'`
  on every API call; keep tests green in the same commit as behavior changes.
- Ask first: Dexie schema version bumps; adding frontend dependencies;
  removing existing UI surfaces; changing the sync payload shape beyond what
  the frozen server contract requires.
- Never: put API keys or secrets in the client or localStorage; send any
  client-supplied identity header (`x-user-id` or similar); disable server
  origin/CSRF protections; store passwords anywhere but the better-auth
  client's transport.

## Success Criteria

1. With no server URL configured: app behaves exactly as today, SyncIndicator
   shows "Local only", and zero requests are made to `/api/*`.
2. A user can set a server URL, sign up, and the session survives a page
   reload (`getSession` hydration in App boot).
3. After sign-in, `runSync()` POSTs to `{serverUrl}/api/sync` with
   `credentials: 'include'`, no `x-user-id` header, and the current server
   contract; on 200 the last-sync time is stored and the indicator updates.
4. A 401 from sync or auth flips the app to a signed-out state with a visible
   message; no crash, no retry loop.
5. `migrateLocalIdentity(userId)` re-attributes all `default-user` (and
   userId-less) records to the session user exactly once; records owned by
   other users are never touched; a second run is a no-op.
6. AI features show a friendly error when signed out or when the server
   reports AI not configured (503).
7. `npm test` fully green (existing suite plus new tests), `npm run build`
   green, `npm run lint` clean.
8. Vite `base` and router `basename` are `/` (self-hosted; the GitHub Pages
   workflow was removed in November).

## Out of Scope (Deferred)

- Multi-user membership and shared trips: `shared-trips` module (wave 2).
- Visual redesign of the account UI: `design-system` module provides the
  style tile first; this module ships functional UI only.
- OAuth / social login: email+password covers the v1 need.
- Email verification flows: better-auth supports them; no UI until asked.
- Deployment stack and Portainer one-paste: `production-delivery` module.
- Realtime/collaborative sync: manual + online-event triggered sync only.

## Open Questions

1. Confirm base `/`: the app stops being served from the GitHub Pages URL
   (`/trip-planner/`) and targets self-hosted root. The Pages workflow is
   already removed, so this should be safe, but it is user-visible.
2. Session expiry UX: on expiry, prompt to sign in again on next action
   (proposed default) vs. silent background refresh (not possible with
   session cookies without extra server config).