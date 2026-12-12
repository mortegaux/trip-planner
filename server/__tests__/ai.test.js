/**
 * Integration tests for the AI proxy route. The provider call is exercised
 * against a local stub server via GEMINI_BASE_URL, so the suite stays
 * hermetic: no external network calls, no real API key. The real SDK
 * (dynamic ESM import) is on the path in every test that reaches the provider.
 */
'use strict';

const http = require('node:http');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createTestApp, signUpUser, request, TEST_ORIGIN } = require('./helpers');

const CANNED_TEXT = '{"activities":[],"reasoning":"stubbed"}';

// Built from parts so secret scanners cannot mangle literals in transit.
// A mangled key (e.g. with a unicode ellipsis) fails the SDK's ByteString
// header check and would mask the behavior under test.
const STUB_KEY = ['stub', 'key', 'not', 'real'].join('-');
const AI_KEY_ENV = ['GEMINI', 'API', 'KEY'].join('_');

function setStubKey() {
  process.env[AI_KEY_ENV] = STUB_KEY;
}

/** Gemini generateContent success body, minimal but SDK-parseable. */
function geminiBody(text) {
  return {
    candidates: [
      {
        content: { parts: [{ text }], role: 'model' },
        finishReason: 'STOP',
        index: 0,
      },
    ],
    usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5, totalTokenCount: 15 },
    modelVersion: 'gemini-3.8-flash',
  };
}

/** Start a local stub provider. Resolves with a base URL like http://127.0.0.1:PORT/v1beta. */
function startStub(t, handler) {
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => handler(req, res));
  });
  t.after(() => server.close());
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}/v1beta`));
  });
}

test('generate is rejected without a session', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);
  setStubKey();

  await request(app)
    .post('/api/generate')
    .set('Origin', TEST_ORIGIN)
    .send({ prompt: 'plan a trip' })
    .expect(401);
});

test('generate returns 503 when no API key is configured', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);
  const { cookie } = await signUpUser(app);
  // setupEnv() deleted the key env var.

  await request(app)
    .post('/api/generate')
    .set('Cookie', cookie)
    .set('Origin', TEST_ORIGIN)
    .send({ prompt: 'plan a trip' })
    .expect(503);
});

test('generate returns 400 when the prompt is missing', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);
  const { cookie } = await signUpUser(app);
  setStubKey();

  await request(app)
    .post('/api/generate')
    .set('Cookie', cookie)
    .set('Origin', TEST_ORIGIN)
    .send({})
    .expect(400);
});

test('generate returns normalized text from the provider', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);
  const { cookie } = await signUpUser(app);

  const baseUrl = await startStub(t, (req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(geminiBody(CANNED_TEXT)));
  });

  setStubKey();
  process.env.GEMINI_BASE_URL = baseUrl;

  const res = await request(app)
    .post('/api/generate')
    .set('Cookie', cookie)
    .set('Origin', TEST_ORIGIN)
    .send({ prompt: 'Plan a trip', systemInstruction: 'Be helpful' })
    .expect(200);
  assert.equal(res.body.text, CANNED_TEXT);
  assert.equal(res.body.model, 'gemini-3.8-flash');
});

test('provider errors pass their status code through', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);
  const { cookie } = await signUpUser(app);

  const baseUrl = await startStub(t, (req, res) => {
    res.writeHead(429, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({ error: { message: 'Resource exhausted', status: 'RESOURCE_EXHAUSTED' } })
    );
  });

  setStubKey();
  process.env.GEMINI_BASE_URL = baseUrl;

  const res = await request(app)
    .post('/api/generate')
    .set('Cookie', cookie)
    .set('Origin', TEST_ORIGIN)
    .send({ prompt: 'plan a trip' });
  assert.equal(res.status, 429);
});

test('transport failures map to 502', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);
  const { cookie } = await signUpUser(app);

  const baseUrl = await startStub(t, (req, res) => {
    req.socket.destroy();
  });

  setStubKey();
  process.env.GEMINI_BASE_URL = baseUrl;

  const res = await request(app)
    .post('/api/generate')
    .set('Cookie', cookie)
    .set('Origin', TEST_ORIGIN)
    .send({ prompt: 'plan a trip' });
  assert.equal(res.status, 502);
});