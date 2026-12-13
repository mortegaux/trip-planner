/**
 * Migration tests: a hand-built legacy per-user mirror (PK id+user_id) must
 * upgrade in-place to the trip-scoped schema when openDatabase() runs, with
 * LWW collision handling, trip_id resolution from stored JSON, orphan drops,
 * and tombstone resolution. Idempotent on re-open.
 */
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');
const Database = require('better-sqlite3');

const { openDatabase, isLegacyMirror } = require('../db');

const T0 = 1700000000000;

const LEGACY_MIRROR_SQL = `
CREATE TABLE trips (
  id TEXT NOT NULL, user_id TEXT NOT NULL, data TEXT NOT NULL, updated_at INTEGER NOT NULL,
  PRIMARY KEY (id, user_id)
);
CREATE TABLE activities (
  id TEXT NOT NULL, user_id TEXT NOT NULL, data TEXT NOT NULL, updated_at INTEGER NOT NULL,
  PRIMARY KEY (id, user_id)
);
CREATE TABLE documents (
  id TEXT NOT NULL, user_id TEXT NOT NULL, data TEXT NOT NULL, updated_at INTEGER NOT NULL,
  PRIMARY KEY (id, user_id)
);
CREATE TABLE deleted_records (
  id TEXT NOT NULL, user_id TEXT NOT NULL, entity_type TEXT NOT NULL, deleted_at INTEGER NOT NULL,
  PRIMARY KEY (id, user_id)
);
`;

const AUTH_MIN_SQL = `
CREATE TABLE "user" (
  id TEXT PRIMARY KEY, name TEXT, email TEXT NOT NULL UNIQUE,
  email_verified INTEGER NOT NULL DEFAULT 0, image TEXT,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
`;

