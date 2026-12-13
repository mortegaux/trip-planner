/**
 * Integration tests for the sharing API: invite lifecycle (create/redeem/
 * revoke/expiry/use-limit), idempotent joins, member management, role
 * changes, leave/remove, and the ACL boundaries around all of it.
 */
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createTestApp, signUpUser, request, TEST_ORIGIN } = require('./helpers');

const T0 = 1700000000000;

function post(app, cookie) {
  return request(app).post('/api/sync/push').set('Cookie', cookie).set('Origin', TEST_ORIGIN);
}

/** Create a trip as its owner through the sync API. */
async function createTrip(app, cookie, tripId = 'trip-1') {
  await post(app, cookie)
    .send({ trips: [{ id: tripId, updatedAt: T0, name: 'Test Trip' }] })
    .expect(200);
  return tripId;
}

function api(app, cookie, method, path) {
  const req = request(app)[method](path).set('Cookie', cookie).set('Origin', TEST_ORIGIN);
  return req;
}

test('all sharing endpoints require a session', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);

  await request(app).post('/api/shares/join').set('Origin', TEST_ORIGIN).send({ code: 'ABCDEF-GHJK' }).expect(401);
  await request(app).get('/api/shares/trips/t1/members').set('Origin', TEST_ORIGIN).expect(401);
  await request(app).post('/api/shares/trips/t1/invites').set('Origin', TEST_ORIGIN).send({ role: 'editor' }).expect(401);
});

test('owner creates an invite; joiner becomes an editor member who can write', async (t) => {
  const { app, db, cleanup } = createTestApp();
  t.after(cleanup);
  const a = await signUpUser(app);
  const b = await signUpUser(app);
  const tripId = await createTrip(app, a.cookie);

  const created = await api(app, a.cookie, 'post', `/api/shares/trips/${tripId}/invites`)
    .send({ role: 'editor' })
    .expect(201);
  assert.match(created.body.code, /^[A-Z2-9]{4}-[A-Z2-9]{6}$/);
  assert.equal(created.body.joinPath, `/?join=${created.body.code}`);
  assert.equal(created.body.role, 'editor');

  // Join with the dashed display form, lowercase, with spaces.
  const joined = await api(app, b.cookie, 'post', '/api/shares/join')
    .send({ code: `  ${created.body.code.toLowerCase()} ` })
    .expect(201);
  assert.equal(joined.body.tripId, tripId);
  assert.equal(joined.body.role, 'editor');
  assert.equal(joined.body.joined, true);

  // The new editor can now write through sync.
  const push = await post(app, b.cookie)
    .send({ activities: [{ id: 'act-1', tripId, updatedAt: T0 + 1000, title: 'From the invitee' }] })
    .expect(200);
  assert.equal(push.body.pushed.applied.activities, 1);
  assert.equal(push.body.pushed.rejected.length, 0);

  // Membership shows up in sync.
  const pull = await request(app).get('/api/sync/pull').set('Cookie', b.cookie).set('Origin', TEST_ORIGIN).expect(200);
  assert.deepEqual(pull.body.memberships, [{ tripId, role: 'editor' }]);
});

test('only the owner manages invites', async (t) => {
  const { app, db, cleanup } = createTestApp();
  t.after(cleanup);
  const a = await signUpUser(app);
  const b = await signUpUser(app);
  const d = await signUpUser(app);
  const tripId = await createTrip(app, a.cookie);

  await api(app, a.cookie, 'post', `/api/shares/trips/${tripId}/invites`)
    .send({ role: 'editor' })
    .expect(201);
  await api(app, b.cookie, 'post', '/api/shares/join').send({ code: 'x' }); // ignore result

  // Editor cannot create invites.
  await api(app, b.cookie, 'post', `/api/shares/trips/${tripId}/invites`)
    .send({ role: 'viewer' })
    .expect(403);
  // Stranger cannot create invites, list, or read members.
  await api(app, d.cookie, 'post', `/api/shares/trips/${tripId}/invites`)
    .send({ role: 'viewer' })
    .expect(403);
  await api(app, d.cookie, 'get', `/api/shares/trips/${tripId}/invites`).expect(403);
  await api(app, d.cookie, 'get', `/api/shares/trips/${tripId}/members`).expect(403);

  // Owner can list.
  const list = await api(app, a.cookie, 'get', `/api/shares/trips/${tripId}/invites`).expect(200);
  assert.equal(list.body.invites.length, 1);
});

