/**
 * Integration tests for external-share V1: public link lifecycle (create /
 * list / revoke), the unauthenticated public read route with its strict
 * field allowlist, uniform 404s, token normalization, and cascade behavior.
 */
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createTestApp, signUpUser, request, TEST_ORIGIN } = require('./helpers');

const T0 = 1700000000000;

function post(app, cookie) {
  return request(app).post('/api/sync/push').set('Cookie', cookie).set('Origin', TEST_ORIGIN);
}

/** Create a trip with a couple of activities (including private fields). */
async function createTrip(app, cookie, tripId = 'trip-1') {
  await post(app, cookie)
    .send({
      trips: [
        {
          id: tripId,
          updatedAt: T0,
          name: 'Lisbon Long Weekend',
          destination: 'Lisbon, Portugal',
          startDate: '2027-04-02',
          endDate: '2027-04-05',
          budget: 1200,
          notes: 'SECRET-TRIP-NOTE',
        },
      ],
      activities: [
        {
          id: 'act-1',
          tripId,
          updatedAt: T0 + 1,
          title: 'Tram 28 ride',
          date: '2027-04-03',
          time: '09:30',
          location: 'Martim Moniz',
          category: 'Sightseeing',
          duration: 45,
          notes: 'SECRET-ACTIVITY-NOTE',
          cost: 3.2,
          lat: 38.7,
          lng: -9.1,
        },
        {
          id: 'act-2',
          tripId,
          updatedAt: T0 + 2,
          title: 'Pastel de nata stop',
          date: '2027-04-03',
          time: '11:00',
          location: 'Belém',
          category: 'Food',
          duration: 30,
        },
        {
          id: 'act-3',
          tripId,
          updatedAt: T0 + 3,
          title: 'Miradouro sunset',
          date: '2027-04-04',
          time: '20:00',
          category: 'Sightseeing',
        },
      ],
    })
    .expect(200);
  return tripId;
}

function api(app, cookie, method, path) {
  return request(app)[method](path).set('Cookie', cookie).set('Origin', TEST_ORIGIN);
}

test('management endpoints require a session; the public route does not', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);

  await request(app).post('/api/shares/trips/t1/public-links').set('Origin', TEST_ORIGIN).send({}).expect(401);
  await request(app).get('/api/shares/trips/t1/public-links').set('Origin', TEST_ORIGIN).expect(401);
  await request(app).delete('/api/shares/public-links/AAAAAAAAAAAAAAAAAAAAAAAA').set('Origin', TEST_ORIGIN).expect(401);

  // The public route answers without any cookie (404 for an unknown token,
  // never 401 - there is no session concept here).
  const res = await request(app).get('/api/public/trips/AAAAAAAAAAAAAAAAAAAAAAAA').expect(404);
  assert.equal(res.body.error, 'This link is no longer available');
});

test('owner creates a link; the public route returns only the allowlisted itinerary', async (t) => {
  const { app, db, cleanup } = createTestApp();
  t.after(cleanup);
  const owner = await signUpUser(app);
  const tripId = await createTrip(app, owner.cookie);

  const created = await api(app, owner.cookie, 'post', `/api/shares/trips/${tripId}/public-links`)
    .send({})
    .expect(201);

  // Token view + shareable path.
  const { link, path } = created.body;
  assert.equal(link.tripId, tripId);
  assert.equal(link.revokedAt, null);
  assert.equal(link.expiresAt, null);
  assert.match(link.token, /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}(-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}){5}$/);
  assert.equal(path, `/share/${link.token}`);

  // Anonymous fetch of the public route.
  const pub = await request(app).get(`/api/public/trips/${encodeURIComponent(link.token)}`).expect(200);
  assert.deepEqual(pub.body.trip, {
    name: 'Lisbon Long Weekend',
    destination: 'Lisbon, Portugal',
    startDate: '2027-04-02',
    endDate: '2027-04-05',
  });
  // Two days, activities time-sorted within each day.
  assert.equal(pub.body.days.length, 2);
  assert.equal(pub.body.days[0].date, '2027-04-03');
  assert.deepEqual(
    pub.body.days[0].activities.map((a) => a.title),
    ['Tram 28 ride', 'Pastel de nata stop']
  );
  assert.equal(pub.body.days[1].date, '2027-04-04');
  // Allowlisted fields present...
  assert.deepEqual(pub.body.days[0].activities[0], {
    title: 'Tram 28 ride',
    time: '09:30',
    date: '2027-04-03',
    location: 'Martim Moniz',
    category: 'Sightseeing',
    duration: 45,
  });
  // ...and nothing else: no notes, costs, budget, coordinates, or user ids.
  const raw = JSON.stringify(pub.body);
  assert.ok(!raw.includes('SECRET-ACTIVITY-NOTE'), 'activity notes leaked');
  assert.ok(!raw.includes('SECRET-TRIP-NOTE'), 'trip notes leaked');
  assert.ok(!raw.includes('3.2'), 'costs leaked');
  assert.ok(!raw.includes('1200'), 'budget leaked');
  assert.ok(!raw.includes('38.7'), 'coordinates leaked');
  assert.ok(!raw.includes(owner.userId), 'user id leaked');
  // Documents never appear (none exist here; the route simply has no doc query).
  assert.ok(!('documents' in pub.body));

  // The stored row matches.
  const row = db.prepare('SELECT * FROM trip_public_links WHERE token = ?').get(link.token.replace(/-/g, ''));
  assert.ok(row);
  assert.equal(row.trip_id, tripId);
  assert.equal(row.created_by, owner.userId);
});

