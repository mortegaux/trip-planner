/**
 * better-auth configuration.
 *
 * Accounts are backed by the same SQLite database as the sync mirror, via the
 * Drizzle adapter (the only supported SQLite route in better-auth 1.7.x; there
 * is no better-auth/adapters/sqlite export). BETTER_AUTH_SECRET is REQUIRED in
 * production (fail fast, no silent default). A fixed test secret is used only
 * when NODE_ENV=test.
 *
 * Routing: better-auth routes are mounted under basePath '/api/auth' (its
 * default). The Express handler is mounted at the same prefix and better-auth
 * strips the prefix when matching, so /api/auth/sign-up/email works as-is.
 */
'use strict';

const { betterAuth } = require('better-auth');
const { drizzleAdapter } = require('better-auth/adapters/drizzle');
const { drizzle } = require('drizzle-orm/better-sqlite3');
const { getAuthSchema } = require('./authSchema');

const MIN_SECRET_LENGTH = 32;
const TEST_SECRET = 'trip-pl…test!';

/**
 * Resolve and validate the auth secret.
 * @returns {string}
 */
function resolveSecret() {
  const secret = process.env.BETTER_AUTH_SECRET;
  const isTest = process.env.NODE_ENV === 'test';

  if (secret && secret.length >= MIN_SECRET_LENGTH) return secret;

  if (isTest) return TEST_SECRET;

  if (!secret) {
    throw new Error(
      'BETTER_AUTH_SECRET is not set. Generate one with `openssl rand -base64 32` ' +
      'and set it in the environment. (Required for security.)'
    );
  }
  throw new Error(
    `BETTER_AUTH_SECRET is too short (${secret.length} chars). ` +
    `It must be at least ${MIN_SECRET_LENGTH} characters.`
  );
}

/**
 * Resolve a valid base URL (origin). better-auth throws if this is empty.
 * Uses the origin of PUBLIC_URL, falling back to localhost.
 * @returns {string}
 */
function resolveBaseURL() {
  const raw = process.env.PUBLIC_URL || process.env.BETTER_AUTH_URL;
  if (raw) {
    try {
      return new URL(raw).origin;
    } catch {
      // fall through to default
    }
  }
  return `http://localhost:${process.env.PORT || 3001}`;
}

/**
 * Build the trusted-origin allowlist from PUBLIC_URL, an optional
 * comma-separated TRUSTED_ORIGINS env, plus localhost dev origins.
 * @returns {string[]}
 */
function resolveTrustedOrigins() {
  const origins = new Set();
  const base = process.env.PUBLIC_URL || process.env.BETTER_AUTH_URL;
  if (base) {
    try {
      origins.add(new URL(base).origin);
    } catch {
      // ignore malformed
    }
  }
  // Extra origins supplied by the deployment (comma-separated).
  if (process.env.TRUSTED_ORIGINS) {
    for (const o of process.env.TRUSTED_ORIGINS.split(',')) {
      const trimmed = o.trim();
      if (trimmed) origins.add(trimmed);
    }
  }
  // Local development (Vite dev server + direct server access).
  origins.add('http://localhost:5173');
  origins.add('http://localhost:3001');
  origins.add('http://localhost:8080');
  return Array.from(origins);
}

/**
 * Create the better-auth instance.
 * @param {import('better-sqlite3').Database} db - open SQLite connection.
 * @returns {ReturnType<typeof betterAuth>}
 */
function createAuth(db) {
  const schema = getAuthSchema();
  const orm = drizzle(db, { schema });

  return betterAuth({
    database: drizzleAdapter(orm, { provider: 'sqlite', schema }),
    emailAndPassword: { enabled: true },
    secret: resolveSecret(),
    baseURL: resolveBaseURL(),
    basePath: '/api/auth',
    trustedOrigins: resolveTrustedOrigins(),
    // Sessions are stored in the DB so they survive restarts and can be
    // revoked. Cookies are httpOnly + sameSite=lax by default.
    session: {
      cookieCache: { enabled: false },
    },
  });
}

module.exports = { createAuth, resolveSecret, resolveBaseURL, resolveTrustedOrigins, MIN_SECRET_LENGTH };
