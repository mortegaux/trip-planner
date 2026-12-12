import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { generateItineraryAI } from '../utils/aiBridge';
import { setServerUrl, clearServerUrl } from '../utils/cloudConfig';

const PROMPT = {
  destination: 'Austin',
  duration: 2,
  vibe: 'food',
  mustSee: ['Buda Falls'],
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('aiBridge', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    clearServerUrl();
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts to the configured server with session credentials', async () => {
    setServerUrl('https://trip.example.com');
    fetchMock.mockResolvedValueOnce(jsonResponse({ text: '{"activities":[],"reasoning":"stub"}' }));

    const result = await generateItineraryAI(PROMPT);

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://trip.example.com/api/generate');
    expect(init.credentials).toBe('include');
    expect(result.reasoning).toBe('stub');
  });

  it('falls back to same-origin when no server is configured', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ text: '{"activities":[],"reasoning":"stub"}' }));

    await generateItineraryAI(PROMPT);

    expect(fetchMock.mock.calls[0][0]).toBe('/api/generate');
  });

  it('maps a 401 to a friendly sign-in prompt', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ error: 'Unauthorized' }, 401));

    await expect(generateItineraryAI(PROMPT)).rejects.toThrow(
      'Your session expired. Sign in again to use AI features.'
    );
  });

  it('maps an unconfigured proxy to a friendly message', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ error: 'AI proxy is not configured (GEMINI_API_KEY missing).' }, 503)
    );

    await expect(generateItineraryAI(PROMPT)).rejects.toThrow(
      'AI features are not configured on this server yet.'
    );
  });

  it('maps 429 and 5xx to retry-friendly messages', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ error: 'rate limited' }, 429));
    await expect(generateItineraryAI(PROMPT)).rejects.toThrow(
      'The AI service is busy right now. Please try again in a moment.'
    );

    fetchMock.mockResolvedValueOnce(jsonResponse({ error: 'Internal error' }, 502));
    await expect(generateItineraryAI(PROMPT)).rejects.toThrow(
      'The AI service ran into a problem. Please try again.'
    );
  });

  it('passes through a 400 server message', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ error: 'Missing "prompt" in request body.' }, 400)
    );

    await expect(generateItineraryAI(PROMPT)).rejects.toThrow(
      'Missing "prompt" in request body.'
    );
  });
});