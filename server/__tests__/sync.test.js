/**
 * Integration tests for the sync engine: REAL session-derived identity and
 * REAL SQLite mirror, driven over HTTP. The legacy x-user-id trust-fall is
 * explicitly regression-tested, as is cross-user isolation with colliding ids.
 */
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createTestApp, signUpUser, request, TEST_ORIGIN } = require('./helpers');

const T0 = 1700000000000; // fixed epoch-ms base for deterministic timestamps

function post(app, cookie) {
  return request(app).post('/api/sync/push').set('Cookie', cookie).set('Origin', TEST_ORIGIN);
}

function get(app, cookie, query = '') {
  return request(app).get(`/api/sync/pull${query}`).set('Cookie', cookie).set('Origin', TEST_ORIGIN);
}

test('push and pull are rejected without a session', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);

  await request(app).post('/api/sync/push').set('Origin', TEST_ORIGIN).send({}).expect(401);
  await request(app).get('/api/sync/pull').set('Origin', TEST_ORIGIN).expect(401);
  await request(app).post('/api/sync').set('Origin', TEST_ORIGIN).send({}).expect(401);
});

test('push then pull round-trips records', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);
  const { cookie, userId } = await signUpUser(app);

  const res = await post(app, cookie)
    .send({
      trips: [{ id: 'trip-1', updatedAt: T0, name: 'Paris' }],
      activities: [{ id: 'act-1', tripId: 'trip-1', updatedAt: T0, title: 'Louvre' }],
      documents: [],
      deleted: [],
    })
    .expect(200);
  assert.equal(res.body.userId, userId);
  assert.equal(res.body.pushed.applied.trips, 1);
  assert.equal(res.body.pushed.applied.activities, 1);

  const pull = await get(app, cookie).expect(200);
  assert.equal(pull.body.pull.trips.length, 1);
  assert.equal(pull.body.pull.trips[0].name, 'Paris');
  assert.equal(pull.body.pull.activities.length, 1);
});

test('trip ids are global: pushing an existing trip without access is rejected', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);
  const a = await signUpUser(app);
  const b = await signUpUser(app);

  await post(app, a.cookie)
    .send({ trips: [{ id: 'shared-id', updatedAt: T0 + 1000, name: 'Alice' }] })
    .expect(200);

  // Trip-scoped storage: 'shared-id' now has exactly ONE server copy, owned
  // by A. B pushing the same id without membership must be rejected, not
  // create a shadow copy.
  const bPush = await post(app, b.cookie)
    .send({ trips: [{ id: 'shared-id', updatedAt: T0 + 2000, name: 'Bob' }] })
    .expect(200);
  assert.equal(bPush.body.pushed.applied.trips, 0);
  assert.equal(bPush.body.pushed.rejected.length, 1);
  assert.equal(bPush.body.pushed.rejected[0].reason, 'no-write-access');

  const pullA = await get(app, a.cookie).expect(200);
  const pullB = await get(app, b.cookie).expect(200);
  assert.equal(pullA.body.pull.trips.length, 1);
  assert.equal(pullA.body.pull.trips[0].name, 'Alice');
  assert.equal(pullB.body.pull.trips.length, 0, 'strangers must see nothing');
});

test('client-supplied x-user-id header is ignored', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);
  const a = await signUpUser(app);
  const b = await signUpUser(app);

  // A pushes while claiming (via the legacy header) to be B.
  await request(app)
    .post('/api/sync/push')
    .set('Cookie', a.cookie)
    .set('Origin', TEST_ORIGIN)
    .set('x-user-id', b.userId)
    .send({ trips: [{ id: 'spoof-1', updatedAt: T0, name: 'Spoofed' }] })
    .expect(200);

  const pullA = await get(app, a.cookie).expect(200);
  const pullB = await get(app, b.cookie).expect(200);
  assert.equal(pullA.body.pull.trips.length, 1, 'record must land under the session user');
  assert.equal(pullA.body.pull.trips[0].name, 'Spoofed');
  assert.equal(pullB.body.pull.trips.length, 0, 'the claimed user must get nothing');
});

test('stale updates do not overwrite newer ones (LWW)', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);
  const { cookie } = await signUpUser(app);

  await post(app, cookie)
    .send({ trips: [{ id: 't1', updatedAt: T0 + 5000, name: 'new' }] })
    .expect(200);

  const stale = await post(app, cookie)
    .send({ trips: [{ id: 't1', updatedAt: T0 + 1000, name: 'stale' }] })
    .expect(200);
  assert.equal(stale.body.pushed.applied.trips, 0, 'stale write must be rejected');

  const pull = await get(app, cookie).expect(200);
  assert.equal(pull.body.pull.trips[0].name, 'new');
});

test('tombstones delete live records and surface in pull', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);
  const { cookie } = await signUpUser(app);

  await post(app, cookie)
    .send({ trips: [{ id: 'doomed', updatedAt: T0, name: 'Doomed' }] })
    .expect(200);

  await post(app, cookie)
    .send({ deleted: [{ id: 'doomed', entityType: 'trip', deletedAt: T0 + 1000 }] })
    .expect(200);

  const pull = await get(app, cookie).expect(200);
  assert.equal(pull.body.pull.trips.length, 0, 'live record must be gone');
  assert.equal(pull.body.pull.deleted.length, 1);
  assert.equal(pull.body.pull.deleted[0].id, 'doomed');
  assert.equal(pull.body.pull.deleted[0].entityType, 'trip');
});

test('unified /api/sync pushes and pulls in one round trip', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);
  const { cookie } = await signUpUser(app);

  const res = await request(app)
    .post('/api/sync')
    .set('Cookie', cookie)
    .set('Origin', TEST_ORIGIN)
    .send({
      lastSyncTime: 0,
      push: { trips: [{ id: 'uni-1', updatedAt: T0, name: 'Unified' }] },
    })
    .expect(200);
  assert.equal(res.body.pushed.applied.trips, 1);
  assert.equal(res.body.pull.trips.length, 1);
  assert.equal(res.body.pull.trips[0].name, 'Unified');
});