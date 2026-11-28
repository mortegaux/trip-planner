const { describe, it } = require('node:test');
const assert = require('node:assert');
const { createSyncRouter } = require('../sync');

// Mock PG Client to test sync SQL statements and conflict resolution
function createMockClient() {
  const executedQueries = [];
  const queryHandlers = [];

  return {
    executedQueries,
    onQuery(matcher, result) {
      queryHandlers.push({ matcher, result });
    },
    async query(sql, params) {
      executedQueries.push({ sql, params });

      for (const handler of queryHandlers) {
        if (typeof handler.matcher === 'function' && handler.matcher(sql, params)) {
          return typeof handler.result === 'function' ? handler.result(sql, params) : handler.result;
        }
        if (typeof handler.matcher === 'string' && sql.includes(handler.matcher)) {
          return typeof handler.result === 'function' ? handler.result(sql, params) : handler.result;
        }
      }

      return { rows: [], rowCount: 0 };
    },
    release() {},
  };
}

describe('Server Sync Router', () => {
  it('creates express router with expected routes', () => {
    const mockPool = { connect: async () => createMockClient() };
    const router = createSyncRouter({ pool: mockPool });
    assert.ok(router);
    assert.strictEqual(typeof router, 'function');
  });

  it('enforces Last-Write-Wins (LWW) conflict resolution for trips', async () => {
    const mockClient = createMockClient();
    const mockPool = { connect: async () => mockClient };
    const router = createSyncRouter({ pool: mockPool });

    // Mock existing trip that is OLDER than incoming
    mockClient.onQuery(
      sql => sql.includes('SELECT id, updated_at FROM trips'),
      () => ({
        rows: [{ id: 'trip-1', updated_at: '2026-06-01T10:00:00.000Z' }],
      })
    );

    const req = {
      headers: { 'x-user-id': 'user-1' },
      body: {
        lastSyncTime: null,
        push: {
          trips: [
            {
              id: 'trip-1',
              name: 'Updated Newer Trip',
              startDate: '2026-06-01',
              endDate: '2026-06-10',
              updatedAt: '2026-06-01T12:00:00.000Z', // 2 hours newer
            },
          ],
        },
      },
    };

    let responseData = null;
    const res = {
      json(data) {
        responseData = data;
      },
      status(code) {
        return this;
      },
    };

    // Find the unified sync handler on router
    const syncRoute = router.stack.find(
      layer => layer.route && (layer.route.path === '/' || layer.route.path.includes('/sync'))
    );
    assert.ok(syncRoute, 'Unified sync route should be registered');

    await syncRoute.route.stack[0].handle(req, res);

    assert.ok(responseData, 'Response data should be returned');
    assert.strictEqual(responseData.success, true);
    assert.strictEqual(responseData.userId, 'user-1');
    assert.strictEqual(responseData.pushed.applied.trips, 1);
    assert.strictEqual(responseData.pushed.conflicts.length, 0);

    // Verify UPDATE query was executed with user_id parameter for isolation
    const updateQuery = mockClient.executedQueries.find(q => q.sql.includes('UPDATE trips SET'));
    assert.ok(updateQuery, 'UPDATE query should be executed when incoming is newer');
    assert.strictEqual(updateQuery.params[1], 'user-1');
  });

  it('rejects push and reports conflict when server record is newer', async () => {
    const mockClient = createMockClient();
    const mockPool = { connect: async () => mockClient };
    const router = createSyncRouter({ pool: mockPool });

    // Mock existing trip that is NEWER than incoming
    mockClient.onQuery(
      sql => sql.includes('SELECT id, updated_at FROM trips'),
      () => ({
        rows: [{ id: 'trip-1', updated_at: '2026-06-01T14:00:00.000Z' }],
      })
    );

    const req = {
      headers: { 'x-user-id': 'user-1' },
      body: {
        lastSyncTime: null,
        push: {
          trips: [
            {
              id: 'trip-1',
              name: 'Stale Trip Edit',
              startDate: '2026-06-01',
              endDate: '2026-06-10',
              updatedAt: '2026-06-01T12:00:00.000Z', // Older
            },
          ],
        },
      },
    };

    let responseData = null;
    const res = {
      json(data) {
        responseData = data;
      },
      status(code) {
        return this;
      },
    };

    const syncRoute = router.stack.find(
      layer => layer.route && (layer.route.path === '/' || layer.route.path.includes('/sync'))
    );
    await syncRoute.route.stack[0].handle(req, res);

    assert.ok(responseData);
    assert.strictEqual(responseData.pushed.applied.trips, 0);
    assert.strictEqual(responseData.pushed.conflicts.length, 1);
    assert.strictEqual(responseData.pushed.conflicts[0].id, 'trip-1');
    assert.strictEqual(responseData.pushed.conflicts[0].reason, 'server_newer');
  });

  it('handles deletions by recording tombstones and deleting records', async () => {
    const mockClient = createMockClient();
    const mockPool = { connect: async () => mockClient };
    const router = createSyncRouter({ pool: mockPool });

    const req = {
      headers: { 'x-user-id': 'user-1' },
      body: {
        lastSyncTime: null,
        push: {
          deleted: [
            {
              id: 'trip-99',
              entityType: 'trip',
              deletedAt: '2026-06-01T15:00:00.000Z',
            },
          ],
        },
      },
    };

    let responseData = null;
    const res = {
      json(data) {
        responseData = data;
      },
      status(code) {
        return this;
      },
    };

    const syncRoute = router.stack.find(
      layer => layer.route && (layer.route.path === '/' || layer.route.path.includes('/sync'))
    );
    await syncRoute.route.stack[0].handle(req, res);

    assert.strictEqual(responseData.pushed.applied.deleted, 1);

    const tombstoneInsert = mockClient.executedQueries.find(q =>
      q.sql.includes('INSERT INTO deleted_records')
    );
    assert.ok(tombstoneInsert);
    assert.strictEqual(tombstoneInsert.params[0], 'trip-99');
    assert.strictEqual(tombstoneInsert.params[1], 'user-1');

    const deleteQuery = mockClient.executedQueries.find(q =>
      q.sql.includes('DELETE FROM trips WHERE id = $1 AND user_id = $2')
    );
    assert.ok(deleteQuery);
    assert.strictEqual(deleteQuery.params[0], 'trip-99');
    assert.strictEqual(deleteQuery.params[1], 'user-1');
  });
});
