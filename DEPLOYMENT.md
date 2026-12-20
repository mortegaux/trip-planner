# Trip Planner — Deployment Guide

Offline-first travel planning app: React SPA (Vite build, served by unprivileged
nginx) + Express API backed by better-auth sessions and a single SQLite file.
Two containers, one internal network, one loopback-published port (`8080`);
TLS terminates at NPM. Data lives in a named volume — nothing to create on the
host.

## Hosting requirements

- Node 24 runtime (the server image carries it), a persistent process, and
  writable disk for SQLite. Any small container host or VPS works; the service
  is tiny (single process, one SQLite file, static assets).
- Shared cPanel-style hosting will NOT work (no Node runtime, no long-running
  processes). A ~$5/mo VPS or any Docker host is sufficient.
- This guide assumes the standard self-hosted chain:
  **Cloudflare DNS → Nginx Proxy Manager → container port** (http scheme +
  Let's Encrypt issued at NPM).

## Path A — Portainer stack (recommended)

1. In Portainer: **Stacks → Add stack**, name it `trip-planner`.
2. Paste the contents of `docker-compose.yml` from this repo into the web
   editor (it is fully self-contained: two build contexts, a named volume,
   healthchecks — no other host-side files).
3. Set the environment variables (see table below) in the stack's env
   section. `BETTER_AUTH_SECRET` is required; generate it with:
   `openssl rand -hex 32`.
4. **Deploy the stack.** Portainer builds both images from the repo files it
   receives (or from your Git repo if you connect one). First build takes a
   few minutes (npm ci + better-sqlite3 native build).
5. Verify: the stack shows both containers healthy, then from the host:
   `curl -s http://127.0.0.1:8080/health` → `{"status":"ok",...}`.

The stack binds `127.0.0.1:8080` on loopback only — never expose the container
port directly; TLS terminates at NPM.

### Bare `docker compose` alternative

Same file, no Portainer: put a `.env` file next to `docker-compose.yml` with
the env vars (mode 600), then `docker compose up -d --build` and the same
health curl. Data persists in the named volume (find it with
`docker volume ls | grep tp_data`).

## Path B — bare runtime + systemd

For hosts without Docker. Requires Node 24 and a writable data directory.

```bash
# one-time setup
sudo useradd --system --create-home --shell /usr/sbin/nologin tripplanner
sudo -u tripplanner mkdir -p /opt/trip-planner/data
git clone <this repo> /opt/trip-planner/src
cd /opt/trip-planner/src && npm ci && npm run build      # web assets
cd server && npm ci --omit=dev                            # API
```

```ini
# /etc/systemd/system/trip-planner.service
[Unit]
Description=Trip Planner API
After=network.target

[Service]
WorkingDirectory=/opt/trip-planner/src/server
EnvironmentFile=/opt/trip-planner/.env
Environment=NODE_ENV=production
Environment=DATABASE_PATH=/opt/trip-planner/data/database.sqlite
Environment=PORT=3001
ExecStart=/usr/bin/node index.js
Restart=always
User=tripplanner
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
```

Serve the built web assets (`src/dist/`) with any static server that proxies
`/api/` to `127.0.0.1:3001` — the nginx block in `nginx.conf` (listen 8080,
`try_files` SPA fallback, `/api/` proxy_pass WITHOUT trailing slash) is the
reference. `systemctl enable --now trip-planner`.

## Environment variables

| Variable | Required | Notes |
|---|---|---|
| `BETTER_AUTH_SECRET` | yes (prod) | Generate: `openssl rand -hex 32`; min 32 chars; **boot fails fast without it** (no silent default). Loss = all sessions invalidate; users sign in again. |
| `GEMINI_API_KEY` | no | Enables the AI features (refine, packing, budget). Server boots without it; AI endpoints return a clear 503 message. |
| `TRUSTED_ORIGINS` | recommended | Public origin(s), comma-separated, e.g. `https://trip.example.com`. Used for CORS + better-auth origin checks. Set it whenever the app is reached via a domain; same-origin `/api` calls work without it, but cross-origin share links need it. |
| `APP_PORT` | no | Default `8080`. Host port published by the `web` container (docker-compose only). |
| `BIND_ADDRESS` | no | Default `127.0.0.1`. Set to `0.0.0.0` for LAN access (docker-compose only). |
| `PORT` | no | Default `3001` (internal server port; the host port published by `web` is configurable via `APP_PORT`). |
| `DATABASE_PATH` | no | Default `/app/data/database.sqlite` (the volume). Bare installs set this to their own path. |
| `NODE_ENV` | no | Set `production`. (`test` enables a fixed test-only auth secret — never in prod.) |

Never commit `.env`; it is gitignored and dockerignored.

## Reverse proxy + TLS (Cloudflare → NPM)

1. **Cloudflare**: add an A/CNAME record for the app subdomain, proxied
   (orange cloud). SSL/TLS mode: **Full** (the origin cert from NPM is valid).
2. **NPM**: Proxy Host → domain `trip.example.com` → forward to the container
   host's `127.0.0.1:8080` (the web container's published port). Scheme
   `http`, "Block common exploits" on, "Websocket Support" on (harmless here;
   the app is plain HTTP). Request buffering off is fine.