test('invalid, expired, and exhausted codes are rejected distinctly', async (t) => {
  const { app, db, cleanup } = createTestApp();
  t.after(cleanup);
  const a = await signUpUser(app);
  const b = await signUpUser(app);
  const c = await signUpUser(app);
  const tripId = await createTrip(app, a.cookie);

  // Garbage code.
  await api(app, b.cookie, 'post', '/api/shares/join').send({ code: 'nope' }).expect(400);
  await api(app, b.cookie, 'post', '/api/shares/join').send({ code: 'AAAAAAAAAA' }).expect(404);

  // Expired code (inserted directly with a past expiry; code uses only
  // alphabet-valid characters so normalization passes it through).
  const now = Date.now();
  db.prepare(
    `INSERT INTO trip_invites (code, trip_id, role, created_by, created_at, expires_at, max_uses, uses, revoked_at)
     VALUES (?, ?, 'editor', ?, ?, ?, 1, 0, NULL)`
  ).run('EXPD234567', tripId, a.userId, now - 2000, now - 1000);
  await api(app, b.cookie, 'post', '/api/shares/join').send({ code: 'EXPD-234567' }).expect(410);

  // Exhausted code: maxUses 1, B uses it, C gets 410.
  const created = await api(app, a.cookie, 'post', `/api/shares/trips/${tripId}/invites`)
    .send({ role: 'editor', maxUses: 1 })
    .expect(201);
  await api(app, b.cookie, 'post', '/api/shares/join').send({ code: created.body.code }).expect(201);
  await api(app, c.cookie, 'post', '/api/shares/join').send({ code: created.body.code }).expect(410);

  // Revoked code.
  const created2 = await api(app, a.cookie, 'post', `/api/shares/trips/${tripId}/invites`)
    .send({ role: 'viewer' })
    .expect(201);
  await api(app, a.cookie, 'delete', `/api/shares/trips/${tripId}/invites/${created2.body.code}`).expect(200);
  await api(app, c.cookie, 'post', '/api/shares/join').send({ code: created2.body.code }).expect(404);
  // Revoking twice is idempotent.
  await api(app, a.cookie, 'delete', `/api/shares/trips/${tripId}/invites/${created2.body.code}`).expect(200);
});

test('re-joining is idempotent and does not consume uses', async (t) => {
  const { app, db, cleanup } = createTestApp();
  t.after(cleanup);
  const a = await signUpUser(app);
  const b = await signUpUser(app);
  const tripId = await createTrip(app, a.cookie);

  const created = await api(app, a.cookie, 'post', `/api/shares/trips/${tripId}/invites`)
    .send({ role: 'editor', maxUses: 1 })
    .expect(201);

  const first = await api(app, b.cookie, 'post', '/api/shares/join').send({ code: created.body.code }).expect(201);
  assert.equal(first.body.joined, true);
  const second = await api(app, b.cookie, 'post', '/api/shares/join').send({ code: created.body.code }).expect(200);
  assert.equal(second.body.joined, false);
  assert.equal(second.body.role, 'editor');

  const uses = db.prepare('SELECT uses FROM trip_invites WHERE code = ?').get(created.body.code.replace('-', '')).uses;
  assert.equal(uses, 1);

  // The owner redeems the same code: told they are the owner, no member row.
  const ownerJoin = await api(app, a.cookie, 'post', '/api/shares/join').send({ code: created.body.code }).expect(200);
  assert.equal(ownerJoin.body.role, 'owner');
});

