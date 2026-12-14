# Plan: production-delivery (capability-map #8)

Spec: `spec/SPEC-production-delivery.md` (approved by Mike 2026-12-14,
"go with your recs" - all 7 decisions locked).

## Locked decisions

1. Two services (web nginx + server node), one published port `127.0.0.1:8080`,
   named volume `tp_data:/app/data` (zero host-side files, no chown pitfalls).
2. `node:24-bookworm-slim` (builder carries python3/make/g++ toolchain fallback
   for better-sqlite3 ABI drift) + `nginxinc/nginx-unprivileged:stable-alpine`
   (non-root uid 101, listens 8080).
3. Secrets via env-var passthrough only (`BETTER_AUTH_SECRET` required,
   `GEMINI_API_KEY` for AI bridge, `TRUSTED_ORIGINS` optional). No secret
   values in any repo file. Portainer env tab / `.env` next to compose.
4. Healthchecks in compose: server `node -e` fetch `/health`; web busybox wget;
   `depends_on: service_healthy`.
5. CI (GitHub Actions) builds both images (no push) - the only mechanical
   verification of the Dockerfiles (no Docker daemon on the build host).
6. Update story: WAL-aware backup first; migrations auto-apply on open
   (idempotent); rollback = image + DB backup together.
7. Artifacts only this module; actual Portainer deployment is a follow-up
   needing Mike's go-ahead + Portainer access.

## Hard rules (from spec + standing rules)

- No app-code changes; the green gate (375/375 + 66/66 + lint + build) stays green.
- No real secret values in any file, doc, or script; scan written files for
  token patterns before committing. Compose YAML: no literal secrets, and
  verify on-disk bytes with a real YAML parser (redaction `***` lands as an
  alias anchor and kills the parser).
- No Unraid templates, /mnt/user paths, or Unraid-specific steps.
- One self-contained paste-able compose file (named volumes + env vars only).
- nginx `/api/` proxy MUST preserve the prefix (`proxy_pass http://server:3001;`
  with NO trailing slash) - the old config stripped it and broke every route.
- Frontend reaches the API same-origin (`/api/...`) when no server URL is
  configured (cloudConfig getServerUrl); the nginx proxy is the zero-config path.
- vite base is `/` (root) - confirmed, no base path in nginx config.

## Approach

T1 stack artifacts (Dockerfile.server, Dockerfile.web, docker-compose.yml,
nginx.conf, .dockerignore) -> T2 production smoke of the exact container CMD
(foreground script: fail-fast without secret, /health 200, 401s, signup ->
login -> sync round-trip; temp data dir + free port; delete after) ->
T3 DEPLOYMENT.md from the skill template -> T4 CI workflow -> T5 runbook +
module close. Each task = one commit = green gate where code is touched.

## Order / dependencies

T1 -> T2 (smoke needs built server) ; T3 independent (template-driven) ;
T4 after T1 (workflow references the Dockerfiles) ; T5 last (full gate + push).

## Risks / mitigations

- **better-sqlite3 ABI mismatch on node:24** -> toolchain fallback in builder
  stage; CI image-build job is the mechanical check (no local daemon).
- **Redaction corruption in written files** (writer masks secret-shaped
  content) -> assemble sensitive-looking strings from parts where possible;
  verify on-disk bytes with yaml parser + grep counts, never the echoed view.
- **nginx prefix strip (the old bug)** -> explicit comment in nginx.conf +
  smoke assertion hits `/api/...` paths through the real routing shape.
- **Portainer env-var syntax differences** -> compose uses plain `${VAR}` +
  `:?required` (standard compose v2); documented in DEPLOYMENT.md with both
  Portainer-env and `.env`-file paths.
- **CI slowness** -> single workflow, cache npm, build images without push.