/** Build a throwaway legacy database and return its path. */
function buildLegacyDb() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tp-migrate-'));
  const dbPath = path.join(dir, 'legacy.sqlite');
  const raw = new Database(dbPath);
  raw.pragma('foreign_keys = ON');
  raw.exec(AUTH_MIN_SQL);
  raw.exec(LEGACY_MIRROR_SQL);

  raw.prepare('INSERT INTO "user" (id, name, email, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
    .run('user-1', 'Alice', 'alice@test.dev', T0, T0);
  raw.prepare('INSERT INTO "user" (id, name, email, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
    .run('user-2', 'Bob', 'bob@test.dev', T0, T0);

  const trip = (id, userId, name, updatedAt) =>
    raw.prepare('INSERT INTO trips (id, user_id, data, updated_at) VALUES (?, ?, ?, ?)').run(
      id,
      userId,
      JSON.stringify({ id, userId, name, updatedAt }),
      updatedAt
    );
  const act = (id, userId, tripId, title, updatedAt) =>
    raw.prepare('INSERT INTO activities (id, user_id, data, updated_at) VALUES (?, ?, ?, ?)').run(
      id,
      userId,
      JSON.stringify({ id, userId, tripId, title, updatedAt }),
      updatedAt
    );
  const doc = (id, userId, tripId, name, updatedAt) =>
    raw.prepare('INSERT INTO documents (id, user_id, data, updated_at) VALUES (?, ?, ?, ?)').run(
      id,
      userId,
      JSON.stringify({ id, userId, tripId, name, updatedAt }),
      updatedAt
    );
  const tomb = (id, userId, entityType, deletedAt) =>
    raw.prepare('INSERT INTO deleted_records (id, user_id, entity_type, deleted_at) VALUES (?, ?, ?, ?)').run(
      id,
      userId,
      entityType,
      deletedAt
    );

  // Colliding trip id across users: newest updated_at must win.
  trip('t1', 'user-1', 'Alice t1', T0);
  trip('t1', 'user-2', 'Bob t1 (newer)', T0 + 100);
  trip('t2', 'user-1', 'Alice t2', T0);

  act('a1', 'user-1', 't2', 'Alice hike', T0);
  act('a2', 'user-2', 't1', 'Bob hike', T0);
  act('a-orphan', 'user-1', 'no-such-trip', 'Orphan', T0); // dropped: no trip
  act('a-unknown-trip', 'user-1', 'gone-trip', 'Ghost', T0); // dropped: trip not migrated

  doc('d1', 'user-1', 't2', 'Invoice', T0);

  tomb('t2', 'user-1', 'trip', T0 + 500); // resolvable: trip_id = t2
  tomb('a1', 'user-1', 'activity', T0 + 600); // resolvable via live record: t2
  tomb('a-gone', 'user-1', 'activity', T0 + 700); // unresolvable: trip_id = ''

  raw.close();
  return { dir, dbPath };
}

test('legacy mirror migrates to trip-scoped schema', (t) => {
  const { dir, dbPath } = buildLegacyDb();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  const db = openDatabase(dbPath);
  try {
    assert.equal(isLegacyMirror(db), false, 'no user_id column after migration');

    // Trips: collision resolved by newest updated_at, ownership preserved.
    const trips = db.prepare('SELECT id, owner_id, updated_at FROM trips ORDER BY id').all();
    assert.deepEqual(trips, [
      { id: 't1', owner_id: 'user-2', updated_at: T0 + 100 },
      { id: 't2', owner_id: 'user-1', updated_at: T0 },
    ]);

    // Activities: trip_id resolved from stored JSON; orphans dropped.
    const acts = db
      .prepare('SELECT id, trip_id FROM activities ORDER BY id')
      .all();
    assert.deepEqual(acts, [
      { id: 'a1', trip_id: 't2' },
      { id: 'a2', trip_id: 't1' },
    ]);

    // Documents migrate too.
    const docs = db.prepare('SELECT id, trip_id FROM documents').all();
    assert.deepEqual(docs, [{ id: 'd1', trip_id: 't2' }]);

    // Tombstones: resolvable ones keep their trip; the unresolvable one keeps
    // an empty trip_id and its author for legacy delivery.
    const tombstones = db
      .prepare('SELECT id, entity_type, trip_id, deleted_by FROM deleted_records ORDER BY id')
      .all();
    assert.deepEqual(tombstones, [
      { id: 'a-gone', entity_type: 'activity', trip_id: '', deleted_by: 'user-1' },
      { id: 'a1', entity_type: 'activity', trip_id: 't2', deleted_by: 'user-1' },
      { id: 't2', entity_type: 'trip', trip_id: 't2', deleted_by: 'user-1' },
    ]);

    // New tables exist.
    for (const table of ['trip_members', 'trip_invites']) {
      const cols = db.prepare(`PRAGMA table_info(${table})`).all();
      assert.ok(cols.length > 0, `${table} must exist`);
    }
  } finally {
    db.close();
  }
});

test('migration is idempotent and preserves data on re-open', (t) => {
  const { dir, dbPath } = buildLegacyDb();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  const first = openDatabase(dbPath);
  first.close();
  const second = openDatabase(dbPath);
  try {
    const trips = second.prepare('SELECT COUNT(*) AS n FROM trips').get();
    const acts = second.prepare('SELECT COUNT(*) AS n FROM activities').get();
    assert.equal(trips.n, 2);
    assert.equal(acts.n, 2);
  } finally {
    second.close();
  }
});

test('rows whose owner no longer exists are skipped, not fatal', (t) => {
  const { dir, dbPath } = buildLegacyDb();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  // Simulate a legacy row owned by a user that was deleted.
  const raw = new Database(dbPath);
  raw.prepare('INSERT INTO trips (id, user_id, data, updated_at) VALUES (?, ?, ?, ?)').run(
    't-ghost',
    'deleted-user',
    JSON.stringify({ id: 't-ghost', name: 'Ghost' }),
    T0
  );
  raw.close();

  const db = openDatabase(dbPath);
  try {
    const ghost = db.prepare('SELECT id FROM trips WHERE id = ?').get('t-ghost');
    assert.equal(ghost, undefined, 'unattributable row must be dropped');
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM trips').get().n, 2);
  } finally {
    db.close();
  }
});

test('fresh database gets the new schema directly', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tp-fresh-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const dbPath = path.join(dir, 'fresh.sqlite');

  const db = openDatabase(dbPath);
  try {
    assert.equal(isLegacyMirror(db), false);
    const cols = db.prepare('PRAGMA table_info(trips)').all().map((c) => c.name);
    assert.deepEqual(cols.sort(), ['data', 'id', 'owner_id', 'updated_at']);
    const members = db.prepare('PRAGMA table_info(trip_members)').all().map((c) => c.name);
    assert.ok(members.includes('role'));
  } finally {
    db.close();
  }
});