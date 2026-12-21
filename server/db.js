/**
 * Trip Planner server database layer.
 *
 * Opens a single better-sqlite3 connection (WAL + foreign keys) and provisions
 * the public snapshot table used by the zero-account external link feature.
 *
 * Safe-upgrade policy: existing tables are NEVER dropped. Every statement is
 * CREATE ... IF NOT EXISTS, so opening an older database file simply adds the
 * new table without touching anything that is already there.
 */
'use strict';

const path = require('node:path');
const fs = require('node:fs');
const Database = require('better-sqlite3');

const DEFAULT_DB_PATH = '/app/data/database.sqlite';

// Zero-account public snapshots: each row is one immutable, allowlisted trip
// snapshot keyed by its unguessable link token. manage_token_hash stores only
// the sha256 of the management token (never the token itself) so revocation
// can be verified without storing a reversible secret.
const PUBLIC_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS public_snapshots (
  token TEXT PRIMARY KEY,
  manage_token_hash TEXT NOT NULL,
  data TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER,
  revoked_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_public_snapshots_created ON public_snapshots(created_at);
`;

/**
 * Open (and provision) the SQLite database.
 * @param {string} [dbPath] - filesystem path; defaults to DEFAULT_DB_PATH.
 * @returns {import('better-sqlite3').Database}
 */
function openDatabase(dbPath) {
  const resolved = dbPath || process.env.DATABASE_PATH || DEFAULT_DB_PATH;
  fs.mkdirSync(path.dirname(resolved), { recursive: true });

  const db = new Database(resolved);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');

  db.exec(PUBLIC_SCHEMA_SQL);

  return db;
}

module.exports = { openDatabase, DEFAULT_DB_PATH };
