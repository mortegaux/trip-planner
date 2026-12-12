/**
 * Shared integration-test helpers.
 *
 * These tests exercise the REAL server (better-auth + sync + AI) against a
 * throwaway SQLite database. No mocks of the auth/session layer: identity is
 * always derived from a real session cookie, exactly as in production.
 */
'use strict';

const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');
const request = require('supertest');

const { createApp } = require('../index');

// A trusted origin used by every request in tests. It is added to the
// allowlist via TRUSTED_ORIGINS so both CORS and better-auth's origin check
// accept it (browsers always send Origin on POST; non-browser clients must too).
const TEST_ORIGIN = 'http://tripplanner.test';

/** Configure the environment before the app is constructed. */
function setupEnv() {
  process.env.NODE_ENV = 'test';
  process.env.TRUSTED_ORIGINS = TEST_ORIGIN;
  // The AI 503 test relies on the key being absent unless a test sets it.
  delete process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_MODEL;
  delete process.env.GEMINI_BASE_URL;
}

/** Create a fresh temp directory for a test database. */
function tempDbPath() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tp-test-'));
  return path.join(dir, 'test.sqlite');
}

/**
 * Build a real app wired to a throwaway database.
 * @returns {{ app, db, auth, cleanup: function }}
 */
function createTestApp() {
  setupEnv();
  const dbPath = tempDbPath();
  const { app, db, auth } = createApp({ dbPath });
  const cleanup = () => {
    try { db.close(); } catch { /* already closed */ }
    try { fs.rmSync(path.dirname(dbPath), { recursive: true, force: true }); } catch { /* noop */ }
  };
  return { app, db, auth, cleanup };
}

/** Extract the session cookie (name=value) from a signup/signin response. */
function sessionCookie(res) {
  const raw = res.headers['set-cookie'];
  if (!raw) return null;
  const first = Array.isArray(raw) ? raw[0] : raw;
  return first.split(';')[0];
}

/**
 * Sign up a user and return their session cookie + id.
 * @returns {Promise<{ cookie: string, userId: string, email: string }>}
 */
async function signUpUser(app, email = `user-${Date.now()}-${Math.floor(Math.random() * 1e6)}@test.dev`, password = 'Passw0rd!123') {
  const res = await request(app)
    .post('/api/auth/sign-up/email')
    .set('Origin', TEST_ORIGIN)
    .send({ email, password, name: 'Test User' });

  if (res.status !== 200) {
    const err = new Error(`Signup failed (${res.status}): ${JSON.stringify(res.body)}`);
    err.status = res.status;
    err.body = res.body;
    throw err;
  }

  const cookie = sessionCookie(res);
  const userId = res.body && res.body.user && res.body.user.id;
  if (!cookie) throw new Error('Signup succeeded but no session cookie was set');
  if (!userId) throw new Error('Signup succeeded but no user id in response');
  return { cookie, userId, email };
}

module.exports = { TEST_ORIGIN, setupEnv, createTestApp, signUpUser, sessionCookie, request };
