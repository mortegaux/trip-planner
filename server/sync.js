const express = require('express');

/**
 * Sync Engine Router for Trip Planner
 * Handles Push, Pull, Conflict Resolution (LWW), and Orphan Cleanup
 */
function createSyncRouter({ pool, auth }) {
  const router = express.Router();

  // Helper to extract authenticated user or fall back
  async function getUserId(req) {
    if (auth && auth.api) {
      try {
        const session = await auth.api.getSession({
          headers: req.headers,
        });
        if (session && session.user && session.user.id) {
          return session.user.id;
        }
      } catch (err) {
        // Session validation failed
      }
    }

    throw new Error('Unauthorized: No valid session found');
  }

  // Ensure user exists in user table to satisfy foreign key constraints
  async function ensureUserExists(client, userId) {
    await client.query(
      `INSERT INTO "user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, false, NOW(), NOW())
       ON CONFLICT (id) DO NOTHING`,
      [userId, userId === 'default-user' ? 'Local User' : userId, `${userId}@local.dev`]
    );
  }

  // Apply push changes with Last-Write-Wins (LWW) conflict resolution
  async function applyPush(client, userId, pushData) {
    const applied = {
      trips: 0,
      activities: 0,
      documents: 0,
      deleted: 0,
    };
    const conflicts = [];

    // 1. Process Trips
    if (Array.isArray(pushData.trips)) {
      for (const trip of pushData.trips) {
        if (!trip.id || !trip.name || !trip.startDate || !trip.endDate) continue;

        const tripUpdatedAt = trip.updatedAt ? new Date(trip.updatedAt) : new Date();

        const existingRes = await client.query(
          'SELECT id, updated_at FROM trips WHERE id = $1 AND user_id = $2',
          [trip.id, userId]
        );

        if (existingRes.rows.length > 0) {
          const existing = existingRes.rows[0];
          const serverTime = new Date(existing.updated_at).getTime();
          const incomingTime = tripUpdatedAt.getTime();

          if (incomingTime >= serverTime) {
            // Incoming is newer or equal: overwrite server
            await client.query(
              `UPDATE trips SET
                 name = $3,
                 start_date = $4,
                 end_date = $5,
                 destination = $6,
                 budget = $7,
                 currency = $8,
                 home_currency = $9,
                 exchange_rate = $10,
                 updated_at = $11
               WHERE id = $1 AND user_id = $2`,
              [
                trip.id,
                userId,
                trip.name,
                trip.startDate,
                trip.endDate,
                trip.destination || null,
                trip.budget !== undefined ? trip.budget : null,
                trip.currency || null,
                trip.homeCurrency || null,
                trip.exchangeRate !== undefined ? trip.exchangeRate : null,
                tripUpdatedAt.toISOString(),
              ]
            );
            applied.trips++;
          } else {
            // Server is newer: reject incoming, report conflict
            conflicts.push({
              id: trip.id,
              entityType: 'trip',
              reason: 'server_newer',
              serverUpdatedAt: existing.updated_at,
            });
          }
        } else {
          // New trip
          await client.query(
            `INSERT INTO trips (id, user_id, name, start_date, end_date, destination, budget, currency, home_currency, exchange_rate, updated_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
            [
              trip.id,
              userId,
              trip.name,
              trip.startDate,
              trip.endDate,
              trip.destination || null,
              trip.budget !== undefined ? trip.budget : null,
              trip.currency || null,
              trip.homeCurrency || null,
              trip.exchangeRate !== undefined ? trip.exchangeRate : null,
              tripUpdatedAt.toISOString(),
            ]
          );
          applied.trips++;
        }
      }
    }

    // 2. Process Activities
    if (Array.isArray(pushData.activities)) {
      for (const act of pushData.activities) {
        if (!act.id || !act.tripId || !act.title || !act.date) continue;

        const actUpdatedAt = act.updatedAt ? new Date(act.updatedAt) : new Date();

        const existingRes = await client.query(
          'SELECT id, updated_at FROM activities WHERE id = $1 AND user_id = $2',
          [act.id, userId]
        );

        if (existingRes.rows.length > 0) {
          const existing = existingRes.rows[0];
          const serverTime = new Date(existing.updated_at).getTime();
          const incomingTime = actUpdatedAt.getTime();

          if (incomingTime >= serverTime) {
            await client.query(
              `UPDATE activities SET
                 trip_id = $3,
                 title = $4,
                 time = $5,
                 location = $6,
                 notes = $7,
                 date = $8,
                 cost = $9,
                 currency = $10,
                 lat = $11,
                 lng = $12,
                 sort_order = $13,
                 duration = $14,
                 category = $15,
                 status = $16,
                 source = $17,
                 ai_metadata = $18,
                 updated_at = $19
               WHERE id = $1 AND user_id = $2`,
              [
                act.id,
                userId,
                act.tripId,
                act.title,
                act.time || null,
                act.location || null,
                act.notes || null,
                act.date,
                act.cost !== undefined ? act.cost : null,
                act.currency || null,
                act.lat !== undefined ? act.lat : null,
                act.lng !== undefined ? act.lng : null,
                act.sortOrder !== undefined ? act.sortOrder : 0,
                act.duration !== undefined ? act.duration : null,
                act.category || null,
                act.status || 'confirmed',
                act.source || 'user',
                act.aiMetadata ? JSON.stringify(act.aiMetadata) : null,
                actUpdatedAt.toISOString(),
              ]
            );
            applied.activities++;
          } else {
            conflicts.push({
              id: act.id,
              entityType: 'activity',
              reason: 'server_newer',
              serverUpdatedAt: existing.updated_at,
            });
          }
        } else {
          await client.query(
            `INSERT INTO activities (id, trip_id, user_id, title, time, location, notes, date, cost, currency, lat, lng, sort_order, duration, category, status, source, ai_metadata, updated_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)`,
            [
              act.id,
              act.tripId,
              userId,
              act.title,
              act.time || null,
              act.location || null,
              act.notes || null,
              act.date,
              act.cost !== undefined ? act.cost : null,
              act.currency || null,
              act.lat !== undefined ? act.lat : null,
              act.lng !== undefined ? act.lng : null,
              act.sortOrder !== undefined ? act.sortOrder : 0,
              act.duration !== undefined ? act.duration : null,
              act.category || null,
              act.status || 'confirmed',
              act.source || 'user',
              act.aiMetadata ? JSON.stringify(act.aiMetadata) : null,
              actUpdatedAt.toISOString(),
            ]
          );
          applied.activities++;
        }
      }
    }

    // 3. Process Documents
    if (Array.isArray(pushData.documents)) {
      for (const doc of pushData.documents) {
        if (!doc.id || !doc.tripId || !doc.name) continue;

        const docUpdatedAt = doc.updatedAt ? new Date(doc.updatedAt) : new Date();
        const byteData = doc.data ? Buffer.from(doc.data, 'base64') : null;

        const existingRes = await client.query(
          'SELECT id, updated_at FROM documents WHERE id = $1 AND user_id = $2',
          [doc.id, userId]
        );

        if (existingRes.rows.length > 0) {
          const existing = existingRes.rows[0];
          const serverTime = new Date(existing.updated_at).getTime();
          const incomingTime = docUpdatedAt.getTime();

          if (incomingTime >= serverTime) {
            await client.query(
              `UPDATE documents SET
                 trip_id = $3,
                 name = $4,
                 type = $5,
                 data = $6,
                 category = $7,
                 updated_at = $8
               WHERE id = $1 AND user_id = $2`,
              [
                doc.id,
                userId,
                doc.tripId,
                doc.name,
                doc.type || null,
                byteData,
                doc.category || null,
                docUpdatedAt.toISOString(),
              ]
            );
            applied.documents++;
          } else {
            conflicts.push({
              id: doc.id,
              entityType: 'document',
              reason: 'server_newer',
              serverUpdatedAt: existing.updated_at,
            });
          }
        } else {
          await client.query(
            `INSERT INTO documents (id, trip_id, user_id, name, type, data, category, updated_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [
              doc.id,
              doc.tripId,
              userId,
              doc.name,
              doc.type || null,
              byteData,
              doc.category || null,
              docUpdatedAt.toISOString(),
            ]
          );
          applied.documents++;
        }
      }
    }

    // 4. Process Deletions
    if (Array.isArray(pushData.deleted)) {
      for (const del of pushData.deleted) {
        if (!del.id || !del.entityType) continue;

        const deletedAt = del.deletedAt ? new Date(del.deletedAt) : new Date();

        await client.query(
          `INSERT INTO deleted_records (id, user_id, entity_type, deleted_at)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (id) DO UPDATE SET deleted_at = EXCLUDED.deleted_at`,
          [del.id, userId, del.entityType, deletedAt.toISOString()]
        );

        if (del.entityType === 'trip') {
          await client.query('DELETE FROM trips WHERE id = $1 AND user_id = $2', [del.id, userId]);
        } else if (del.entityType === 'activity') {
          await client.query('DELETE FROM activities WHERE id = $1 AND user_id = $2', [del.id, userId]);
        } else if (del.entityType === 'document') {
          await client.query('DELETE FROM documents WHERE id = $1 AND user_id = $2', [del.id, userId]);
        }
        applied.deleted++;
      }
    }

    return { applied, conflicts };
  }

  // Fetch changes updated since the timestamp
  async function fetchPull(client, userId, since) {
    const sinceDate = since ? new Date(since).toISOString() : null;

    // Fetch Trips
    const tripsRes = await client.query(
      `SELECT
         id,
         name,
         TO_CHAR(start_date, 'YYYY-MM-DD') AS "startDate",
         TO_CHAR(end_date, 'YYYY-MM-DD') AS "endDate",
         destination,
         budget::float AS budget,
         currency,
         home_currency AS "homeCurrency",
         exchange_rate::float AS "exchangeRate",
         updated_at AS "updatedAt"
       FROM trips
       WHERE user_id = $1
         AND ($2::timestamptz IS NULL OR updated_at > $2::timestamptz)`,
      [userId, sinceDate]
    );

    // Fetch Activities
    const activitiesRes = await client.query(
      `SELECT
         id,
         trip_id AS "tripId",
         title,
         time,
         location,
         notes,
         TO_CHAR(date, 'YYYY-MM-DD') AS date,
         cost::float AS cost,
         currency,
         lat::float AS lat,
         lng::float AS lng,
         sort_order AS "sortOrder",
         duration,
         category,
         status,
         source,
         ai_metadata AS "aiMetadata",
         updated_at AS "updatedAt"
       FROM activities
       WHERE user_id = $1
         AND ($2::timestamptz IS NULL OR updated_at > $2::timestamptz)`,
      [userId, sinceDate]
    );

    // Fetch Documents
    const docsRes = await client.query(
      `SELECT
         id,
         trip_id AS "tripId",
         name,
         type,
         data,
         category,
         updated_at AS "updatedAt"
       FROM documents
       WHERE user_id = $1
         AND ($2::timestamptz IS NULL OR updated_at > $2::timestamptz)`,
      [userId, sinceDate]
    );

    const documents = docsRes.rows.map(row => ({
      ...row,
      data: row.data ? Buffer.from(row.data).toString('base64') : '',
    }));

    // Fetch Deletions
    const deletedRes = await client.query(
      `SELECT
         id,
         entity_type AS "entityType",
         deleted_at AS "deletedAt"
       FROM deleted_records
       WHERE user_id = $1
         AND ($2::timestamptz IS NULL OR deleted_at > $2::timestamptz)`,
      [userId, sinceDate]
    );

    return {
      trips: tripsRes.rows,
      activities: activitiesRes.rows,
      documents,
      deleted: deletedRes.rows,
    };
  }

  // Server-side orphan cleanup
  async function cleanupOrphans(client, userId) {
    const actRes = await client.query(
      `DELETE FROM activities
       WHERE user_id = $1
         AND trip_id NOT IN (SELECT id FROM trips WHERE user_id = $1)`,
      [userId]
    );

    const docRes = await client.query(
      `DELETE FROM documents
       WHERE user_id = $1
         AND trip_id NOT IN (SELECT id FROM trips WHERE user_id = $1)`,
      [userId]
    );

    return {
      cleanedActivities: actRes.rowCount || 0,
      cleanedDocuments: docRes.rowCount || 0,
    };
  }

  // Unified Sync Endpoint: Push + Pull in one round trip
  router.post(['/', '/sync'], async (req, res) => {
    if (!pool) {
      return res.status(503).json({ error: 'Database pool not initialized' });
    }

    const client = await pool.connect();
    try {
      const userId = await getUserId(req);
      await client.query('BEGIN');
      await ensureUserExists(client, userId);

      const { lastSyncTime, push } = req.body || {};

      let pushResult = {
        applied: { trips: 0, activities: 0, documents: 0, deleted: 0 },
        conflicts: [],
      };

      if (push) {
        pushResult = await applyPush(client, userId, push);
      }

      // Cleanup any server orphans
      await cleanupOrphans(client, userId);

      // Pull updates since lastSyncTime
      const pullResult = await fetchPull(client, userId, lastSyncTime);

      const serverTimestamp = new Date().toISOString();

      await client.query('COMMIT');

      res.json({
        success: true,
        serverTimestamp,
        userId,
        pushed: pushResult,
        pull: pullResult,
      });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Sync Error:', error);
      res.status(500).json({ error: error.message || 'Internal Sync Error' });
    } finally {
      client.release();
    }
  });

  // Dedicated Push Endpoint
  router.post('/push', async (req, res) => {
    if (!pool) return res.status(503).json({ error: 'Database pool not initialized' });

    const client = await pool.connect();
    try {
      const userId = await getUserId(req);
      await client.query('BEGIN');
      await ensureUserExists(client, userId);

      const pushData = req.body || {};
      const pushResult = await applyPush(client, userId, pushData);

      await client.query('COMMIT');
      res.json({
        success: true,
        serverTimestamp: new Date().toISOString(),
        userId,
        pushed: pushResult,
      });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Push Error:', error);
      res.status(500).json({ error: error.message || 'Push Error' });
    } finally {
      client.release();
    }
  });

  // Dedicated Pull Endpoint
  router.get('/pull', async (req, res) => {
    if (!pool) return res.status(503).json({ error: 'Database pool not initialized' });

    const client = await pool.connect();
    try {
      const userId = await getUserId(req);
      const since = req.query.since || null;

      const pullResult = await fetchPull(client, userId, since);
      res.json({
        success: true,
        serverTimestamp: new Date().toISOString(),
        userId,
        pull: pullResult,
      });
    } catch (error) {
      console.error('Pull Error:', error);
      res.status(500).json({ error: error.message || 'Pull Error' });
    } finally {
      client.release();
    }
  });

  // Dedicated Orphan Cleanup Endpoint
  router.post('/cleanup', async (req, res) => {
    if (!pool) return res.status(503).json({ error: 'Database pool not initialized' });

    const client = await pool.connect();
    try {
      const userId = await getUserId(req);
      await client.query('BEGIN');
      await ensureUserExists(client, userId);

      const stats = await cleanupOrphans(client, userId);
      await client.query('COMMIT');

      res.json({
        success: true,
        cleaned: stats,
      });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Cleanup Error:', error);
      res.status(500).json({ error: error.message || 'Cleanup Error' });
    } finally {
      client.release();
    }
  });

  return router;
}

module.exports = {
  createSyncRouter,
};