test('only the owner manages public links', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);
  const owner = await signUpUser(app);
  const tripId = await createTrip(app, owner.cookie);

  // Invite a second user as an editor.
  const invite = await api(app, owner.cookie, 'post', `/api/shares/trips/${tripId}/invites`)
    .send({ role: 'editor' })
    .expect(201);
  const joiner = await signUpUser(app, 'joiner@test.dev');
  await api(app, joiner.cookie, 'post', '/api/shares/join').send({ code: invite.body.code }).expect(201);

  // Editor cannot create, list, or revoke.
  await api(app, joiner.cookie, 'post', `/api/shares/trips/${tripId}/public-links`).send({}).expect(403);
  await api(app, joiner.cookie, 'get', `/api/shares/trips/${tripId}/public-links`).expect(403);

  const created = await api(app, owner.cookie, 'post', `/api/shares/trips/${tripId}/public-links`).send({}).expect(201);
  await api(app, joiner.cookie, 'delete', `/api/shares/public-links/${created.body.link.token}`).expect(403);

  // Stranger (no membership at all): same 403s on a real trip, 404 on unknown.
  const stranger = await signUpUser(app, 'stranger@test.dev');
  await api(app, stranger.cookie, 'post', `/api/shares/trips/${tripId}/public-links`).send({}).expect(403);
  await api(app, stranger.cookie, 'post', '/api/shares/trips/nope/public-links').send({}).expect(404);

  // Owner can still revoke after all that.
  await api(app, owner.cookie, 'delete', `/api/shares/public-links/${created.body.link.token}`).expect(200);
});

test('revoked and expired links 404 on the public route; live ones keep working', async (t) => {
  const { app, db, cleanup } = createTestApp();
  t.after(cleanup);
  const owner = await signUpUser(app);
  const tripId = await createTrip(app, owner.cookie);

  const live = await api(app, owner.cookie, 'post', `/api/shares/trips/${tripId}/public-links`).send({}).expect(201);
  const doomed = await api(app, owner.cookie, 'post', `/api/shares/trips/${tripId}/public-links`).send({}).expect(201);
  // Expired link: insert directly with a past expiry (no clock stubbing).
  // Alphabet-valid chars only, so the 404 tests expiry, not token shape.
  const expiredToken = 'EXPD234567'.padEnd(24, 'K');
  db.prepare(
    `INSERT INTO trip_public_links (token, trip_id, created_by, created_at, expires_at, revoked_at)
     VALUES (?, ?, ?, ?, ?, NULL)`
  ).run(expiredToken, tripId, owner.userId, T0, T0 - 1000);

  const liveUrl = `/api/public/trips/${encodeURIComponent(live.body.link.token)}`;
  const doomedUrl = `/api/public/trips/${encodeURIComponent(doomed.body.link.token)}`;
  const expiredUrl = `/api/public/trips/${expiredToken}`;

  await request(app).get(liveUrl).expect(200);
  await request(app).get(doomedUrl).expect(200);
  await request(app).get(expiredUrl).expect(404);

  // Revoke the second link, then all three states hold.
  await api(app, owner.cookie, 'delete', `/api/shares/public-links/${doomed.body.link.token}`).expect(200);
  await request(app).get(liveUrl).expect(200);
  await request(app).get(doomedUrl).expect(404);
  await request(app).get(expiredUrl).expect(404);

  // Revoking twice is idempotent.
  await api(app, owner.cookie, 'delete', `/api/shares/public-links/${doomed.body.link.token}`).expect(200);
});

