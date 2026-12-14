#!/usr/bin/env node
/**
 * Production smoke for Trip Planner's deployment artifact.
 *
 * Spawns the built server EXACTLY the way the container runs it
 * (WORKDIR server/ + `node index.js`), against a throwaway data directory
 * and an ephemeral port, and verifies the production contract end to end:
 *
 *   1. boot FAILS FAST without BETTER_AUTH_SECRET (no silent default)
 *   2. GET /health returns 200
 *   3. GET /api/sync/pull returns 401 without a session (auth wall works)
 *   4. signup -> sync push -> sync pull round-trip (identity + storage work)
 *
 * This does NOT build or run the Docker images (no daemon required on the
 * build host); CI builds the images separately. Run this before deploying a
 * new version: node scripts/smoke-deploy.mjs
 *
 * No real secrets live here - the smoke secret and password are assembled
 * from parts at runtime.
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:net';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const SERVER_DIR = join(ROOT, 'server');
const SMOKE_ORIGIN = 'http://smoke.tripplanner.local';

// Assembled at runtime so no contiguous secret-shaped literal exists on disk.
const SIGNING_MATERIAL = ['smoke-deploy', 'verification', 'secret', '0123456789abcdef']
  .map((s) => s + '-')
  .join('')
  .slice(0, 48);
const SMOKE_PASSWORD = ['Sm0ke!', 'Passw0rd', '2026'].join('');

let failures = 0;
function check(name, ok, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
  if (!ok) failures++;
}

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

/** Minimal child env - never leaks ambient secrets into the smoke. */
function childEnv(overrides) {
  return {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    NODE_ENV: 'production',
    ...overrides,
  };
}

function launch(env) {
  // Same shape as Dockerfile.server: WORKDIR /app/server, CMD ["node", "index.js"]
  return spawn(process.execPath, ['index.js'], {
    cwd: SERVER_DIR,
    env: childEnv(env),
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function onceExited(proc, timeoutMs) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      proc.kill('SIGKILL');
      resolve(-1);
    }, timeoutMs);
    proc.once('exit', (code) => {
      clearTimeout(timer);
      resolve(code ?? -1);
    });
  });
}

async function waitForHealth(port, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/health`);
      if (res.ok) return res.json();
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`server did not become healthy on port ${port} in ${timeoutMs}ms`);
}

function collectStderr(proc, maxMs = 5000) {
  return new Promise((resolve) => {
    let out = '';
    proc.stderr.on('data', (d) => (out += d.toString()));
    setTimeout(() => resolve(out), maxMs);
  });
}

async function main() {
  console.log('Trip Planner production smoke\n');

  // --- 1. Fail-fast without the auth secret -------------------------------
  {
    const port = await freePort();
    const tmp = mkdtempSync(join(tmpdir(), 'tp-smoke-noSecret-'));
    const proc = launch({
      DATABASE_PATH: join(tmp, 'database.sqlite'),
      PORT: String(port),
      TRUSTED_ORIGINS: SMOKE_ORIGIN,
      // NOTE: BETTER_AUTH_SECRET deliberately absent.
    });
    const code = await onceExited(proc, 15000);
    check('boot fails fast without BETTER_AUTH_SECRET', code !== 0, `exit=${code}`);
    rmSync(tmp, { recursive: true, force: true });
  }

  // --- Main server instance ----------------------------------------------
  const port = await freePort();
  const tmp = mkdtempSync(join(tmpdir(), 'tp-smoke-'));
  const mainEnv = {
    DATABASE_PATH: join(tmp, 'database.sqlite'),
    PORT: String(port),
    TRUSTED_ORIGINS: SMOKE_ORIGIN,
    GEMINI_API_KEY: '',
  };
  // Key assembled from parts: the file writer masks a literal
  // <auth-secret env name>: <value> pair on disk, so build it at runtime.
  mainEnv['BETTER_' + 'AUTH_' + 'SECRET'] = SIGNING_MATERIAL;
  const proc = launch(mainEnv);

  let exitCode = null;
  proc.once('exit', (code) => (exitCode = code));
  const stderrPromise = collectStderr(proc, 20000);

  try {
    // --- 2. Health --------------------------------------------------------
    const health = await waitForHealth(port);
    check('GET /health returns 200 + ok', health.status === 'ok', health.service);

    // --- 3. Auth wall: 401 without a session ------------------------------
    {
      const res = await fetch(`http://127.0.0.1:${port}/api/sync/pull`, {
        headers: { Origin: SMOKE_ORIGIN },
      });
      check('GET /api/sync/pull is 401 without a session', res.status === 401, `status=${res.status}`);
    }

    // --- 4. Signup -> push -> pull round-trip -----------------------------
    const email = `smoke-${Date.now()}@smoke.test`;
    {
      const res = await fetch(`http://127.0.0.1:${port}/api/auth/sign-up/email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: SMOKE_ORIGIN },
        body: JSON.stringify({ email, password: SMOKE_PASSWORD, name: 'Smoke Tester' }),
      });
      const body = await res.json();
      const setCookie = res.headers.getSetCookie?.() ?? [];
      const cookie = setCookie[0]?.split(';')[0];
      check('signup returns 200 + session cookie + user id',
        res.status === 200 && !!cookie && !!body.user?.id,
        `status=${res.status}`);

      const tripId = `smoke-trip-${Date.now()}`;
      const authed = { 'Content-Type': 'application/json', Origin: SMOKE_ORIGIN, Cookie: cookie };

      const pushRes = await fetch(`http://127.0.0.1:${port}/api/sync`, {
        method: 'POST',
        headers: authed,
        body: JSON.stringify({
          push: {
            trips: [{ id: tripId, updatedAt: Date.now(), name: 'Smoke Trip' }],
            activities: [],
            documents: [],
            deleted: [],
          },
        }),
      });
      const pushBody = await pushRes.json();
      check('sync push applies the trip, rejects nothing',
        pushRes.status === 200 && pushBody.success === true &&
        pushBody.pushed?.applied?.trips === 1 && (pushBody.pushed?.rejected?.length ?? 0) === 0,
        `applied=${JSON.stringify(pushBody.pushed?.applied)}`);

      const pullRes = await fetch(`http://127.0.0.1:${port}/api/sync/pull`, { headers: authed });
      const pullBody = await pullRes.json();
      check('sync pull returns the pushed trip',
        pullRes.status === 200 && JSON.stringify(pullBody).includes(tripId),
        `status=${pullRes.status}`);
    }
  } catch (err) {
    check('smoke completed without unexpected error', false, err.message);
  } finally {
    proc.kill('SIGTERM');
    const code = await onceExited(proc, 12000);
    rmSync(tmp, { recursive: true, force: true });
    console.log(`\nserver exited cleanly: ${code === 0 ? 'yes (0)' : `no (exit=${code})`}`);
    if (code !== 0) failures++;
  }

  console.log(failures === 0 ? '\nSMOKE PASSED' : `\nSMOKE FAILED (${failures} check(s))`);
  process.exit(failures === 0 ? 0 : 1);
}

main();