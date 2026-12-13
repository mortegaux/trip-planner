/**
 * Trip Planner server database layer.
 *
 * Opens a single better-sqlite3 connection (WAL + foreign keys) and provisions
 * every table the server needs:
 *   - better-auth tables: user, session, account, verification
 *   - trip-scoped sync mirror: trips (owner_id), activities, documents,
 *     trip_members, trip_invites, deleted_records
 *
 * Storage model (shared-trips V1): records belong to TRIPS, not users. A trip
 * has exactly one server-side copy; members read and write the same records.
 * Access is enforced by the sync/sharing routers via trips.owner_id and
 * trip_members rows - the client owns record shape, the server is the gate.
 *
 * Databases created by the previous per-user mirror version (user_id columns)
 * are migrated in-transaction on open: trips keep owner_id = old user_id,
 * child records resolve trip_id from their stored JSON, and tombstones that
 * cannot be resolved keep an empty trip_id and are still served to their
 * author (deleted_by) so other devices of the same user converge.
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

// Trip-scoped sync mirror. user_id never appears on record rows: identity is
// enforced through trips.owner_id and trip_members, never through record data.
//
// trip_members deliberately has NO foreign key on trip_id: when a trip is
// deleted its member rows must SURVIVE so deletion tombstones can still be
// delivered to former members (their next sync then purges the trip locally).
// trip_invites and the record tables do cascade with the trip.
const SYNC_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS trips (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  data TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_trips_owner ON trips(owner_id, updated_at);

CREATE TABLE IF NOT EXISTS activities (
  id TEXT NOT NULL,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  data TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (id, trip_id)
);
CREATE INDEX IF NOT EXISTS idx_activities_trip ON activities(trip_id, updated_at);

CREATE TABLE IF NOT EXISTS documents (
  id TEXT NOT NULL,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  data TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (id, trip_id)
);
CREATE INDEX IF NOT EXISTS idx_documents_trip ON documents(trip_id, updated_at);

CREATE TABLE IF NOT EXISTS trip_members (
  trip_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('editor', 'viewer')),
  added_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (trip_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_trip_members_user ON trip_members(user_id);

CREATE TABLE IF NOT EXISTS trip_invites (
  code TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('editor', 'viewer')),
  created_by TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER,
  max_uses INTEGER NOT NULL DEFAULT 1,
  uses INTEGER NOT NULL DEFAULT 0,
  revoked_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_trip_invites_trip ON trip_invites(trip_id);

CREATE TABLE IF NOT EXISTS trip_public_links (
  token TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  created_by TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER,
  revoked_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_public_links_trip ON trip_public_links(trip_id);

CREATE TABLE IF NOT EXISTS deleted_records (
  id TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  trip_id TEXT NOT NULL DEFAULT '',
  deleted_at INTEGER NOT NULL,
  deleted_by TEXT,
  PRIMARY KEY (id, entity_type, trip_id)
);
CREATE INDEX IF NOT EXISTS idx_deleted_trip ON deleted_records(trip_id, deleted_at);
`;

/** Column names of a table ([] when the table does not exist). */
function tableColumns(db, table) {
  return db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
}

/** True when the mirror still uses the legacy per-user schema. */
function isLegacyMirror(db) {
  const cols = tableColumns(db, 'trips');
  return cols.length > 0 && cols.includes('user_id');
}

/** Read a tripId out of a stored record blob, or null. */
function tripIdFromData(data) {
  try {
    const parsed = JSON.parse(data);
    return parsed && parsed.tripId != null ? String(parsed.tripId) : null;
  } catch {
    return null;
  }
}

/**
 * Migrate a legacy per-user mirror (PK id+user_id) into the trip-scoped schema.
 * Runs inside one transaction. Conflicting record ids across old users keep
 * the newest updated_at (last-write-wins), matching sync semantics.
 */
