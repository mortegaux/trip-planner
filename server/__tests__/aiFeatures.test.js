/**
 * Integration tests for the structured AI feature routes (ai-intelligence).
 *
 * Same hermetic approach as ai.test.js: the provider call runs against a local
 * stub server via GEMINI_BASE_URL, so there are no external network calls and
 * no real API key. The real AI SDK (dynamic ESM import) is exercised.
 */
'use strict';

const http = require('node:http');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createTestApp, signUpUser, request, TEST_ORIGIN } = require('./helpers');

// Built from parts so secret scanners cannot mangle literals in transit.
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

/** Start a local stub provider that replies with `text` (or runs a custom handler). */
function startStub(t, textOrHandler) {
  const handler = typeof textOrHandler === 'function' ? textOrHandler : null;
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const body = Buffer.concat(chunks).toString('utf8');
      if (handler) {
        handler(req, res, body);
      } else {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(geminiBody(textOrHandler)));
      }
    });
  });
  t.after(() => server.close());
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}/v1beta`));
  });
}

const TRIP = {
  name: 'Tokyo Trip',
  destination: 'Tokyo, Japan',
  startDate: '2026-10-01',
  endDate: '2026-10-05',
  budget: 1500,
  currency: 'USD',
};
const ACTIVITIES = [
  { id: 'a1', title: 'Senso-ji Temple', date: '2026-10-01', time: '09:00', location: 'Asakusa', category: 'Sightseeing' },
  { id: 'a2', title: 'Sushi breakfast', date: '2026-10-02', cost: 30, category: 'Food' },
];

function validBody(extra = {}) {
  return { trip: TRIP, activities: ACTIVITIES, ...extra };
}

// --- Auth + config gating -------------------------------------------------

test('feature route is rejected without a session', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);
  setStubKey();

  await request(app)
    .post('/api/ai/refine')
    .set('Origin', TEST_ORIGIN)
    .send(validBody())
    .expect(401);
});

test('feature route returns 503 when no API key is configured', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);
  const { cookie } = await signUpUser(app);
  // setupEnv() deleted the key env var.

  await request(app)
    .post('/api/ai/packing')
    .set('Cookie', cookie)
    .set('Origin', TEST_ORIGIN)
    .send(validBody())
    .expect(503);
});

test('unknown feature returns 404', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);
  const { cookie } = await signUpUser(app);
  setStubKey();

  await request(app)
    .post('/api/ai/not-a-feature')
    .set('Cookie', cookie)
    .set('Origin', TEST_ORIGIN)
    .send(validBody())
    .expect(404);
});

// --- Input validation -----------------------------------------------------

test('missing trip returns 400', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);
  const { cookie } = await signUpUser(app);
  setStubKey();

  await request(app)
    .post('/api/ai/refine')
    .set('Cookie', cookie)
    .set('Origin', TEST_ORIGIN)
    .send({ activities: ACTIVITIES })
    .expect(400);
});

test('non-array activities returns 400', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);
  const { cookie } = await signUpUser(app);
  setStubKey();

  await request(app)
    .post('/api/ai/budget')
    .set('Cookie', cookie)
    .set('Origin', TEST_ORIGIN)
    .send({ trip: TRIP, activities: 'nope' })
    .expect(400);
});

// --- Happy paths (one per feature) ----------------------------------------

const HAPPY = [
  ['refine', { activities: [], changes: [], reasoning: 'stubbed' }],
  ['packing', { items: [], notes: 'stubbed' }],
  ['budget', { estimates: [], totalEstimate: 0, budgetRead: null }],
  ['dayof', { nextUp: null, suggestions: [] }],
];

for (const [feature, data] of HAPPY) {
  test(`${feature} returns parsed data from the provider`, async (t) => {
    const { app, cleanup } = createTestApp();
    t.after(cleanup);
    const { cookie } = await signUpUser(app);

    const baseUrl = await startStub(t, JSON.stringify(data));
    setStubKey();
    process.env.GEMINI_BASE_URL = baseUrl;

    const res = await request(app)
      .post(`/api/ai/${feature}`)
      .set('Cookie', cookie)
      .set('Origin', TEST_ORIGIN)
      .send(validBody())
      .expect(200);

    assert.deepEqual(res.body.data, data);
    assert.equal(res.body.model, 'gemini-3.8-flash');
  });
}

test('refine builds the prompt from structured trip input', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);
  const { cookie } = await signUpUser(app);

  let receivedBody = '';
  const baseUrl = await startStub(t, (req, res, body) => {
    receivedBody = body;
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(geminiBody(JSON.stringify({ activities: [], changes: [], reasoning: 'x' }))));
  });
  setStubKey();
  process.env.GEMINI_BASE_URL = baseUrl;

  await request(app)
    .post('/api/ai/refine')
    .set('Cookie', cookie)
    .set('Origin', TEST_ORIGIN)
    .send(validBody({ goal: 'better pacing' }))
    .expect(200);

  // The structured trip context must be serialized into the provider prompt.
  assert.ok(receivedBody.includes('Tokyo Trip'), 'trip name should reach the prompt');
  assert.ok(receivedBody.includes('better pacing'), 'refine goal should reach the prompt');
});

// --- Output robustness ----------------------------------------------------

test('fenced JSON is parsed', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);
  const { cookie } = await signUpUser(app);

  const data = { items: [{ name: 'Umbrella', category: 'Other' }], notes: 'rainy' };
  const baseUrl = await startStub(t, '```json\n' + JSON.stringify(data) + '\n```');
  setStubKey();
  process.env.GEMINI_BASE_URL = baseUrl;

  const res = await request(app)
    .post('/api/ai/packing')
    .set('Cookie', cookie)
    .set('Origin', TEST_ORIGIN)
    .send(validBody())
    .expect(200);
  assert.deepEqual(res.body.data, data);
});

test('garbage output maps to 502', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);
  const { cookie } = await signUpUser(app);

  const baseUrl = await startStub(t, 'sorry, I cannot help with that');
  setStubKey();
  process.env.GEMINI_BASE_URL = baseUrl;

  await request(app)
    .post('/api/ai/refine')
    .set('Cookie', cookie)
    .set('Origin', TEST_ORIGIN)
    .send(validBody())
    .expect(502);
});

test('wrong output shape maps to 502', async (t) => {
  const { app, cleanup } = createTestApp();
  t.after(cleanup);
  const { cookie } = await signUpUser(app);

  // Valid JSON but missing the required top-level key for the feature.
  const baseUrl = await startStub(t, JSON.stringify({ unexpected: true }));
  setStubKey();
  process.env.GEMINI_BASE_URL = baseUrl;

  await request(app)
    .post('/api/ai/packing')
    .set('Cookie', cookie)
    .set('Origin', TEST_ORIGIN)
    .send(validBody())
    .expect(502);
});

test('provider rate limit passes its status through', async (t) => {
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
    .post('/api/ai/dayof')
    .set('Cookie', cookie)
    .set('Origin', TEST_ORIGIN)
    .send(validBody());
  assert.equal(res.status, 429);
});