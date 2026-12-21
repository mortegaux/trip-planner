/**
 * Trip Planner server entrypoint.
 *
 * Wires together:
 *   - Public read-only trip snapshots (zero-account external links) at /api/public
 *   - Self-hosted Gemini AI proxy (optional, gated by GEMINI_API_KEY) at /api
 *   - Health check at /health
 */
'use strict';

const express = require('express');
const cors = require('cors');

const { openDatabase } = require('./db');
const { createPublicRouter } = require('./publicShare');
const { createAIRouter } = require('./ai');

const DEFAULT_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:4173',
  'http://localhost:8080',
  'http://127.0.0.1:5173',
];

/**
 * Trusted-origin allowlist for cross-origin CORS requests.
 * Same-origin requests (matching Host / X-Forwarded-Host) are always allowed.
 * @returns {string[]}
 */
function resolveTrustedOrigins() {
  const raw = process.env.TRUSTED_ORIGINS;
  if (!raw || typeof raw !== 'string') return [...DEFAULT_ORIGINS];
  const parsed = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return parsed.length > 0 ? parsed : [...DEFAULT_ORIGINS];
}

function corsAllowedOrigins() {
  return resolveTrustedOrigins();
}

/**
 * Create the Express app (does not listen). Exported for integration tests.
 * @param {{ dbPath?: string }} [opts]
 * @returns {{ app: import('express').Express, db: import('better-sqlite3').Database }}
 */
function createApp(opts = {}) {
  const db = openDatabase(opts.dbPath);

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', true);

  const allowed = corsAllowedOrigins();
  const allowedHeaders = ['Content-Type', 'Accept', 'X-Manage-Token'];

  app.use(
    cors((req, callback) => {
      const origin = req.header('Origin');
      if (!origin) return callback(null, { origin: true, allowedHeaders });
      if (allowed.includes(origin)) return callback(null, { origin: true, allowedHeaders });
      // Same-origin browser POST/DELETE requests carry an Origin matching Host.
      try {
        const originUrl = new URL(origin);
        const reqHost = (req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
        if (reqHost && (originUrl.host === reqHost || originUrl.hostname === reqHost)) {
          return callback(null, { origin: true, allowedHeaders });
        }
      } catch {
        // Malformed Origin -> reject below.
      }
      return callback(new Error('Not allowed by CORS'));
    })
  );

  app.use(express.json({ limit: '2mb' }));

  // Public read-only trip snapshots (/api/public/trips).
  app.use('/api/public', createPublicRouter({ db }));

  // Self-hosted AI proxy (/api/generate, /api/ai/:feature).
  app.use('/api', createAIRouter());

  app.get('/health', (req, res) => {
    res.json({ status: 'ok', service: 'trip-planner-server', version: '3.0.0' });
  });

  app.use((err, req, res, _next) => {
    if (err && err.message === 'Not allowed by CORS') {
      return res.status(403).json({ error: 'Origin not allowed' });
    }
    console.error('Unhandled error:', err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return { app, db };
}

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
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

module.exports = { createApp, corsAllowedOrigins, resolveTrustedOrigins };
