/**
 * Shared integration-test helpers.
 *
 * These tests exercise the REAL zero-account server (public share snapshots +
 * optional AI proxy) against a throwaway SQLite database. There is no auth
 * layer: the unguessable link token IS the credential.
 */
'use strict';

const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');
const request = require('supertest');

const { createApp } = require('../index');

// A trusted origin used by every request in tests. It is added to the
// allowlist via TRUSTED_ORIGINS so CORS accepts it (browsers always send
// Origin on POST; non-browser clients must too).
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
 * @returns {{ app, db, cleanup: function }}
 */
function createTestApp() {
  setupEnv();
  const dbPath = tempDbPath();
  const { app, db } = createApp({ dbPath });
  const cleanup = () => {
    try { db.close(); } catch { /* already closed */ }
    try { fs.rmSync(path.dirname(dbPath), { recursive: true, force: true }); } catch { /* noop */ }
  };
  return { app, db, cleanup };
}

module.exports = { TEST_ORIGIN, setupEnv, tempDbPath, createTestApp, request };
