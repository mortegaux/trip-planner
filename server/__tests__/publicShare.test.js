/**
 * Integration tests for the zero-account public share snapshot routes.
 *
 * No auth anywhere: the unguessable link token IS the credential, and
 * revocation is gated by a separate management token (X-Manage-Token).
 * Unknown, revoked, expired, and malformed tokens all return the SAME 404
 * shape so the API can never be used to enumerate valid links.
 */
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createTestApp, request, TEST_ORIGIN } = require('./helpers');

const NOT_FOUND = { error: 'This link is no longer available' };
const TOKEN_RE = /^[A-Z2-9]{4}(-[A-Z2-9]{4}){5}$/;

const TRIP = {
  name: 'Tokyo Trip',
  destination: 'Tokyo, Japan',
  startDate: '2026-10-01',
  endDate: '2026-10-05',
  budget: 1500,
  currency: 'USD',
  notes: 'private trip notes',
  userId: 'user-secret-123',
};

const ACTIVITIES = [
  {
    id: 'a1',
    title: 'Senso-ji Temple',
    date: '2026-10-01',
    time: '09:00',
    location: 'Asakusa',
    category: 'Sightseeing',
    duration: 120,
    notes: 'arrive early',
    cost: 0,
    lat: 35.7148,
    lng: 139.7967,
    documents: [{ id: 'doc-1', name: 'passport scan' }],
    userId: 'user-secret-123',
  },
  {
    id: 'a2',
    title: 'Sushi breakfast',
    date: '2026-10-01',
    time: '07:30',
    location: 'Tsukiji',
    category: 'Food',
    budget: 50,
  },
  {
    id: 'a3',
    title: 'TeamLab',
    date: '2026-09-30',
    time: '19:00',
    location: 'Odaiba',
    category: 'Culture',
  },
];

/** Create a snapshot link; returns { token, manageToken, path, link }. */
async function createLink(app, body = {}) {
  const res = await request(app)
    .post('/api/public/trips')
    .set('Origin', TEST_ORIGIN)
    .send({ trip: TRIP, activities: ACTIVITIES, ...body })
    .expect(201);
  return res.body;
}

/** Recursively assert that no forbidden key appears anywhere in a payload. */
function assertNoLeaks(value) {
  const forbidden = ['notes', 'cost', 'budget', 'lat', 'lng', 'documents', 'userId'];
  if (Array.isArray(value)) {
    for (const item of value) assertNoLeaks(item);
    return;
  }
  if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) {
      assert.ok(!forbidden.includes(key), `forbidden key leaked: ${key}`);
      assertNoLeaks(value[key]);
    }
  }
}

// --- Creation ---------------------------------------------------------------

test('POST /api/public/trips creates a formatted link', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);

  const res = await request(app)
    .post('/api/public/trips')
    .set('Origin', TEST_ORIGIN)
    .send({ trip: TRIP, activities: ACTIVITIES })
    .expect(201);

  assert.ok(res.body.link, 'response should include link');
  assert.match(res.body.link.token, TOKEN_RE);
  assert.equal(res.body.link.token.replace(/-/g, '').length, 24);
  assert.equal(typeof res.body.link.createdAt, 'number');
  assert.equal(res.body.link.expiresAt, null);
  assert.equal(res.body.path, `/view/${res.body.link.token}`);
  assert.equal(typeof res.body.manageToken, 'string');
  assert.ok(res.body.manageToken.length > 0);
});

// --- Retrieval --------------------------------------------------------------

test('GET returns allowlisted snapshot with privacy headers and sorting', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);

  const { link } = await createLink(app);

  const res = await request(app)
    .get(`/api/public/trips/${link.token}`)
    .expect(200);

  assert.equal(res.headers['cache-control'], 'no-store');
  assert.equal(res.headers['x-robots-tag'], 'noindex, nofollow');

  // Trip header is limited to the allowlisted fields.
  assert.deepEqual(res.body.trip, {
    name: 'Tokyo Trip',
    destination: 'Tokyo, Japan',
    startDate: '2026-10-01',
    endDate: '2026-10-05',
  });

  // Days sorted ascending by date; activities sorted ascending by time.
  assert.deepEqual(
    res.body.days.map((d) => d.date),
    ['2026-09-30', '2026-10-01']
  );
  assert.deepEqual(
    res.body.days[1].activities.map((a) => a.title),
    ['Sushi breakfast', 'Senso-ji Temple']
  );

  // Nothing beyond the allowlist ever leaves the server.
  assertNoLeaks(res.body);
  for (const day of res.body.days) {
    for (const activity of day.activities) {
      assert.deepEqual(Object.keys(activity).sort(), [
        'category',
        'date',
        'duration',
        'location',
        'time',
        'title',
      ]);
    }
  }
});

// --- Creation validation ----------------------------------------------------

test('POST rejects missing/empty trip name', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);

  await request(app)
    .post('/api/public/trips')
    .set('Origin', TEST_ORIGIN)
    .send({ activities: [] })
    .expect(400);

  await request(app)
    .post('/api/public/trips')
    .set('Origin', TEST_ORIGIN)
    .send({ trip: { name: '   ' }, activities: [] })
    .expect(400);
});