function migrateLegacyMirror(db) {
  const oldTrips = db.prepare('SELECT id, user_id, data, updated_at FROM trips').all();
  const oldActivities = db.prepare('SELECT id, user_id, data, updated_at FROM activities').all();
  const oldDocuments = db.prepare('SELECT id, user_id, data, updated_at FROM documents').all();
  const oldDeleted = db.prepare('SELECT id, user_id, entity_type, deleted_at FROM deleted_records').all();

  // Record id -> tripId, for resolving child tombstones.
  const tripIdByRecord = new Map();
  for (const a of oldActivities) tripIdByRecord.set(a.id, tripIdFromData(a.data));
  for (const d of oldDocuments) tripIdByRecord.set(d.id, tripIdFromData(d.data));

  // Only migrate rows whose owner still exists; legacy user ids without a
  // user row cannot be attributed and would abort the transaction on FK.
  const knownUsers = new Set(
    db.prepare('SELECT id FROM "user"').all().map((u) => u.id)
  );
  const ownedBy = (userId) => knownUsers.has(userId);

  const tripIds = new Set(oldTrips.filter((t) => ownedBy(t.user_id)).map((t) => t.id));
  const byUpdated = (x, y) => x.updated_at - y.updated_at;

  db.transaction(() => {
    db.exec(`
      DROP TABLE IF EXISTS deleted_records;
      DROP TABLE IF EXISTS documents;
      DROP TABLE IF EXISTS activities;
      DROP TABLE IF EXISTS trips;
    `);
    db.exec(SYNC_SCHEMA_SQL);

    const insTrip = db.prepare(`
      INSERT INTO trips (id, owner_id, data, updated_at) VALUES (?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        owner_id = excluded.owner_id,
        data = excluded.data, updated_at = excluded.updated_at
      WHERE trips.updated_at <= excluded.updated_at
    `);
    for (const t of [...oldTrips].sort(byUpdated)) {
      if (!ownedBy(t.user_id)) continue;
      insTrip.run(t.id, t.user_id, t.data, t.updated_at);
    }

    const insActivity = db.prepare(`
      INSERT INTO activities (id, trip_id, data, updated_at) VALUES (?, ?, ?, ?)
      ON CONFLICT(id, trip_id) DO UPDATE SET
        data = excluded.data, updated_at = excluded.updated_at
      WHERE activities.updated_at <= excluded.updated_at
    `);
    const insDocument = db.prepare(`
      INSERT INTO documents (id, trip_id, data, updated_at) VALUES (?, ?, ?, ?)
      ON CONFLICT(id, trip_id) DO UPDATE SET
        data = excluded.data, updated_at = excluded.updated_at
      WHERE documents.updated_at <= excluded.updated_at
    `);
    for (const row of [...oldActivities].sort(byUpdated)) {
      const tripId = tripIdFromData(row.data);
      // Orphans (no resolvable trip, or a trip that never migrated) are dropped:
      // under the trip-scoped model a record without a trip cannot be stored,
      // and the client purges such orphans locally before syncing anyway.
      if (!tripId || !tripIds.has(tripId)) continue;
      insActivity.run(row.id, tripId, row.data, row.updated_at);
    }
    for (const row of [...oldDocuments].sort(byUpdated)) {
      const tripId = tripIdFromData(row.data);
      if (!tripId || !tripIds.has(tripId)) continue;
      insDocument.run(row.id, tripId, row.data, row.updated_at);
    }

    const insDeleted = db.prepare(`
      INSERT INTO deleted_records (id, entity_type, trip_id, deleted_at, deleted_by)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(id, entity_type, trip_id) DO UPDATE SET
        deleted_at = excluded.deleted_at, deleted_by = excluded.deleted_by
      WHERE deleted_records.deleted_at <= excluded.deleted_at
    `);
    for (const d of [...oldDeleted].sort((x, y) => x.deleted_at - y.deleted_at)) {
      let tripId;
      if (d.entity_type === 'trip') {
        tripId = d.id;
      } else {
        tripId = tripIdByRecord.get(d.id);
        if (!tripId || !tripIds.has(tripId)) tripId = ''; // legacy shim: author-only delivery
      }
      insDeleted.run(d.id, d.entity_type, tripId, d.deleted_at, d.user_id);
    }
  })();
}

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
  if (isLegacyMirror(db)) {
    migrateLegacyMirror(db);
  } else {
    db.exec(SYNC_SCHEMA_SQL);
  }

  return db;
}

module.exports = { openDatabase, DEFAULT_DB_PATH, isLegacyMirror };