/**
 * Integration tests for shared-trips V1 sync: trip-scoped storage, ACL
 * enforcement on push/pull, membership-driven access, tombstone propagation,
 * and the fresh-membership since-filter bypass. REAL sessions, REAL SQLite.
 */
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createTestApp, signUpUser, request, TEST_ORIGIN } = require('./helpers');

const T0 = 1700000000000;

function post(app, cookie) {
  return request(app).post('/api/sync/push').set('Cookie', cookie).set('Origin', TEST_ORIGIN);
}

function pull(app, cookie, query = '') {
  return request(app).get(`/api/sync/pull${query}`).set('Cookie', cookie).set('Origin', TEST_ORIGIN);
}

/** Grant a direct membership row (the sharing API tests cover creation). */
function addMember(db, tripId, userId, role, addedAt = T0) {
  db.prepare(
    'INSERT INTO trip_members (trip_id, user_id, role, added_at, updated_at) VALUES (?, ?, ?, ?, ?)'
  ).run(tripId, userId, role, addedAt, addedAt);
}

test('owner creates a trip; memberships and pull reflect ownership', async (t) => {
  const { app, db, cleanup } = createTestApp();
  t.after(cleanup);
  const a = await signUpUser(app);

  await post(app, a.cookie)
    .send({
      trips: [{ id: 'trip-a', updatedAt: T0, name: 'Alps', userId: a.userId }],
      activities: [{ id: 'act-1', tripId: 'trip-a', updatedAt: T0, title: 'Hike' }],
    })
    .expect(200);

  const res = await pull(app, a.cookie).expect(200);
  assert.equal(res.body.pull.trips.length, 1);
  assert.equal(res.body.pull.activities.length, 1);
  assert.deepEqual(res.body.memberships, [{ tripId: 'trip-a', role: 'owner' }]);
});

test('editor member reads and writes the shared trip; owner sees the edits', async (t) => {
  const { app, db, cleanup } = createTestApp();
  t.after(cleanup);
  const a = await signUpUser(app);
  const b = await signUpUser(app);

  await post(app, a.cookie)
    .send({
      trips: [{ id: 'trip-a', updatedAt: T0, name: 'Alps' }],
      activities: [{ id: 'act-1', tripId: 'trip-a', updatedAt: T0, title: 'Hike' }],
    })
    .expect(200);
  addMember(db, 'trip-a', b.userId, 'editor');

  // B pulls the whole trip.
  const pullB = await pull(app, b.cookie).expect(200);
  assert.equal(pullB.body.pull.trips.length, 1);
  assert.equal(pullB.body.pull.trips[0].name, 'Alps');
  assert.equal(pullB.body.pull.activities.length, 1);
  assert.deepEqual(pullB.body.memberships, [{ tripId: 'trip-a', role: 'editor' }]);

  // B edits the activity; A must pull the edit.
  await post(app, b.cookie)
    .send({
      activities: [{ id: 'act-1', tripId: 'trip-a', updatedAt: T0 + 5000, title: 'Hike (extended)' }],
    })
    .expect(200);

  const pullA = await pull(app, a.cookie, `?since=${T0 + 1000}`).expect(200);
  assert.equal(pullA.body.pull.activities.length, 1);
  assert.equal(pullA.body.pull.activities[0].title, 'Hike (extended)');
});

test('viewer can read but not write', async (t) => {
  const { app, db, cleanup } = createTestApp();
  t.after(cleanup);
  const a = await signUpUser(app);
  const c = await signUpUser(app);

  await post(app, a.cookie)
    .send({
      trips: [{ id: 'trip-a', updatedAt: T0, name: 'Alps' }],
      activities: [{ id: 'act-1', tripId: 'trip-a', updatedAt: T0, title: 'Hike' }],
    })
    .expect(200);
  addMember(db, 'trip-a', c.userId, 'viewer');

  const pullC = await pull(app, c.cookie).expect(200);
  assert.equal(pullC.body.pull.trips.length, 1, 'viewer reads the trip');
  assert.deepEqual(pullC.body.memberships, [{ tripId: 'trip-a', role: 'viewer' }]);

  const pushC = await post(app, c.cookie)
    .send({
      trips: [{ id: 'trip-a', updatedAt: T0 + 9000, name: 'Hijacked' }],
      activities: [{ id: 'act-2', tripId: 'trip-a', updatedAt: T0 + 9000, title: 'Sleeve' }],
    })
    .expect(200);
  assert.equal(pushC.body.pushed.applied.trips, 0);
  assert.equal(pushC.body.pushed.applied.activities, 0);
  assert.equal(pushC.body.pushed.rejected.length, 2);
  assert.ok(pushC.body.pushed.rejected.every((r) => r.reason === 'no-write-access'));

  // Owner's data is untouched.
  const pullA = await pull(app, a.cookie).expect(200);
  assert.equal(pullA.body.pull.trips[0].name, 'Alps');
  assert.equal(pullA.body.pull.activities.length, 1);
});

