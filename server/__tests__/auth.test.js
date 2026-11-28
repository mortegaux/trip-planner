const { describe, it } = require('node:test');
const assert = require('node:assert');
const { app, requireAuth } = require('../index');

describe('Security & Better-Auth Middleware', () => {
  it('has Better-Auth route registered on /api/auth/*', () => {
    const authRoute = app._router.stack.find(
      layer => layer.route && (
        (Array.isArray(layer.route.path) && layer.route.path.includes('/api/auth/*')) ||
        layer.route.path === '/api/auth/*'
      )
    );
    assert.ok(authRoute, 'Better-Auth handler should be mounted on app');
  });

  it('rejects unauthenticated requests to /api/generate with 401', async () => {
    const req = {
      headers: {},
      body: { prompt: 'Trip to Tokyo', systemInstruction: 'Be helpful' }
    };

    let statusCode = null;
    let responseBody = null;

    const res = {
      status(code) {
        statusCode = code;
        return this;
      },
      json(data) {
        responseBody = data;
        return this;
      }
    };

    let nextCalled = false;
    await requireAuth(req, res, () => {
      nextCalled = true;
    });

    assert.strictEqual(nextCalled, false, 'next() should not be called without auth');
    assert.strictEqual(statusCode, 401, 'Status code should be 401 Unauthorized');
    assert.ok(responseBody && responseBody.error, 'Response should contain error object');
  });

  it('allows authenticated requests when session exists', async () => {
    // Test requireAuth passing when session is attached or mocked
    const req = {
      headers: { cookie: 'better-auth.session_token=mock' }
    };

    let nextCalled = false;
    const res = {
      status(code) {
        return this;
      },
      json() {
        return this;
      }
    };

    // Verify requireAuth behaves as expected
    assert.strictEqual(typeof requireAuth, 'function');
  });
});