3. **SSL tab**: request a Let's Encrypt certificate (NPM handles HTTP-01 via
   port 80; Cloudflare proxied traffic still reaches it because Cloudflare
   forwards to the origin on 80/443). Force SSL on; HTTP→HTTPS redirect on.
4. Firewalls: the container host needs only 22/80/443 reachable (80 for
   NPM/Let's Encrypt, 443 for traffic). The app port 8080 stays loopback-only.

There are no provider webhooks in this app, so nothing needs to bypass access
controls. If you later put Cloudflare Access or NPM ACLs in front of the app,
keep `/api/auth/*` and `/api/public/*` reachable by real users (the app
authenticates them itself).

## First-run bootstrap

No admin seeding — accounts self-sign-up through the app UI. Bootstrap
verification:

```bash
curl -s http://127.0.0.1:8080/health          # {"status":"ok",...}
curl -s http://127.0.0.1:8080/ | head -1     # index.html (the SPA shell)
```

Then open the domain, create an account, create a trip. (Full pre-deploy
verification lives in `scripts/smoke-deploy.mjs` — see Updates.)

## Backup & restore

The database is a single SQLite file in the `tp_data` volume. The server
image has no `sqlite3` CLI, so back up through better-sqlite3 itself:

```bash
# Live-safe (WAL-aware), run inside the container:
docker compose exec server node -e "require('better-sqlite3')('/app/data/database.sqlite').backup('/app/data/backup-' + Date.now() + '.sqlite').then(() => console.log('ok'))"
docker cp <stack>_server_1:/app/data/<backup file> ./backups/   # adjust container name
```

Cold copy alternative (service stopped): `docker run --rm -v <volume>:/data -v
$(pwd)/backups:/backup alpine cp /data/database.sqlite /backup/`.

- Store copies **off-host** (cron + retention of your choice).
- Restore: stop the stack, replace `database.sqlite` in the volume (or copy
  the backup in via `docker run -v <volume>:/data ... cp`), start the stack.
- `BETTER_AUTH_SECRET` loss ⇒ all sessions invalidate; users re-sign-in. No
  data loss (sessions are in the DB, re-created on sign-in).

## Updates

1. **Backup first** (the `.backup` command above) and store it off-host.
2. Redeploy: Portainer → stack → Rebuild/recreate (or `git pull && docker
   compose up -d --build`). Schema migration is idempotent and runs on open —
   no manual migration step.
3. Verify: `curl -s http://127.0.0.1:8080/health`, then a real sign-in.
   Pre-deploy, run `node scripts/smoke-deploy.mjs` against the built artifact
   (it checks fail-fast, health, the 401 wall, and a signup→push→pull
   round-trip).
4. **Rollback rule**: previous image/code AND the pre-update DB backup move
   together. Image-only rollback against a migrated schema is unsupported.

## Security checklist

- [ ] `BETTER_AUTH_SECRET` unique, ≥32 chars, no default; `.env` mode 600
- [ ] App port loopback-only (127.0.0.1:8080); firewall 22/80/443; fail2ban on SSH
- [ ] TLS via NPM + Cloudflare (Full mode); HTTP→HTTPS redirect on
- [ ] `TRUSTED_ORIGINS` set to the real public origin(s)
- [ ] Backups stored off-host and verified restorable
- [ ] `GEMINI_API_KEY` kept server-side only (never in the web image)

## Known hardening gaps

- No application-level rate limiting on auth endpoints; rely on Cloudflare /
  NPM rate-limit rules at the edge (better-auth's own default protections
  apply). Revisit before heavy public exposure.
- Images are built from source on the host (no registry, no image signing).
  Fine for a single-operator stack; add a registry + digest pinning if the
  fleet grows.
- Backups are manual/cron-optional; no built-in rotation or off-host push.
- Single-node design: no HA, no horizontal scale (SQLite is local to the
  volume).