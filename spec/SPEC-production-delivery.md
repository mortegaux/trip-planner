# SPEC: production-delivery

Module 8 of the Trip Planner v2 rearchitecture (capability-map #8). The
pre-release delivery gate: one-paste Portainer stack (web + server),
container hygiene, deployment docs, CI, and a verified production path.
Dependencies: modules 1-7 (all complete). wcag-audit (the other gate) is
complete with zero open serious/critical.

## Goal

Mike can deploy Trip Planner to his container server by pasting ONE
self-contained compose file into Portainer, setting three env vars, and
creating an NPM proxy host. Everything else (images, healthchecks, data
persistence, backups, updates, rollback) is defined, documented, and
verified - no host-side files he must hand-create, no Unraid-specific steps,
no infrastructure management beyond the paste.

## Current state

The existing deployment artifacts are stale and non-functional:

- `docker-compose.yml`: server service ONLY (no web), port 3001 published on
  `0.0.0.0`, obsolete `version: '3.8'`, no healthchecks, no networks, env
  passed inline.
- Root `Dockerfile` (frontend): node:20-alpine, `npm install` (not ci),
  nginx:stable-alpine running as root, and it copies an `nginx.conf` that is
  doubly broken: it proxies `/api/` to a service named `ai-proxy` that does
  not exist in the compose, and the trailing-slash `proxy_pass` strips the
  `/api/` prefix that every server route depends on.
- `server/Dockerfile`: node:20-alpine, `npm install --production`, runs as
  root, no healthcheck, no multi-stage (better-sqlite3 native module has no
  toolchain fallback).
- No CI, no DEPLOYMENT.md, no runbook.
- No Docker daemon on the build host - image builds cannot be verified here;
  CI must cover them (decision 5).

What works and must not be disturbed: the app itself (375/375 frontend,
66/66 server), `/health` endpoint, PORT env, graceful shutdown, fail-fast
`BETTER_AUTH_SECRET` in production (test secret only when NODE_ENV=test),
idempotent schema migration on open (CREATE TABLE IF NOT EXISTS +
in-transaction migration), TRUSTED_ORIGINS config.

## Scope

1. **Stack artifacts** (repo root): multi-stage `Dockerfile.server`,
   multi-stage `Dockerfile.web` (or renamed replacements), one self-contained
   `docker-compose.yml`, corrected `nginx.conf`.
2. **DEPLOYMENT.md** (repo): hosting requirements, two install paths (Portainer
   compose + bare compose/systemd), env table, Cloudflare -> NPM -> container
   chain, bootstrap verification curls, WAL-aware backup/restore, update
   story, rollback rule, security checklist, known gaps.
3. **CI**: GitHub Actions workflow - npm ci, frontend tests, server tests,
   lint, both builds, plus an image-build job (build, no push) for both
   Dockerfiles.
4. **Production smoke**: one foreground script that spawns the built artifact
   exactly as the container CMD does (temp data dir, free port) and asserts:
   boot fails fast without the secret; /health 200; protected routes 401
   without a session; signup -> login -> sync round-trip happy path.
5. **Runbook**: day-to-day ops note in the Obsidian vault
   (Projects/trip-planner/, local only, not pushed), linked from the project
   dashboard; DEPLOYMENT.md stays in the repo.

## Decisions needing Mike's approval

1. **Stack shape: two services, one published port.** `web` (nginx) serves the
   built SPA with SPA fallback and proxies `/api/*` -> `server:3001` preserving
   the prefix; `server` (node) is internal-only (no published port). Only
   `web` publishes, bound to `127.0.0.1:8080` - TLS terminates at NPM on the
   host. Data lives in a named volume (`tp_data:/app/data`), so there are zero
   host-side files to create and no uid/chown pitfalls. This matches the
   capability-map's "web + server" and the one-paste rule. Alternative:
   single container with Express serving statics - rejected because it
   requires new app code (static serving + SPA fallback) and diverges from the
   approved blueprint.
2. **Base images: `node:24-bookworm-slim` + `nginxinc/nginx-unprivileged:stable-alpine`.**
   Capability map pins node:24; bookworm-slim (glibc) matches better-sqlite3
   12.x prebuilds, and the builder stage carries the python3/make/g++
   toolchain fallback so ABI drift compiles instead of failing. The unprivileged
   nginx variant runs as uid 101 and listens on 8080 - real non-root per the
   capability map. Alpine/musl bases are avoided to dodge musl prebuild gaps.
3. **Secrets: env-var passthrough only.** Compose references
   `BETTER_AUTH_SECRET` (required), `GEMINI_API_KEY` (required for the AI
   bridge), `TRUSTED_ORIGINS` (optional, public-share links). In Portainer
   these are set in the stack's env section; for bare compose, a `.env` file
   next to the compose. No secret values ever appear in any repo file;
   DEPLOYMENT.md gives the `openssl rand -hex 32` generation commands.
4. **Healthchecks in compose.** Server: `node -e` fetch against `/health`
   (slim images ship no curl/wget). Web: busybox `wget` on its own port.
   `depends_on: server: condition: service_healthy` so boot order is correct
   and Portainer shows real status.
5. **CI builds the images (no push).** Since no Docker daemon exists on the
   build host, the GitHub Actions workflow builds both images on every push/PR
   (build-only, no registry). This is the only place the Dockerfiles get
   mechanically verified before Mike's Portainer build.
6. **Update story: backup-first, migrations auto-apply.** Schema migration is
   idempotent on open, so an update = WAL-aware backup (`sqlite3 db ".backup
   dest"`), redeploy/recreate stack, done. Rollback rule: previous image AND
   the DB backup from that version move together; image-only rollback against
   a migrated schema is unsupported.
7. **Deploy target: artifacts only this module.** The paste-ready stack +
   docs are the deliverable. Actually creating the Portainer stack and the
   `trip-planner.gracklenet.com` NPM proxy host is a follow-up step needing
   Mike's go-ahead and Portainer access; DEPLOYMENT.md documents the exact NPM
   config (proxy host -> web:8080, http scheme, Let's Encrypt at NPM, Cloudflare
   DNS in front).

## Success criteria

- One self-contained compose file: parses clean under a real YAML parser,
  contains no secret values and no `***` redaction artifacts (on-disk bytes
  verified), no host-path bind mounts, no Unraid paths.
- Smoke script passes every assertion against the built artifact (fail-fast
  without secret, /health 200, 401 without session, signup/login/sync
  round-trip).
- CI workflow is green on the module commit (tests + lint + builds + both
  image builds).
- DEPLOYMENT.md covers both install paths, env table, NPM/Cloudflare chain,
  bootstrap curls, WAL-aware backup/restore, update + rollback, security
  checklist, known gaps - with zero real secret values.
- Honest reporting: what was verified here (artifact smoke, YAML parse, CI)
  vs what was not (image build on this host - no daemon).

## Boundaries

- No app-code changes beyond deployment artifacts (the app is gate-green;
  deployment must not regress it).
- No real secrets in any file, doc, or script.
- No Unraid templates, /mnt/user paths, or Unraid-specific steps.
- Existing green gate stays green (375/375 + 66/66 + lint + build).

## Out of scope

- Actual deployment to Mike's Portainer server + domain (follow-up, decision 7).
- Registry publishing / image tagging strategy (no registry needed for
  Portainer build-from-compose; revisit if he wants pull-based deploys).
- Rate limiting / WAF hardening (NPM + Cloudflare handle the edge; noted as a
  known gap in DEPLOYMENT.md).
- Multi-node / HA / load balancing.