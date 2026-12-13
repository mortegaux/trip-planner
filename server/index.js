/**
 * Trip Planner server entrypoint.
 *
 * Wires together:
 *   - better-auth (email/password) mounted at /api/auth
 *   - sync engine (session-scoped) mounted at /api/sync
 *   - Gemini AI proxy (session-gated) mounted at /api
 *
 * Identity is always derived from the authenticated session. There is no
 * client-supplied user id anywhere in this server.
 */
'use strict';

const express = require('express');
const cors = require('cors');
const { toNodeHandler, fromNodeHeaders } = require('better-auth/node');

const { openDatabase } = require('./db');
const { createAuth, resolveTrustedOrigins } = require('./auth');
const { createSyncRouter } = require('./sync');
const { createSharingRouter } = require('./sharing');
const { createPublicRouter } = require('./publicShare');
const { createAIRouter } = require('./ai');

/**
 * Trusted-origin allowlist for CORS (shared with better-auth's origin check).
 * @returns {string[]}
 */
function corsAllowedOrigins() {
  return resolveTrustedOrigins();
}

/**
 * Create the Express app (does not listen). Exported for integration tests.
 * @param {{ dbPath?: string }} [opts]
 * @returns {{ app: import('express').Express, db: import('better-sqlite3').Database, auth: object }}
 */
function createApp(opts = {}) {
  const db = openDatabase(opts.dbPath);
  const auth = createAuth(db);

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', true);

  // CORS: reflect allowlisted origins and allow credentials (cookies).
  const allowed = corsAllowedOrigins();
  app.use(
    cors({
      origin: (origin, callback) => {
        // No origin (same-origin / curl / server-to-server): allow.
        if (!origin) return callback(null, true);
        if (allowed.includes(origin)) return callback(null, true);
        return callback(new Error('Not allowed by CORS'));
      },
      credentials: true,
    })
  );

  // Parse JSON bodies. better-call re-serializes a consumed body, so this is
  // safe to run before the better-auth handler. Limit raised for document sync.
  app.use(express.json({ limit: '50mb' }));

  // better-auth handler. basePath '/api/auth' is stripped by better-auth when
  // matching routes, so this prefix must match the better-auth basePath.
  app.all('/api/auth/*', toNodeHandler(auth));

  /** Require an authenticated session; attach the user to req.user. */
  const requireAuth = async (req, res, next) => {
    try {
      const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
      if (!session || !session.user) {
        return res.status(401).json({ error: 'Unauthorized: Authentication required' });
      }
      req.user = session.user;
      req.session = session.session;
      next();
    } catch (error) {
      console.error('Auth middleware error:', error.message);
      return res.status(401).json({ error: 'Unauthorized: Invalid or missing session' });
    }
  };

  // Sync engine (session-scoped).
  app.use('/api/sync', createSyncRouter({ db, auth }));

  // Sharing API (invites, members, join; owner-gated management).
  app.use('/api/shares', createSharingRouter({ db, requireAuth }));

  // Public read-only trip view (external-share; the link token is the
  // credential, so no session here). Mounted before the /api catch-all AI
  // router so its exact path always wins.
  app.use('/api/public', createPublicRouter({ db }));

  // AI proxy (session-gated).
  app.use('/api', createAIRouter({ requireAuth }));

  // Health check.
  app.get('/health', (req, res) => {
    res.json({ status: 'ok', service: 'trip-planner-server', version: '2.0.0' });
  });

  // Central error handler.
  app.use((err, req, res, next) => {
    if (err && err.message === 'Not allowed by CORS') {
      return res.status(403).json({ error: 'Origin not allowed' });
    }
    console.error('Unhandled error:', err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return { app, db, auth, requireAuth };
}

// Entrypoint: start the server.
if (require.main === module) {
  const port = process.env.PORT || 3001;
  const { app, db } = createApp();

  const server = app.listen(port, () => {
    console.log(`Trip Planner server running on port ${port}`);
    if (!process.env.GEMINI_API_KEY) {
      console.warn('WARNING: GEMINI_API_KEY is not set; the AI proxy will return 503.');
    }
  });

  const shutdown = (signal) => {
    console.log(`${signal} received, shutting down...`);
    server.close(() => {
      db.close();
      process.exit(0);
    });
    // Force exit if graceful shutdown hangs.
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

module.exports = { createApp, corsAllowedOrigins };