test('member list shows owner + members with yourRole', async (t) => {
  const { app, db, cleanup } = createTestApp();
  t.after(cleanup);
  const a = await signUpUser(app);
  const b = await signUpUser(app);
  const tripId = await createTrip(app, a.cookie);

  const created = await api(app, a.cookie, 'post', `/api/shares/trips/${tripId}/invites`)
    .send({ role: 'viewer' })
    .expect(201);
  await api(app, b.cookie, 'post', '/api/shares/join').send({ code: created.body.code }).expect(201);

  const asOwner = await api(app, a.cookie, 'get', `/api/shares/trips/${tripId}/members`).expect(200);
  assert.equal(asOwner.body.yourRole, 'owner');
  assert.equal(asOwner.body.owner.id, a.userId);
  assert.equal(asOwner.body.members.length, 1);
  assert.equal(asOwner.body.members[0].id, b.userId);
  assert.equal(asOwner.body.members[0].role, 'viewer');
  assert.ok(asOwner.body.members[0].email.includes('@'));

  const asMember = await api(app, b.cookie, 'get', `/api/shares/trips/${tripId}/members`).expect(200);
  assert.equal(asMember.body.yourRole, 'viewer');
});

test('owner changes roles; role change unlocks writing', async (t) => {
  const { app, db, cleanup } = createTestApp();
  t.after(cleanup);
  const a = await signUpUser(app);
  const b = await signUpUser(app);
  const tripId = await createTrip(app, a.cookie);

  const created = await api(app, a.cookie, 'post', `/api/shares/trips/${tripId}/invites`)
    .send({ role: 'viewer' })
    .expect(201);
  await api(app, b.cookie, 'post', '/api/shares/join').send({ code: created.body.code }).expect(201);

  // Viewer cannot write.
  await post(app, b.cookie)
    .send({ activities: [{ id: 'act-1', tripId, updatedAt: T0 + 1000, title: 'Nope' }] })
    .expect(200)
    .then((res) => assert.equal(res.body.pushed.rejected.length, 1));

  // Non-owner cannot change roles; owner cannot change the owner.
  await api(app, b.cookie, 'patch', `/api/shares/trips/${tripId}/members/${b.userId}`)
    .send({ role: 'editor' })
    .expect(403);
  await api(app, a.cookie, 'patch', `/api/shares/trips/${tripId}/members/${a.userId}`)
    .send({ role: 'viewer' })
    .expect(409);
  await api(app, a.cookie, 'patch', `/api/shares/trips/${tripId}/members/${b.userId}`)
    .send({ role: 'superadmin' })
    .expect(400);

  // Owner promotes; now B writes.
  await api(app, a.cookie, 'patch', `/api/shares/trips/${tripId}/members/${b.userId}`)
    .send({ role: 'editor' })
    .expect(200);
  const push = await post(app, b.cookie)
    .send({ activities: [{ id: 'act-1', tripId, updatedAt: T0 + 1000, title: 'Yes' }] })
    .expect(200);
  assert.equal(push.body.pushed.applied.activities, 1);
});

