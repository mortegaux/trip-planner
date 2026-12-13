/**
 * Trip Planner sync engine (server side), shared-trips V1.
 *
 * Identity is derived ONLY from the authenticated better-auth session. The
 * legacy `x-user-id` header trust-fall is gone: client-supplied user ids are
 * never read, so one user can never read or overwrite another's data.
 *
 * Storage model: records belong to TRIPS, not users. A trip has one server
 * copy (trips.owner_id is the ownership truth); trip_members rows grant
 * editor/viewer access. Every push record and every tombstone is validated
 * against the trip ACL before it touches a table; pulls span all trips the
 * user can access. Last-write-wins is enforced server-side so concurrent
 * pushes from multiple devices and members converge.
 */
'use strict';

const express = require('express');
const { fromNodeHeaders } = require('better-auth/node');
const {
  canWrite,
  getAccessibleTripIds,
  getTombstoneScopeTripIds,
  getMemberships,
} = require('./access');

const ENTITY_TABLES = {
  trip: 'trips',
  activity: 'activities',
  document: 'documents',
};

/** Parse a client timestamp (number ms, numeric string, or ISO string) to epoch ms. */
function toMillis(value) {
  if (value == null || value === '') return Date.now();
  if (typeof value === 'number') return value;
  // Query strings like ?since=1700000000000 are numeric strings, not dates.
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) return Number(value.trim());
  const t = Date.parse(value);
  return Number.isNaN(t) ? Date.now() : t;
}

/**
 * @param {{ db: import('better-sqlite3').Database, auth: object }} deps
 */