test('stranger gets nothing and cannot write', async (t) => {
  const { app, db, cleanup } = createTestApp();
  t.after(cleanup);
  const a = await signUpUser(app);
  const d = await signUpUser(app);

  await post(app, a.cookie)
    .send({
      trips: [{ id: 'trip-a', updatedAt: T0, name: 'Private' }],
      activities: [{ id: 'act-1', tripId: 'trip-a', updatedAt: T0, title: 'Secret' }],
    })
    .expect(200);

  const pullD = await pull(app, d.cookie).expect(200);
  assert.equal(pullD.body.pull.trips.length, 0);
  assert.equal(pullD.body.pull.activities.length, 0);
  assert.deepEqual(pullD.body.memberships, []);

  const pushD = await post(app, d.cookie)
    .send({ activities: [{ id: 'act-x', tripId: 'trip-a', updatedAt: T0 + 1000, title: 'Intruder' }] })
    .expect(200);
  assert.equal(pushD.body.pushed.rejected.length, 1);
});

test('child tombstones require a tripId and write access', async (t) => {
  const { app, db, cleanup } = createTestApp();
  t.after(cleanup);
  const a = await signUpUser(app);
  const b = await signUpUser(app);
  const d = await signUpUser(app);

  await post(app, a.cookie)
    .send({
      trips: [{ id: 'trip-a', updatedAt: T0, name: 'Alps' }],
      activities: [{ id: 'act-1', tripId: 'trip-a', updatedAt: T0, title: 'Hike' }],
    })
    .expect(200);
  addMember(db, 'trip-a', b.userId, 'editor');

  // Stranger: rejected (no access).
  const pushD = await post(app, d.cookie)
    .send({ deleted: [{ id: 'act-1', entityType: 'activity', tripId: 'trip-a', deletedAt: T0 + 1000 }] })
    .expect(200);
  assert.equal(pushD.body.pushed.rejected[0].reason, 'no-write-access');

  // Editor without tripId: rejected (missing-trip-id).
  const pushB = await post(app, b.cookie)
    .send({ deleted: [{ id: 'act-1', entityType: 'activity', deletedAt: T0 + 1000 }] })
    .expect(200);
  assert.equal(pushB.body.pushed.rejected[0].reason, 'missing-trip-id');

  // Editor with tripId: applied, and the tombstone propagates to the owner.
  const pushB2 = await post(app, b.cookie)
    .send({ deleted: [{ id: 'act-1', entityType: 'activity', tripId: 'trip-a', deletedAt: T0 + 2000 }] })
    .expect(200);
  assert.equal(pushB2.body.pushed.applied.deleted, 1);

  const pullA = await pull(app, a.cookie).expect(200);
  assert.equal(pullA.body.pull.activities.length, 0, 'live record gone');
  assert.equal(pullA.body.pull.deleted.length, 1);
  assert.equal(pullA.body.pull.deleted[0].id, 'act-1');
  assert.equal(pullA.body.pull.deleted[0].tripId, 'trip-a');
});

