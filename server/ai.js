/**
 * Trip Planner AI proxy (server side).
 *
 * Built on the Vercel AI SDK per the standing rule in CLAUDE.md: the SDK owns
 * provider wiring, retries, and response normalization; no hand-rolled
 * provider HTTP. The Gemini API key lives only here (GEMINI_API_KEY) and is
 * never sent to the client.
 *
 * AI SDK 7 is ESM-only while this server is CommonJS, so the SDK is loaded
 * lazily via dynamic import() and cached.
 */
'use strict';

const express = require('express');

const { getFeature, parseAIJSON } = require('./aiFeatures');

const DEFAULT_MODEL = 'gemini-3.8-flash';

let sdkPromise = null;
function loadAiSdk() {
  if (!sdkPromise) {
    sdkPromise = Promise.all([import('ai'), import('@ai-sdk/google')]);
  }
  return sdkPromise;
}

/**
 * Default provider call, extracted so tests can inject a fake.
 * @param {{ apiKey: string, baseURL?: string, model: string, prompt: string, systemInstruction?: string }} opts
 * @returns {Promise<{ text: string }>}
 */
async function generateWithGoogle({ apiKey, baseURL, model, prompt, systemInstruction }) {
  const [{ generateText }, { createGoogle }] = await loadAiSdk();
  const provider = createGoogle({ apiKey, ...(baseURL ? { baseURL } : {}) });

  // AI SDK 7 rejects role:"system" messages; the system instruction goes in
  // the dedicated `instructions` option.
  const result = await generateText({
    model: provider(model),
    prompt: String(prompt),
    ...(systemInstruction ? { instructions: String(systemInstruction) } : {}),
    // The Magic Wand consumes JSON; enforce it at the provider level.
    responseFormat: { type: 'json' },
  });
  return { text: result.text ?? '' };
}

/**
 * The AI SDK wraps provider failures in AI_RetryError (with .lastError /
 * .errors), hiding the underlying APICallError.statusCode. Walk the chain so
 * rate limits and bad requests surface with their real status.
 */
function providerStatusCode(error) {
  if (!error || typeof error !== 'object') return null;
  const candidates = [error, error.lastError];
  if (Array.isArray(error.errors)) candidates.push(...error.errors);
  for (const candidate of candidates) {
    const sc = candidate && candidate.statusCode;
    if (typeof sc === 'number' && sc >= 400 && sc < 600) return sc;
  }
  return null;
}

/**
 * Map a provider/transport failure to a status + one-sentence message and send
 * it. Shared by the feature routes so rate limits and bad requests surface with
 * their real status; anything else is a transport failure (502).
 */
function respondWithProviderError(res, error) {
  const status = providerStatusCode(error) ?? 502;
  const detail =
    (error && error.lastError && error.lastError.message) ||
    (error && error.message) ||
    'AI provider error.';
  const message = status === 502 ? 'Failed to reach the AI provider.' : detail;
  console.error(
    'AI provider error:',
    (error && error.name) || 'Error',
    '-',
    detail,
    '| statusCode:',
    providerStatusCode(error)
  );
  res.status(status).json({ error: message });
}

/**
 * @param {{ requireAuth: Function, generate?: Function }} deps
 */
function createAIRouter({ requireAuth, generate = generateWithGoogle }) {
  const router = express.Router();

  router.post('/generate', requireAuth, async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res
        .status(503)
        .json({ error: 'AI proxy is not configured (GEMINI_API_KEY missing).' });
    }

    const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;
    const { prompt, systemInstruction } = req.body || {};
    if (!prompt) {
      return res.status(400).json({ error: 'Missing "prompt" in request body.' });
    }

    try {
      const result = await generate({
        apiKey,
        baseURL: process.env.GEMINI_BASE_URL || undefined,
        model,
        prompt,
        systemInstruction,
      });
      res.json({ text: result.text, model });
    } catch (error) {
      // Provider errors carry a statusCode (APICallError, possibly wrapped in
      // AI_RetryError); pass it through so the client can tell a rate limit
      // from a bad request. Anything else is a transport failure: 502.
      const status = providerStatusCode(error) ?? 502;
      const detail =
        (error && error.lastError && error.lastError.message) ||
        (error && error.message) ||
        'AI provider error.';
      const message = status === 502 ? 'Failed to reach the AI provider.' : detail;
      console.error(
        'AI provider error:',
        (error && error.name) || 'Error',
        '-',
        detail,
        '| statusCode:',
        providerStatusCode(error)
      );
      res.status(status).json({ error: message });
    }
  });

  /**
   * Structured AI features (ai-intelligence). Dispatches to the server-side
   * feature registry, validates structured trip input, calls the provider, and
   * returns parsed JSON as `{ data, model }`. The prompt and output schema live
   * in aiFeatures.js; the client never supplies them.
   */
  router.post('/ai/:feature', requireAuth, async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res
        .status(503)
        .json({ error: 'AI proxy is not configured (GEMINI_API_KEY missing).' });
    }

    const feature = getFeature(req.params.feature);
    if (!feature) {
      return res
        .status(404)
        .json({ error: `Unknown AI feature '${req.params.feature}'.` });
    }

    const input = req.body || {};
    const validationError = feature.validate(input);
    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;
    const prompt = feature.buildPrompt(input);

    try {
      const result = await generate({
        apiKey,
        baseURL: process.env.GEMINI_BASE_URL || undefined,
        model,
        prompt,
        systemInstruction: feature.systemInstruction,
      });

      let data;
      try {
        data = parseAIJSON(result.text);
      } catch {
        return res
          .status(502)
          .json({ error: 'The AI returned an unreadable response. Please try again.' });
      }

      const outputError = feature.validateOutput ? feature.validateOutput(data) : null;
      if (outputError) {
        return res
          .status(502)
          .json({ error: 'The AI returned an unexpected response. Please try again.' });
      }

      res.json({ data, model });
    } catch (error) {
      respondWithProviderError(res, error);
    }
  });

  return router;
}

module.exports = { createAIRouter, generateWithGoogle, DEFAULT_MODEL };