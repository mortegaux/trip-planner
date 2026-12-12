# Trip Planner v2 Rearchitecture Blueprint

Date: 2026-12-12
Branch: `rearchitect-v2`
Status: Approved by Mike ("just rearchitect the whole thing")

## Why

The Vision 2.0 cloud layer (auth, sync, AI) shipped unverified and is broken at
every integration seam:

1. Server cannot boot: `better-auth/adapters/sqlite` does not exist in
   better-auth 1.7.x (ERR_PACKAGE_PATH_NOT_EXPORTED).
2. Sync router expects a node-postgres pool (`pool.connect()`, `$1`,
   BEGIN/COMMIT) but the project uses better-sqlite3, and `index.js` passes
   the DB under the wrong key (`db` vs `pool`), so every route 503s.
3. No login UI exists; `/api/generate` requires a session, so Magic Wand
   always 401s. Sync likewise can never authenticate.
4. Client identity (localStorage `default-user`) and server identity
   (better-auth session) are disconnected systems; `x-user-id` header is
   sent by the client and ignored by the server (trust-fall antipattern).
5. AI proxy calls retired `gemini-1.5-pro`.
6. Docker stack is half-built: no frontend service, nginx proxies to a
   nonexistent `ai-proxy` host, README claims :8080.
7. Test suites pass only because they mock the broken seams in isolation.

## Principles

1. **Server-optional**: 100% of core planning works offline with zero
   configuration. Cloud (accounts, sync, AI) is opt-in via server URL.
2. **Local-owned, cloud-assisted**: IndexedDB/Dexie stays the source of
   truth; the server is a stateless mirror for recovery and multi-device.
3. **Zero-config self-hosting**: one paste-able Portainer stack, SQLite on a
   named volume, no database server, no required env vars for local use.
4. **Vetted OSS only**: better-auth (accounts), better-sqlite3 + drizzle
   (storage), Dexie (local store). No hand-rolled crypto or auth.
5. **Zero-failure delivery**: integration tests against the real wiring,
   multi-tenant isolation tests, production build + boot smoke before done.

## Target architecture

```
Browser (PWA)
  IndexedDB (Dexie, source of truth, UUID ids, tombstones, LWW)
    |  opt-in: server URL configured + signed in
    v
nginx (web container)  ---- same-origin /api/ proxy ----\
    |                                                     |
    |                                          trip-planner-server (node)
    |                                            - better-auth (drizzle + better-sqlite3)
    |                                            - sync engine (session-derived user, never headers)
    |                                            - AI proxy (Gemini, env model, key server-side)
    |                                            - SQLite on /app/data volume (WAL)
```

## Server (rewrite)

- `server/db.js`: better-sqlite3 open (DATABASE_PATH, default
  /app/data/database.sqlite), WAL, foreign_keys ON, sync table schema
  (trips, activities, documents, deleted_records; all user_id FK -> user,
  records stored as JSON blob + updated_at; client owns record shape).
- `server/auth.js`: better-auth + drizzleAdapter(provider sqlite).
  BETTER_AUTH_SECRET required (fail fast, no default secret outside tests).
  baseURL/trustedOrigins from PUBLIC_URL.
- `server/sync.js`: better-sqlite3 rewrite, transactions via db.transaction,
  identity ONLY from session (x-user-id deleted). Upserts conflict-guarded
  with `WHERE user_id = excluded.user_id` so one user can never overwrite
  another's row. Endpoints: POST /api/sync (unified), /push, /pull.
- `server/ai.js`: POST /api/generate behind requireAuth; model from
  GEMINI_MODEL env (default gemini-3.8-flash, current stable); 503
  AI_NOT_CONFIGURED when GEMINI_API_KEY absent; returns {text}.
- `server/index.js`: assembly, CORS = explicit allowlist (PUBLIC_URL +
  localhost dev) with credentials (prod is same-origin via proxy),
  /api/health, boot validation, clear warnings.
- Tests: node:test + supertest against real app + temp SQLite: signup/login
  cookie flow, push/pull round trip, cross-user isolation (including
  hostile same-id push), generate auth gate + unconfigured path.

## Client (surgical rebuild, offline core untouched)

- `src/utils/cloudConfig.ts`: server URL in localStorage, isCloudEnabled().
- `src/utils/authClient.ts`: better-auth vanilla client (credentials via
  same-origin proxy), sign in/up/out/getSession.
- `src/db.ts`: `migrateLocalIdentity(userId)` re-attributes legacy
  `default-user` records to the session user on first sign-in (guarded to
  never touch other users' records).
- `src/utils/syncEngine.ts`: runs only when cloud enabled + session exists;
  fetch with credentials; x-user-id removed; 401 surfaces as signed-out.
- `src/components/AccountDialog.tsx`: server URL config, sign in/up/out,
  sync status. Reachable from SyncIndicator; indicator shows "Local only"
  when cloud is not configured.
- `src/utils/aiBridge.ts`: server-URL aware, friendly errors
  (sign-in required / AI not configured).
- vite base + BrowserRouter basename return to `/` (self-hosted, Pages gone).
- Tests: update syncEngine tests, add cloudConfig/authClient/AccountDialog
  tests with mocked fetch.

## Deployment

- `docker-compose.yml`: one paste-able Portainer stack.
  `trip-planner-web` (nginx + built SPA, 127.0.0.1:8080, TLS at host proxy)
  + `trip-planner-server` (internal only, healthchecked, named volume).
  Env: BETTER_AUTH_SECRET (required), GEMINI_API_KEY + GEMINI_MODEL
  (optional), PUBLIC_URL.
- `server/Dockerfile`: node:24-bookworm-slim, two-stage with toolchain
  fallback for native builds, non-root user, healthcheck, DATABASE_PATH.
- Root `Dockerfile`/`nginx.conf`: SPA + /api/ proxy to trip-planner-server,
  sw.js no-cache.
- `DEPLOYMENT.md`: Portainer one-click, NPM/Cloudflare chain, env table,
  WAL-aware backup, rollback rule.
- CI: GitHub Actions (client tests+build, server tests) on node 22.

## Gates

- G1 Blueprint committed. (this commit)
- G2 Server rebuilt, integration + isolation tests green.
- G3 Client rebuilt, all tests + production build green.
- G4 Deployment artifacts, boot smoke of real server artifact.
- G5 Audit: security sweep (isolation, secrets, deps), type safety, full verify.
- G6 PR, docs (README/CLAUDE/PRD/ledger), report.
