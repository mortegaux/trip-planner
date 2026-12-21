#!/usr/bin/env node
/**
 * Production smoke for Trip Planner's deployment artifact.
 *
 * Spawns the built server EXACTLY the way the container runs it
 * (WORKDIR server/ + `node index.js`), against a throwaway data directory
 * and an ephemeral port, and verifies the zero-account production contract
 * end to end:
 *
 *   1. boot SUCCEEDS without BETTER_AUTH_SECRET and GET /health returns
 *      200 { status: 'ok' }
 *   2. GET /api/public/trips/MALFORMED returns 404 with the canonical
 *      "This link is no longer available" shape
 *   3. POST /api/public/trips with private fields (notes, budget, cost,
 *      lat, lng) returns 201 { link: { token }, path, manageToken }
 *   4. GET /api/public/trips/:token returns 200 with the allowlisted
 *      itinerary, X-Robots-Tag: noindex, nofollow, and ZERO leaked private
 *      fields
 *   5. DELETE with a wrong X-Manage-Token returns 404
 *   6. DELETE with the real X-Manage-Token returns 200 { revoked: true },
 *      and the subsequent GET returns 404
 *
 * This does NOT build or run the Docker images (no daemon required on the
 * build host); CI builds the images separately. Run this before deploying a
 * new version: node scripts/smoke-deploy.mjs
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

async function main() {
  console.log('Trip Planner production smoke (zero-account contract)\n');

  const port = await freePort();
  const tmp = mkdtempSync(join(tmpdir(), 'tp-smoke-'));
  const proc = launch({
    DATABASE_PATH: join(tmp, 'database.sqlite'),
    PORT: String(port),
    TRUSTED_ORIGINS: SMOKE_ORIGIN,
    GEMINI_API_KEY: '',
    // NOTE: BETTER_AUTH_SECRET deliberately absent - the zero-account
    // production contract must boot without it.
  });

  let exitCode = null;
  proc.once('exit', (code) => (exitCode = code));

  try {
    // --- 1. Boots without BETTER_AUTH_SECRET; health is ok ---------------
    const health = await waitForHealth(port);
    check(
      'server boots without BETTER_AUTH_SECRET; GET /health returns 200 { status: "ok" }',
      health.status === 'ok',
      health.service ? `service=${health.service}` : undefined
    );

    // --- 2. Malformed token -> canonical 404 ------------------------------
    {
      const res = await fetch(`http://127.0.0.1:${port}/api/public/trips/MALFORMED`);
      const body = await res.json();
      check(
        'GET /api/public/trips/MALFORMED returns 404 { error: "This link is no longer available" }',
        res.status === 404 && body.error === 'This link is no longer available',
        `status=${res.status}`
      );
    }

    // --- 3. POST with private fields -> 201 with link + manageToken -------
    let token = null;
    let manageToken = null;
    {
      const res = await fetch(`http://127.0.0.1:${port}/api/public/trips`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: SMOKE_ORIGIN },
        body: JSON.stringify({
          trip: {
            name: 'Smoke Trip',
            destination: 'Lisbon, Portugal',
            startDate: '2027-04-01',
            endDate: '2027-04-03',
            notes: 'SECRET-TRIP-NOTE',
            budget: 9999,
          },
          activities: [
            {
              id: 'a1',
              title: 'Tram 28',
              date: '2027-04-02',
              time: '09:00',
              location: 'Alfama',
              category: 'Sightseeing',
              duration: 60,
              notes: 'SECRET-ACT-NOTE',
              cost: 42.5,
              lat: 38.7,
              lng: -9.1,
            },
          ],
        }),
      });
      const body = await res.json();
      token = body.link?.token ?? null;
      manageToken = body.manageToken ?? null;
      check(
        'POST /api/public/trips returns 201 { link: { token }, path, manageToken }',
        res.status === 201 && !!token && typeof body.path === 'string' && !!manageToken,
        `status=${res.status}`
      );
    }

    // --- 4. GET returns allowlisted itinerary, no private leaks -----------
    if (token) {
      const res = await fetch(
        `http://127.0.0.1:${port}/api/public/trips/${encodeURIComponent(token)}`
      );
      const text = await res.text();
      const body = JSON.parse(text);
      const robots = res.headers.get('x-robots-tag');

      check(
        'GET /api/public/trips/:token returns 200 with allowlisted itinerary',
        res.status === 200 && body.trip?.name === 'Smoke Trip' && body.days?.length === 1,
        `status=${res.status}`
      );
      check(
        'GET sets X-Robots-Tag: noindex, nofollow',
        robots === 'noindex, nofollow',
        `x-robots-tag=${robots}`
      );

      const leaks = ['SECRET', '9999', '42.5', '38.7', 'notes', 'budget', 'cost'].filter(
        (needle) => text.includes(needle)
      );
      check(
        'GET leaks ZERO private fields (SECRET, 9999, 42.5, 38.7, notes, budget, cost)',
        leaks.length === 0,
        leaks.length ? `leaked: ${leaks.join(', ')}` : 'clean'
      );

      // --- 5. DELETE with wrong manage token -> 404 ------------------------
      {
        const res = await fetch(
          `http://127.0.0.1:${port}/api/public/trips/${encodeURIComponent(token)}`,
          { method: 'DELETE', headers: { 'X-Manage-Token': 'WRONG-TOKEN' } }
        );
        check(
          'DELETE with X-Manage-Token: WRONG-TOKEN returns 404',
          res.status === 404,
          `status=${res.status}`
        );
      }

      // --- 6. DELETE with real manage token -> 200 { revoked: true } -------
      {
        const res = await fetch(
          `http://127.0.0.1:${port}/api/public/trips/${encodeURIComponent(token)}`,
          { method: 'DELETE', headers: { 'X-Manage-Token': manageToken } }
        );
        const body = await res.json();
        check(
          'DELETE with real X-Manage-Token returns 200 { revoked: true }',
          res.status === 200 && body.revoked === true,
          `status=${res.status}`
        );

        const after = await fetch(
          `http://127.0.0.1:${port}/api/public/trips/${encodeURIComponent(token)}`
        );
        check(
          'GET after revocation returns 404',
          after.status === 404,
          `status=${after.status}`
        );
      }
    } else {
      check('link token available for follow-up checks', false, 'no token from POST');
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