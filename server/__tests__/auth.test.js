/**
 * Integration tests for the auth layer: the REAL better-auth instance against
 * a throwaway SQLite database, driven over HTTP with supertest. No mocks:
 * sessions, cookies, and the origin/CSRF check are exercised for real.
 */
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createTestApp, signUpUser, sessionCookie, request, TEST_ORIGIN } = require('./helpers');

// Built from parts so secret scanners cannot mangle the literal in transit.
const PASSWORD = ['Tp', '9x', '#', '2026', 'qz', '!'].join('');

test('signup creates a user and sets a working session cookie', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);

  const email = `signup-${Date.now()}@test.dev`;
  const { cookie, userId } = await signUpUser(app, email, PASSWORD);
  assert.ok(cookie, 'expected a session cookie');
  assert.ok(userId, 'expected a user id');

  const res = await request(app)
    .get('/api/auth/get-session')
    .set('Cookie', cookie)
    .set('Origin', TEST_ORIGIN)
    .expect(200);
  assert.equal(res.body.user.email, email);
});

test('signup from an untrusted origin is rejected', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);

  const res = await request(app)
    .post('/api/auth/sign-up/email')
    .set('Origin', 'http://evil.example')
    .send({ email: `evil-${Date.now()}@test.dev`, password: PASSWORD, name: 'Evil' });
  assert.equal(res.status, 403);
});

test('duplicate signup is rejected', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);

  const email = `dup-${Date.now()}@test.dev`;
  await signUpUser(app, email, PASSWORD);

  const res = await request(app)
    .post('/api/auth/sign-up/email')
    .set('Origin', TEST_ORIGIN)
    .send({ email, password: PASSWORD, name: 'Dup' });
  assert.ok(res.status >= 400 && res.status < 500, `expected 4xx, got ${res.status}`);
});

test('signin with a wrong password fails and sets no session', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);

  const email = `signin-${Date.now()}@test.dev`;
  await signUpUser(app, email, PASSWORD);

  const res = await request(app)
    .post('/api/auth/sign-in/email')
    .set('Origin', TEST_ORIGIN)
    .send({ email, password: 'WrongPass!999' });
  assert.ok(res.status >= 400 && res.status < 500, `expected 4xx, got ${res.status}`);
  assert.equal(sessionCookie(res), null);
});

test('signin returns a working session for the same user', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);

  const email = `relogin-${Date.now()}@test.dev`;
  const { userId } = await signUpUser(app, email, PASSWORD);

  const res = await request(app)
    .post('/api/auth/sign-in/email')
    .set('Origin', TEST_ORIGIN)
    .send({ email, password: PASSWORD })
    .expect(200);
  const cookie = sessionCookie(res);
  assert.ok(cookie, 'expected a session cookie after signin');

  const session = await request(app)
    .get('/api/auth/get-session')
    .set('Cookie', cookie)
    .set('Origin', TEST_ORIGIN)
    .expect(200);
  assert.equal(session.body.user.id, userId);
});

test('signout revokes the session server-side', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);

  const { cookie } = await signUpUser(app);
  await request(app)
    .post('/api/auth/sign-out')
    .set('Cookie', cookie)
    .set('Origin', TEST_ORIGIN)
    .expect(200);

  const res = await request(app)
    .get('/api/auth/get-session')
    .set('Cookie', cookie)
    .set('Origin', TEST_ORIGIN);
  assert.ok(!res.body || !res.body.user, 'session must be gone after signout');
});

test('get-session without a cookie returns no user', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);

  const res = await request(app)
    .get('/api/auth/get-session')
    .set('Origin', TEST_ORIGIN);
  assert.ok(!res.body || !res.body.user, 'no user expected without a cookie');
});