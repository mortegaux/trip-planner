# Plan: client-identity (V1)

Spec: `spec/SPEC-client-identity.md` (approved 2026-12-12)
Approach: small verified increments. Each task ends with a green gate
(`npm test` + `npm run lint` for code tasks; `npm run build` on the last).
Existing 94 frontend tests stay green at every commit; tests that encode the
old server contract are rewritten in the same commit that changes it.

## Architecture decisions (frozen for this module)

1. **Server contract is frozen** (`server/sync.js`, commit `0b3a30b`).
   Unified route: `POST {serverUrl}/api/sync` with body
   `{ lastSyncTime, push: { trips, activities, documents, deleted } }`,
   response `{ success, serverTimestamp, userId, pushed, pull }`,
   401 on bad session. No server changes allowed in this module.
2. **Identity source**: better-auth vanilla client (`better-auth/client`,
   same vetted package family as the server). No hand-rolled auth HTTP.
3. **Opt-in cloud**: `localStorage['tp-server-url']` is the only switch.
   Null = local-only mode, zero `/api/*` requests, SyncIndicator shows
   "Local only".
4. **Migration rule**: `migrateLocalIdentity(userId)` re-attributes only
   records with `userId` undefined or `default-user`. Records owned by any
   other id are never touched. Idempotent by construction (nothing left to
   migrate on a second run).
5. **Sign-out** clears the session client-side and resets the local user id
   to `default-user`; session-user records stay in Dexie but are filtered
   out of scoped queries (privacy), and return on re-sign-in.
6. **401 handling**: sync/auth 401 flips a module-level signed-out state,
   notifies subscribers once (no retry loop), UI shows "sign in required".
7. **Base path**: Vite `base` and router `basename` become `/` (GitHub Pages
   workflow removed; app targets self-hosted root).

## Module map

```
src/utils/cloudConfig.ts       NEW  server URL storage, isCloudEnabled()
src/utils/authClient.ts        NEW  better-auth client wrappers + session state
src/utils/syncEngine.ts        REWRITE transport; merge logic survives
src/db.ts                      ADD migrateLocalIdentity(userId)
src/components/AccountDialog.tsx NEW server URL config, sign in/up/out
src/components/SyncIndicator.tsx  ADD "Local only" + signed-out states
src/App.tsx                    session hydration at boot; basename '/'
vite.config.ts                 base '/'
src/utils/aiBridge.ts          friendly 401/503 errors
```

## Task sequence (each = one commit, green gate)

- **T1** `cloudConfig.ts` + unit tests (set/get/clear, trailing-slash trim).
- **T2** `authClient.ts`: createAuthClient bound to configured server URL,
  signIn/signUp/signOut/getSession wrappers, session-change subscription,
  401 -> signed-out state. Tests with mocked fetch.
- **T3** `db.ts`: `migrateLocalIdentity` + tests on real Dexie
  (fake-indexeddb): re-attributes default-user/undefined records once,
  leaves other users' records alone, second run is a no-op.
- **T4** `syncEngine.ts` rewrite: new contract, `credentials: 'include'`,
  no identity headers, local-only short-circuit, 401 handling, pull merge
  kept. Rewrite `syncEngine.test.ts` (405 lines, old contract) and touch
  `conflicts.test.ts` if the merge signature changes.
- **T5** `AccountDialog.tsx`: four states (no server / signed out / signed
  in / error), server URL form, sign in + sign up, sign out, last-sync read.
  Render tests.
- **T6** `SyncIndicator.tsx`: "Local only" state when cloud disabled,
  signed-out state, opens AccountDialog. Update `SyncIndicator.test.tsx`.
- **T7** `App.tsx` boot hydration (getSession before first render gate),
  basename `/`, vite base `/`, aiBridge friendly errors. Update smoke test.
- **T8** Full gate: `npm test`, `npm run lint`, `npm run build` all green.
  Update `HERMES_ACTIVITY.md`, commit, push.

## Risks and mitigations

- **Old tests encode dead contract** (syncEngine 405 lines): T4 rewrites
  them against the frozen contract in the same commit; no intermediate
  red state.
- **better-auth client needs a base URL at construction**: client is
  constructed lazily per configured server URL and recreated on URL change.
- **Cookie scope**: self-hosted same-origin (nginx proxies /api); cross-origin
  dev relies on server CORS allowlist (already shipped). `credentials:
  'include'` everywhere.
- **Migration vs. in-flight local records**: migration runs inside one Dexie
  transaction after sign-in succeeds, before first sync.

## Out of scope (per spec)

Sharing UI, visual redesign, OAuth, deployment stack, realtime sync.