test('trip deletion tombstone reaches members; memberships drop the trip', async (t) => {
  const { app, db, cleanup } = createTestApp();
  t.after(cleanup);
  const a = await signUpUser(app);
  const b = await signUpUser(app);

  await post(app, a.cookie)
    .send({
      trips: [{ id: 'trip-a', updatedAt: T0, name: 'Alps' }],
      activities: [{ id: 'act-1', tripId: 'trip-a', updatedAt: T0, title: 'Hike' }],
    })
    .expect(200);
  addMember(db, 'trip-a', b.userId, 'editor');

  // Owner deletes the trip (client sends trip + child tombstones).
  await post(app, a.cookie)
    .send({
      deleted: [
        { id: 'trip-a', entityType: 'trip', deletedAt: T0 + 5000 },
        { id: 'act-1', entityType: 'activity', tripId: 'trip-a', deletedAt: T0 + 5000 },
      ],
    })
    .expect(200);

  // B's next sync: the trip tombstone must be visible (member rows survive
  // deletion on purpose) and memberships must no longer contain the trip, so
  // the client purges its local copy.
  const pullB = await pull(app, b.cookie).expect(200);
  assert.equal(pullB.body.pull.trips.length, 0);
  assert.deepEqual(pullB.body.memberships, [], 'deleted trip must leave memberships');
  const tombstoneIds = pullB.body.pull.deleted.map((d) => d.id).sort();
  assert.deepEqual(tombstoneIds, ['act-1', 'trip-a']);

  // Member rows survive for tombstone delivery but grant no access.
  const memberRows = db
    .prepare('SELECT COUNT(*) AS n FROM trip_members WHERE trip_id = ?')
    .get('trip-a');
  assert.equal(memberRows.n, 1);

  // B can no longer write to the deleted trip.
  const pushB = await post(app, b.cookie)
    .send({ activities: [{ id: 'act-z', tripId: 'trip-a', updatedAt: T0 + 9000, title: 'Ghost' }] })
    .expect(200);
  assert.equal(pushB.body.pushed.rejected.length, 1);
});

test('fresh membership bypasses the since-filter (join mid-life gets full history)', async (t) => {
  const { app, db, cleanup } = createTestApp();
  t.after(cleanup);
  const a = await signUpUser(app);
  const b = await signUpUser(app);

  await post(app, a.cookie)
    .send({
      trips: [{ id: 'trip-a', updatedAt: T0, name: 'Old trip' }],
      activities: [{ id: 'act-1', tripId: 'trip-a', updatedAt: T0, title: 'Ancient hike' }],
    })
    .expect(200);

  // B syncs before joining (learns nothing, sets a recent watermark).
  const early = await pull(app, b.cookie).expect(200);
  assert.equal(early.body.pull.trips.length, 0);
  const watermark = T0 + 2000;

  // A adds B as editor AFTER the trip content exists.
  addMember(db, 'trip-a', b.userId, 'editor', T0 + 3000);

  // B syncs with a watermark newer than the trip content: the fresh
  // membership must still deliver the full trip history.
  const res = await pull(app, b.cookie, `?since=${watermark}`).expect(200);
  assert.equal(res.body.pull.trips.length, 1, 'fresh membership pulls whole trip');
  assert.equal(res.body.pull.activities.length, 1);
});

test('one rejected record never fails the rest of the push', async (t) => {
  const { app, db, cleanup } = createTestApp();
  t.after(cleanup);
  const a = await signUpUser(app);
  const d = await signUpUser(app);

  await post(app, a.cookie)
    .send({ trips: [{ id: 'trip-a', updatedAt: T0, name: 'Alps' }] })
    .expect(200);

  // D pushes one record for A's trip (rejected) plus one for their own trip
  // (accepted) in the same payload.
  const res = await post(app, d.cookie)
    .send({
      trips: [{ id: 'trip-d', updatedAt: T0, name: 'D own' }],
      activities: [
        { id: 'act-bad', tripId: 'trip-a', updatedAt: T0, title: 'Nope' },
        { id: 'act-ok', tripId: 'trip-d', updatedAt: T0, title: 'Fine' },
      ],
    })
    .expect(200);

  assert.equal(res.body.pushed.applied.trips, 1);
  assert.equal(res.body.pushed.applied.activities, 1);
  assert.equal(res.body.pushed.rejected.length, 1);
  assert.equal(res.body.pushed.rejected[0].id, 'act-bad');
});

test('editor may delete the shared trip (spec: owner or editor)', async (t) => {
  const { app, db, cleanup } = createTestApp();
  t.after(cleanup);
  const a = await signUpUser(app);
  const b = await signUpUser(app);

  await post(app, a.cookie)
    .send({ trips: [{ id: 'trip-a', updatedAt: T0, name: 'Alps' }] })
    .expect(200);
  addMember(db, 'trip-a', b.userId, 'editor');

  const res = await post(app, b.cookie)
    .send({ deleted: [{ id: 'trip-a', entityType: 'trip', deletedAt: T0 + 1000 }] })
    .expect(200);
  assert.equal(res.body.pushed.applied.deleted, 1);

  const tripRow = db.prepare('SELECT id FROM trips WHERE id = ?').get('trip-a');
  assert.equal(tripRow, undefined);
});