test('POST rejects non-array activities', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);

  await request(app)
    .post('/api/public/trips')
    .set('Origin', TEST_ORIGIN)
    .send({ trip: TRIP, activities: 'nope' })
    .expect(400);
});

test('POST rejects more than 500 activities', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);

  const many = Array.from({ length: 501 }, (_, i) => ({ title: `A${i}`, date: '2026-10-01' }));
  await request(app)
    .post('/api/public/trips')
    .set('Origin', TEST_ORIGIN)
    .send({ trip: TRIP, activities: many })
    .expect(400);
});

test('POST rejects invalid expiresInDays', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);

  for (const expiresInDays of [0, 1.5, 400]) {
    await request(app)
      .post('/api/public/trips')
      .set('Origin', TEST_ORIGIN)
      .send({ trip: TRIP, activities: [], expiresInDays })
      .expect(400);
  }
});

test('POST accepts a valid expiresInDays', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);

  const before = Date.now();
  const { link } = await createLink(app, { expiresInDays: 30 });
  assert.equal(typeof link.expiresAt, 'number');
  assert.ok(link.expiresAt >= before + 30 * 86400000 - 5000);
  assert.ok(link.expiresAt <= Date.now() + 30 * 86400000 + 5000);
});

// --- Revocation -------------------------------------------------------------

test('DELETE without or with a wrong manage token returns uniform 404', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);

  const { link } = await createLink(app);

  const missing = await request(app)
    .delete(`/api/public/trips/${link.token}`)
    .expect(404);
  assert.deepEqual(missing.body, NOT_FOUND);

  const wrong = await request(app)
    .delete(`/api/public/trips/${link.token}`)
    .set('X-Manage-Token', 'WRONG-MANAGE-TOKEN')
    .expect(404);
  assert.deepEqual(wrong.body, NOT_FOUND);

  // The link must still work after failed revocation attempts.
  await request(app).get(`/api/public/trips/${link.token}`).expect(200);
});

test('DELETE with the real manage token revokes idempotently', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);

  const { link, manageToken } = await createLink(app);

  const first = await request(app)
    .delete(`/api/public/trips/${link.token}`)
    .set('X-Manage-Token', manageToken)
    .expect(200);
  assert.deepEqual(first.body, { revoked: true });

  // Idempotent: a second delete with the same token still succeeds.
  const second = await request(app)
    .delete(`/api/public/trips/${link.token}`)
    .set('X-Manage-Token', manageToken)
    .expect(200);
  assert.deepEqual(second.body, { revoked: true });

  // The snapshot is gone for everyone afterwards.
  const gone = await request(app).get(`/api/public/trips/${link.token}`).expect(404);
  assert.deepEqual(gone.body, NOT_FOUND);
});

// --- Uniform 404s -----------------------------------------------------------

test('expired snapshots return uniform 404', async (t) => {
  const { app, db, cleanup } = createTestApp();
  t.after(cleanup);

  const { link } = await createLink(app);
  db.prepare('UPDATE public_snapshots SET expires_at = ? WHERE token = ?').run(
    Date.now() - 1000,
    link.token.replace(/-/g, '')
  );

  const res = await request(app).get(`/api/public/trips/${link.token}`).expect(404);
  assert.deepEqual(res.body, NOT_FOUND);
});

test('malformed tokens return uniform 404', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);

  for (const token of ['TOOSHORT', 'A'.repeat(25), '0', 'L']) {
    const res = await request(app).get(`/api/public/trips/${token}`).expect(404);
    assert.deepEqual(res.body, NOT_FOUND);
  }
});

test('lowercase/hyphenless tokens normalize on GET and DELETE', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);

  const { link, manageToken } = await createLink(app);
  const raw = link.token.replace(/-/g, '').toLowerCase();

  const res = await request(app).get(`/api/public/trips/${raw}`).expect(200);
  assert.equal(res.body.trip.name, 'Tokyo Trip');

  const del = await request(app)
    .delete(`/api/public/trips/${raw}`)
    .set('X-Manage-Token', manageToken)
    .expect(200);
  assert.deepEqual(del.body, { revoked: true });

  await request(app).get(`/api/public/trips/${link.token}`).expect(404);
});

// --- Origin handling ---------------------------------------------------------

test('same-origin POST succeeds even when not in TRUSTED_ORIGINS', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);

  // Listen on an ephemeral port so Origin can match Host exactly.
  // TEST_ORIGIN (tripplanner.test) is NOT the request host here.
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();

  await request(`http://127.0.0.1:${port}`)
    .post('/api/public/trips')
    .set('Origin', `http://127.0.0.1:${port}`)
    .send({ trip: TRIP, activities: ACTIVITIES })
    .expect(201);
});

test('cross-origin untrusted Origin returns 403', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);

  await request(app)
    .post('/api/public/trips')
    .set('Origin', 'http://evil.example.com')
    .send({ trip: TRIP, activities: ACTIVITIES })
    .expect(403);
});