function createSyncRouter({ db, auth }) {
  const router = express.Router();

  /**
   * Resolve the authenticated user id from the session cookie/header only.
   * @returns {Promise<string>}
   */
  async function getUserId(req) {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
    if (!session || !session.user || !session.user.id) {
      const err = new Error('Unauthorized: No valid session found');
      err.status = 401;
      throw err;
    }
    return session.user.id;
  }

  // Access rules live in ./access so the sharing router enforces the same.

  // ---------------------------------------------------------------------
  // Push
  // ---------------------------------------------------------------------

  /**
   * Apply a push payload with per-record ACL validation + LWW.
   * Runs inside a single SQLite transaction. Order matters:
   *   1. trips      (new trips are created with the session user as owner)
   *   2. children   (activities/documents need write access on their trip)
   *   3. tombstones (trip tombstones first, so cascade children of a trip
   *                  deleted in the same push still validate)
   * Rejected records are reported, never silently dropped, and never fail
   * the whole push.
   */
  function applyPush(userId, pushData) {
    const applied = { trips: 0, activities: 0, documents: 0, deleted: 0 };
    const rejected = [];
    const reject = (id, entityType, tripId, reason) => {
      if (rejected.length < 50) {
        rejected.push({ id: id ?? null, entityType, tripId: tripId ?? null, reason });
      }
    };

    db.transaction(() => {
      // 1. Trips.
      if (Array.isArray(pushData.trips)) {
        for (const record of pushData.trips) {
          if (!record || !record.id) continue;
          const updatedAt = toMillis(record.updatedAt);
          const existing = db.prepare('SELECT owner_id FROM trips WHERE id = ?').get(record.id);

          if (!existing) {
            // New trip: the session user becomes the owner. A client can
            // never create a trip owned by someone else.
            db.prepare('INSERT INTO trips (id, owner_id, data, updated_at) VALUES (?, ?, ?, ?)').run(
              record.id,
              userId,
              JSON.stringify(record),
              updatedAt
            );
            applied.trips++;
            continue;
          }

          if (!canWrite(db, userId, record.id)) {
            reject(record.id, 'trip', record.id, 'no-write-access');
            continue;
          }

          const res = db
            .prepare('UPDATE trips SET data = ?, updated_at = ? WHERE id = ? AND updated_at <= ?')
            .run(JSON.stringify(record), updatedAt, record.id, updatedAt);
          if (res.changes > 0) applied.trips++;
        }
      }

      // 2. Child records (activities, documents).
      const upsertChild = (table, records, kind) => {
        if (!Array.isArray(records)) return;
        for (const record of records) {
          if (!record || !record.id) continue;
          const tripId = record.tripId;
          if (!tripId || !canWrite(db, userId, tripId)) {
            reject(record.id, kind === 'activities' ? 'activity' : 'document', tripId, 'no-write-access');
            continue;
          }
          const updatedAt = toMillis(record.updatedAt);
          const res = db
            .prepare(
              `INSERT INTO ${table} (id, trip_id, data, updated_at) VALUES (?, ?, ?, ?)
               ON CONFLICT(id, trip_id) DO UPDATE SET
                 data = excluded.data,
                 updated_at = excluded.updated_at
               WHERE ${table}.updated_at <= excluded.updated_at`
            )
            .run(record.id, tripId, JSON.stringify(record), updatedAt);
          if (res.changes > 0) applied[kind]++;
        }
      };
      upsertChild('activities', pushData.activities, 'activities');
      upsertChild('documents', pushData.documents, 'documents');

      // 3. Tombstones. Trip tombstones first (deleting a trip cascades its
      //    records, members and invites); child tombstones after, allowed if
      //    the user can write the trip OR the trip was tombstoned in this
      //    same push (delete-trip cascade).
      const tombstones = Array.isArray(pushData.deleted) ? pushData.deleted : [];
      const tripTombstones = [];
      const childTombstones = [];
      for (const t of tombstones) {
        if (!t || !t.id || !t.entityType) continue;
        if (t.entityType === 'trip') tripTombstones.push(t);
        else childTombstones.push(t);
      }
      const tombstonedTrips = new Set();

      const upsertTombstone = (id, entityType, tripId, deletedAt) => {
        db.prepare(
          `INSERT INTO deleted_records (id, entity_type, trip_id, deleted_at, deleted_by)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(id, entity_type, trip_id) DO UPDATE SET
             deleted_at = excluded.deleted_at,
             deleted_by = excluded.deleted_by
           WHERE deleted_records.deleted_at <= excluded.deleted_at`
        ).run(id, entityType, tripId, deletedAt, userId);
      };

      for (const t of tripTombstones) {
        const tripId = t.id;
        const deletedAt = toMillis(t.deletedAt);
        const existing = db.prepare('SELECT id FROM trips WHERE id = ?').get(tripId);
        if (existing && !canWrite(db, userId, tripId)) {
          reject(tripId, 'trip', tripId, 'no-write-access');
          continue;
        }
        // Record even when the trip row is already gone (idempotent re-push;
        // the tombstone still needs to reach other devices/members).
        upsertTombstone(tripId, 'trip', tripId, deletedAt);
        applied.deleted++;
        if (existing) {
          // Deleting the trip cascades records, invites, and (via explicit
          // delete below) member rows are intentionally kept for tombstone
          // delivery. FK cascade handles activities/documents.
          db.prepare('DELETE FROM trips WHERE id = ?').run(tripId);
          tombstonedTrips.add(tripId);
        }
      }

      for (const t of childTombstones) {
        const table = ENTITY_TABLES[t.entityType];
        const tripId = t.tripId;
        if (!table) {
          reject(t.id, t.entityType, tripId, 'unknown-entity-type');
          continue;
        }
        if (!tripId) {
          reject(t.id, t.entityType, null, 'missing-trip-id');
          continue;
        }
        if (!canWrite(db, userId, tripId) && !tombstonedTrips.has(tripId)) {
          reject(t.id, t.entityType, tripId, 'no-write-access');
          continue;
        }
        upsertTombstone(t.id, t.entityType, tripId, toMillis(t.deletedAt));
        applied.deleted++;
        db.prepare(`DELETE FROM ${table} WHERE id = ? AND trip_id = ?`).run(t.id, tripId);
      }
    })();

    return { applied, rejected };
  }

  // ---------------------------------------------------------------------
  // Pull
  // ---------------------------------------------------------------------

  /**
   * Fetch records for all trips the user can access, updated after `since`.
   * Trips whose membership was created after `since` bypass the timestamp
   * filter entirely, so joining a trip mid-life delivers its full history on
   * the next sync (no per-trip watermarks needed).
   */
  function fetchPull(userId, since) {
    const sinceMs = since ? toMillis(since) : 0;
    const accessible = [...getAccessibleTripIds(db, userId)];

    // Named parameters everywhere: positional ordering across composed
    // clauses is a bug farm, names are not.
    const params = { since: sinceMs };

    // Trips joined after `since` are pulled whole, so a mid-life joiner gets
    // the trip's full history without per-trip watermarks.
    const fresh =
      accessible.length === 0
        ? []
        : db
            .prepare(
              `SELECT tm.trip_id FROM trip_members tm
               JOIN trips t ON t.id = tm.trip_id
               WHERE tm.user_id = @userId AND tm.added_at > @since`
            )
            .all({ userId, since: sinceMs })
            .map((r) => r.trip_id)
            .filter((id) => accessible.includes(id));

    let trips = [];
    let activities = [];
    let documents = [];
    if (accessible.length > 0) {
      const accessibleNames = accessible.map((id, i) => {
        params[`a${i}`] = id;
        return `@a${i}`;
      });
      const freshNames = fresh.map((id, i) => {
        params[`f${i}`] = id;
        return `@f${i}`;
      });
      const accessibleList = accessibleNames.join(', ');
      const freshClause = freshNames.length ? ` OR id IN (${freshNames.join(', ')})` : '';
      const freshChildClause = freshNames.length
        ? ` OR trip_id IN (${freshNames.join(', ')})`
        : '';

      trips = db
        .prepare(
          `SELECT data FROM trips
           WHERE id IN (${accessibleList}) AND (updated_at > @since${freshClause})
           ORDER BY updated_at`
        )
        .all(params)
        .map((r) => JSON.parse(r.data));

      const pullTable = (table) =>
        db
          .prepare(
            `SELECT data FROM ${table}
             WHERE trip_id IN (${accessibleList})
               AND (updated_at > @since${freshChildClause})
             ORDER BY updated_at`
          )
          .all(params)
          .map((r) => JSON.parse(r.data));
      activities = pullTable('activities');
      documents = pullTable('documents');
    }

    // Tombstones run even with zero accessible trips: a user who just lost
    // access (trip deleted, membership removed) still needs their own
    // tombstones and the deletion notices for trips they used to belong to.
    const tombstoneScope = [...getTombstoneScopeTripIds(db, userId)];
    params.userId = userId;
    const ownClause = 'deleted_by = @userId';
    const deletedFilter =
      tombstoneScope.length > 0
        ? `(trip_id IN (${tombstoneScope
            .map((id, i) => {
              params[`s${i}`] = id;
              return `@s${i}`;
            })
            .join(', ')}) OR ${ownClause})`
        : ownClause;
    const deleted = db
      .prepare(
        `SELECT id, entity_type AS entityType, trip_id AS tripId, deleted_at AS deletedAt
         FROM deleted_records
         WHERE deleted_at > @since AND ${deletedFilter}`
      )
      .all(params)
      .map((r) => ({ ...r }));

    return { trips, activities, documents, deleted };
  }

  // ---------------------------------------------------------------------
  // Routes
  // ---------------------------------------------------------------------

  // Unified sync: push + pull in one round trip.
  router.post(['/', '/sync'], async (req, res) => {
    try {
      const userId = await getUserId(req);
      const { lastSyncTime, push } = req.body || {};

      const pushed = push
        ? applyPush(userId, push)
        : { applied: { trips: 0, activities: 0, documents: 0, deleted: 0 }, rejected: [] };
      const pull = fetchPull(userId, lastSyncTime);

      res.json({
        success: true,
        serverTimestamp: Date.now(),
        userId,
        pushed,
        pull,
        memberships: getMemberships(db, userId),
      });
    } catch (error) {
      if (error.status === 401) return res.status(401).json({ error: 'Unauthorized' });
      console.error('Sync Error:', error);
      res.status(500).json({ error: 'Internal sync error' });
    }
  });

  // Dedicated push.
  router.post('/push', async (req, res) => {
    try {
      const userId = await getUserId(req);
      const pushed = applyPush(userId, req.body || {});
      res.json({ success: true, serverTimestamp: Date.now(), userId, pushed });
    } catch (error) {
      if (error.status === 401) return res.status(401).json({ error: 'Unauthorized' });
      console.error('Push Error:', error);
      res.status(500).json({ error: 'Internal push error' });
    }
  });

  // Dedicated pull.
  router.get('/pull', async (req, res) => {
    try {
      const userId = await getUserId(req);
      const pull = fetchPull(userId, req.query.since || null);
      res.json({ success: true, serverTimestamp: Date.now(), userId, pull, memberships: getMemberships(db, userId) });
    } catch (error) {
      if (error.status === 401) return res.status(401).json({ error: 'Unauthorized' });
      console.error('Pull Error:', error);
      res.status(500).json({ error: 'Internal pull error' });
    }
  });

  return router;
}

module.exports = { createSyncRouter, toMillis };