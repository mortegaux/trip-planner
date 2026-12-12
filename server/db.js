/**
 * Trip Planner server database layer.
 *
 * Opens a single better-sqlite3 connection (WAL + foreign keys) and provisions
 * every table the server needs:
 *   - better-auth tables: user, session, account, verification
 *   - sync mirror tables:  trips, activities, documents, deleted_records
 *
 * The sync mirror stores each client record as an opaque JSON blob keyed by
 * (id, user_id) with a numeric updated_at for last-write-wins ordering. The
 * client owns the record shape; the server is a stateless mirror.
 */
'use strict';

const path = require('node:path');
const fs = require('node:fs');
const Database = require('better-sqlite3');

const DEFAULT_DB_PATH = '/app/data/database.sqlite';

// better-auth's expected schema (snake_case columns, dates as INTEGER ms).
// Mirrors the Drizzle schema in authSchema.js.
const AUTH_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS "user" (
  id TEXT PRIMARY KEY,
  name TEXT,
  email TEXT NOT NULL UNIQUE,
  email_verified INTEGER NOT NULL DEFAULT 0,
  image TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS "session" (
  id TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL,
  token TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  ip_address TEXT,
  user_agent TEXT,
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_session_user ON "session"(user_id);
CREATE INDEX IF NOT EXISTS idx_session_token ON "session"(token);

CREATE TABLE IF NOT EXISTS "account" (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  access_token TEXT,
  refresh_token TEXT,
  id_token TEXT,
  access_token_expires_at INTEGER,
  refresh_token_expires_at INTEGER,
  scope TEXT,
  password TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_account_user ON "account"(user_id);

CREATE TABLE IF NOT EXISTS "verification" (
  id TEXT PRIMARY KEY,
  identifier TEXT NOT NULL,
  value TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER,
  updated_at INTEGER
);
`;

// Sync mirror tables. Records are keyed by (id, user_id): the client owns
// record ids, and two users may legitimately hold the same id. user_id is
// always derived from the authenticated session, never from client input
// (trust-fall prevention).
const SYNC_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS trips (
  id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  data TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_trips_user ON trips(user_id, updated_at);

CREATE TABLE IF NOT EXISTS activities (
  id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  data TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_activities_user ON activities(user_id, updated_at);

CREATE TABLE IF NOT EXISTS documents (
  id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  data TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_documents_user ON documents(user_id, updated_at);

CREATE TABLE IF NOT EXISTS deleted_records (
  id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL,
  deleted_at INTEGER NOT NULL,
  PRIMARY KEY (id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_deleted_user ON deleted_records(user_id, deleted_at);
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

  db.exec(AUTH_SCHEMA_SQL);
  db.exec(SYNC_SCHEMA_SQL);

  return db;
}

module.exports = { openDatabase, DEFAULT_DB_PATH };