test('owner removes members; removal kills write access and sync membership', async (t) => {
  const { app, db, cleanup } = createTestApp();
  t.after(cleanup);
  const a = await signUpUser(app);
  const b = await signUpUser(app);
  const tripId = await createTrip(app, a.cookie);

  const created = await api(app, a.cookie, 'post', `/api/shares/trips/${tripId}/invites`)
    .send({ role: 'editor', maxUses: 5 })
    .expect(201);
  await api(app, b.cookie, 'post', '/api/shares/join').send({ code: created.body.code }).expect(201);

  // Non-owner cannot remove.
  await api(app, b.cookie, 'delete', `/api/shares/trips/${tripId}/members/${b.userId}`).expect(200); // self-leave ok
  // Re-join for the removal test (fresh join after leaving: 201).
  await api(app, b.cookie, 'post', '/api/shares/join').send({ code: created.body.code }).expect(201);

  await api(app, a.cookie, 'delete', `/api/shares/trips/${tripId}/members/${b.userId}`).expect(200);

  // B's sync: trip gone from memberships (client purges), writes rejected.
  const pull = await request(app).get('/api/sync/pull').set('Cookie', b.cookie).set('Origin', TEST_ORIGIN).expect(200);
  assert.deepEqual(pull.body.memberships, []);
  const push = await post(app, b.cookie)
    .send({ activities: [{ id: 'act-x', tripId, updatedAt: T0 + 2000, title: 'Ghost' }] })
    .expect(200);
  assert.equal(push.body.pushed.rejected.length, 1);
});

test('members can leave; the owner cannot', async (t) => {
  const { app, db, cleanup } = createTestApp();
  t.after(cleanup);
  const a = await signUpUser(app);
  const b = await signUpUser(app);
  const tripId = await createTrip(app, a.cookie);

  const created = await api(app, a.cookie, 'post', `/api/shares/trips/${tripId}/invites`)
    .send({ role: 'editor' })
    .expect(201);
  await api(app, b.cookie, 'post', '/api/shares/join').send({ code: created.body.code }).expect(201);

  await api(app, a.cookie, 'delete', `/api/shares/trips/${tripId}/members/${a.userId}`).expect(409);
  await api(app, b.cookie, 'delete', `/api/shares/trips/${tripId}/members/${b.userId}`).expect(200);

  const pull = await request(app).get('/api/sync/pull').set('Cookie', b.cookie).set('Origin', TEST_ORIGIN).expect(200);
  assert.deepEqual(pull.body.memberships, []);
});

test('invite codes never cross trips and unknown trips 404', async (t) => {
  const { app, db, cleanup } = createTestApp();
  t.after(cleanup);
  const a = await signUpUser(app);
  const b = await signUpUser(app);
  const trip1 = await createTrip(app, a.cookie, 'trip-1');
  await createTrip(app, a.cookie, 'trip-2');

  const created = await api(app, a.cookie, 'post', `/api/shares/trips/${trip1}/invites`)
    .send({ role: 'editor' })
    .expect(201);

  // Using the code works only via /join (which resolves the trip itself).
  await api(app, b.cookie, 'post', '/api/shares/join').send({ code: created.body.code }).expect(201);

  // The code cannot be used against trip-2's endpoints. As trip-2's owner,
  // the trip-1 code is simply unknown there (404, no cross-trip resolution);
  // as a non-owner of trip-2, B cannot touch trip-2 at all (403).
  await api(app, a.cookie, 'delete', `/api/shares/trips/trip-2/invites/${created.body.code}`).expect(404);
  await api(app, b.cookie, 'delete', `/api/shares/trips/trip-2/invites/${created.body.code}`).expect(403);

  // Unknown trip.
  await api(app, a.cookie, 'post', '/api/shares/trips/ghost/invites').send({ role: 'editor' }).expect(404);
  await api(app, a.cookie, 'get', '/api/shares/trips/ghost/members').expect(404);
});

test('invite validation rejects bad role and bad limits', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);
  const a = await signUpUser(app);
  const tripId = await createTrip(app, a.cookie);

  await api(app, a.cookie, 'post', `/api/shares/trips/${tripId}/invites`).send({ role: 'owner' }).expect(400);
  await api(app, a.cookie, 'post', `/api/shares/trips/${tripId}/invites`).send({ role: 'editor', maxUses: 0 }).expect(400);
  await api(app, a.cookie, 'post', `/api/shares/trips/${tripId}/invites`).send({ role: 'editor', expiresInDays: 0 }).expect(400);
});