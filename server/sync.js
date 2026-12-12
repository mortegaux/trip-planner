/**
 * Trip Planner sync engine (server side).
 *
 * Identity is derived ONLY from the authenticated better-auth session. The
 * legacy `x-user-id` header trust-fall is gone: client-supplied user ids are
 * never read, so one user can never read or overwrite another's data.
 *
 * Storage model: each client record is stored as an opaque JSON blob keyed by
 * (id, user_id) with a numeric updated_at. The client owns the record shape;
 * the server is a stateless mirror. Last-write-wins is enforced server-side so
 * concurrent pushes from multiple devices converge.
 */
'use strict';

const express = require('express');
const { fromNodeHeaders } = require('better-auth/node');

const ENTITY_TABLES = {
  trip: 'trips',
  activity: 'activities',
  document: 'documents',
};

/** Parse a client timestamp (number ms or ISO string) to epoch ms. */
function toMillis(value) {
  if (value == null || value === '') return Date.now();
  if (typeof value === 'number') return value;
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

  /**
   * Apply a push payload with LWW + per-user isolation.
   * Runs inside a single SQLite transaction.
   */
  function applyPush(userId, pushData) {
    const applied = { trips: 0, activities: 0, documents: 0, deleted: 0 };

    const upsertEntity = (table, records) => {
      if (!Array.isArray(records)) return;
      const stmt = db.prepare(
        `INSERT INTO ${table} (id, user_id, data, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(id, user_id) DO UPDATE SET
           data = excluded.data,
           updated_at = excluded.updated_at
         WHERE ${table}.user_id = excluded.user_id
           AND ${table}.updated_at <= excluded.updated_at`
      );
      for (const record of records) {
        if (!record || !record.id) continue;
        const updatedAt = toMillis(record.updatedAt);
        const result = stmt.run(record.id, userId, JSON.stringify(record), updatedAt);
        if (result.changes > 0) applied[table]++;
      }
    };

    const applyTombstones = (tombstones) => {
      if (!Array.isArray(tombstones)) return;
      const insTomb = db.prepare(
        `INSERT INTO deleted_records (id, user_id, entity_type, deleted_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(id, user_id) DO UPDATE SET
           entity_type = excluded.entity_type,
           deleted_at = excluded.deleted_at
         WHERE deleted_records.user_id = excluded.user_id`
      );
      for (const t of tombstones) {
        if (!t || !t.id || !t.entityType) continue;
        const deletedAt = toMillis(t.deletedAt);
        insTomb.run(t.id, userId, t.entityType, deletedAt);
        applied.deleted++;
        // Remove the live record for this user (scoped so we never touch others).
        const table = ENTITY_TABLES[t.entityType];
        if (table) {
          db.prepare(`DELETE FROM ${table} WHERE id = ? AND user_id = ?`).run(t.id, userId);
        }
      }
    };

    db.transaction(() => {
      upsertEntity('trips', pushData.trips);
      upsertEntity('activities', pushData.activities);
      upsertEntity('documents', pushData.documents);
      applyTombstones(pushData.deleted);
    })();

    return { applied };
  }

  /** Fetch all records for a user updated after `since` (epoch ms, or 0). */
  function fetchPull(userId, since) {
    const sinceMs = since ? toMillis(since) : 0;

    const pullTable = (table) => {
      const rows = db
        .prepare(`SELECT data FROM ${table} WHERE user_id = ? AND updated_at > ? ORDER BY updated_at`)
        .all(userId, sinceMs);
      return rows.map((r) => JSON.parse(r.data));
    };

    const tombstones = db
      .prepare(
        `SELECT id, entity_type AS entityType, deleted_at AS deletedAt
         FROM deleted_records WHERE user_id = ? AND deleted_at > ?`
      )
      .all(userId, sinceMs);

    return {
      trips: pullTable('trips'),
      activities: pullTable('activities'),
      documents: pullTable('documents'),
      deleted: tombstones,
    };
  }

  // Unified sync: push + pull in one round trip.
  router.post(['/', '/sync'], async (req, res) => {
    try {
      const userId = await getUserId(req);
      const { lastSyncTime, push } = req.body || {};

      const pushed = push ? applyPush(userId, push) : { applied: { trips: 0, activities: 0, documents: 0, deleted: 0 } };
      const pull = fetchPull(userId, lastSyncTime);

      res.json({
        success: true,
        serverTimestamp: Date.now(),
        userId,
        pushed,
        pull,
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
      res.json({ success: true, serverTimestamp: Date.now(), userId, pull });
    } catch (error) {
      if (error.status === 401) return res.status(401).json({ error: 'Unauthorized' });
      console.error('Pull Error:', error);
      res.status(500).json({ error: 'Internal pull error' });
    }
  });

  return router;
}

module.exports = { createSyncRouter, toMillis };