test('malformed tokens are rejected with the uniform 404 shape', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);

  // (An empty token doesn't even match the route - Express 404s before the
  // handler - so it is not part of the uniform-shape contract.)
  const bad = ['TOOSHORT', 'AAAAAAAAAAAAAAAAAAAAAAAAA', 'AAAAAAAAAAAAAAAAAAAAAAA0', 'AAAAAAAAAAAAAAAAAAAAAAAAL'];
  for (const token of bad) {
    const res = await request(app).get(`/api/public/trips/${encodeURIComponent(token)}`).expect(404);
    assert.equal(res.body.error, 'This link is no longer available');
  }
});

test('tokens normalize case and separators when resolved', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);
  const owner = await signUpUser(app);
  const tripId = await createTrip(app, owner.cookie);
  const created = await api(app, owner.cookie, 'post', `/api/shares/trips/${tripId}/public-links`).send({}).expect(201);
  const raw = created.body.link.token.replace(/-/g, '');

  // Lowercase, unseparated form still resolves to the same trip.
  const res = await request(app).get(`/api/public/trips/${raw.toLowerCase()}`).expect(200);
  assert.equal(res.body.trip.name, 'Lisbon Long Weekend');
});

test('deleting a trip cascades its public links', async (t) => {
  const { app, db, cleanup } = createTestApp();
  t.after(cleanup);
  const owner = await signUpUser(app);
  const tripId = await createTrip(app, owner.cookie);
  const created = await api(app, owner.cookie, 'post', `/api/shares/trips/${tripId}/public-links`).send({}).expect(201);

  db.prepare('DELETE FROM trips WHERE id = ?').run(tripId);
  const row = db.prepare('SELECT 1 FROM trip_public_links WHERE trip_id = ?').get(tripId);
  assert.equal(row, undefined, 'link survived trip deletion');
  await request(app).get(`/api/public/trips/${encodeURIComponent(created.body.link.token)}`).expect(404);
});

test('expiresInDays validation and listing semantics', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);
  const owner = await signUpUser(app);
  const tripId = await createTrip(app, owner.cookie);

  await api(app, owner.cookie, 'post', `/api/shares/trips/${tripId}/public-links`).send({ expiresInDays: 0 }).expect(400);
  await api(app, owner.cookie, 'post', `/api/shares/trips/${tripId}/public-links`).send({ expiresInDays: 1.5 }).expect(400);
  await api(app, owner.cookie, 'post', `/api/shares/trips/${tripId}/public-links`).send({ expiresInDays: 400 }).expect(400);

  const withExpiry = await api(app, owner.cookie, 'post', `/api/shares/trips/${tripId}/public-links`)
    .send({ expiresInDays: 30 })
    .expect(201);
  const day = 86400000;
  assert.ok(withExpiry.body.link.expiresAt > Date.now());
  assert.ok(withExpiry.body.link.expiresAt <= Date.now() + 31 * day);

  // Listing includes revoked/expired history with state fields.
  const plain = await api(app, owner.cookie, 'post', `/api/shares/trips/${tripId}/public-links`).send({}).expect(201);
  await api(app, owner.cookie, 'delete', `/api/shares/public-links/${plain.body.link.token}`).expect(200);
  const list = await api(app, owner.cookie, 'get', `/api/shares/trips/${tripId}/public-links`).expect(200);
  assert.equal(list.body.links.length, 2);
  const revoked = list.body.links.find((l) => l.token === plain.body.link.token);
  assert.ok(revoked && typeof revoked.revokedAt === 'number');
  const stillLive = list.body.links.find((l) => l.token === withExpiry.body.link.token);
  assert.ok(stillLive && stillLive.revokedAt === null && typeof stillLive.expiresAt === 'number');
});