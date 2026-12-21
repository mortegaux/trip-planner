import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  generateItineraryAI,
  refineItineraryAI,
  generatePackingListAI,
  estimateBudgetAI,
  suggestDayOfAI,
} from '../utils/aiBridge';
import type { Trip, Activity } from '../db';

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

describe('generateItineraryAI', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts to same-origin /api/generate and returns parsed JSON', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ text: '{"activities":[],"reasoning":"stub"}' })
    );

    const result = await generateItineraryAI(PROMPT);

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/generate');
    expect(init.method).toBe('POST');
    expect(result.reasoning).toBe('stub');
    expect(result.activities).toEqual([]);
  });

  it('maps a 401 to a friendly server-access message', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ error: 'Unauthorized' }, 401));

    await expect(generateItineraryAI(PROMPT)).rejects.toThrow(
      'AI features require server access. Check your server configuration.'
    );
  });

  it('maps a 503 unconfigured proxy to a friendly message', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ error: 'AI proxy is not configured (GEMINI_API_KEY missing).' }, 503)
    );

    await expect(generateItineraryAI(PROMPT)).rejects.toThrow(
      'AI features are not configured on this server yet.'
    );
  });

  it('maps 429 and 502 to retry-friendly messages', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ error: 'rate limited' }, 429));
    await expect(generateItineraryAI(PROMPT)).rejects.toThrow(
      'The AI service is busy right now. Please try again in a moment.'
    );

    fetchMock.mockResolvedValueOnce(jsonResponse({ error: 'Bad gateway' }, 502));
    await expect(generateItineraryAI(PROMPT)).rejects.toThrow(
      'The AI service ran into a problem. Please try again.'
    );
  });

  it('passes through a 400 server error message', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ error: 'Missing "prompt" in request body.' }, 400)
    );

    await expect(generateItineraryAI(PROMPT)).rejects.toThrow(
      'Missing "prompt" in request body.'
    );
  });
});

describe('aiBridge structured features', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  const TRIP = {
    id: 't1',
    name: 'Tokyo Trip',
    startDate: '2026-10-01',
    endDate: '2026-10-05',
    destination: 'Tokyo, Japan',
    budget: 1500,
    currency: 'USD',
  } as Trip;
  const ACTIVITIES = [
    {
      id: 'a1',
      tripId: 't1',
      title: 'Senso-ji Temple',
      date: '2026-10-01',
      status: 'confirmed',
      source: 'user',
    },
  ] as Activity[];

  function dataResponse(data: unknown): Response {
    return jsonResponse({ data, model: 'gemini-3.8-flash' });
  }

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('refineItineraryAI posts structured context to /api/ai/refine and returns data', async () => {
    const canned = { activities: [], changes: [], reasoning: 'stub' };
    fetchMock.mockResolvedValueOnce(dataResponse(canned));

    const result = await refineItineraryAI({ trip: TRIP, activities: ACTIVITIES, goal: 'pacing' });

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/ai/refine');
    expect(init.method).toBe('POST');
    const sentBody = JSON.parse(init.body as string);
    expect(sentBody.trip.name).toBe('Tokyo Trip');
    expect(sentBody.activities).toHaveLength(1);
    expect(sentBody.goal).toBe('pacing');
    expect(result).toEqual(canned);
  });

  it('generatePackingListAI hits /api/ai/packing and returns data', async () => {
    const canned = { items: [{ name: 'Umbrella', category: 'Other' }], notes: 'rainy' };
    fetchMock.mockResolvedValueOnce(dataResponse(canned));

    const result = await generatePackingListAI({ trip: TRIP, activities: ACTIVITIES });

    expect(fetchMock.mock.calls[0][0]).toBe('/api/ai/packing');
    expect(result).toEqual(canned);
  });

  it('estimateBudgetAI hits /api/ai/budget and returns data', async () => {
    const canned = { estimates: [], totalEstimate: 0, budgetRead: null };
    fetchMock.mockResolvedValueOnce(dataResponse(canned));

    const result = await estimateBudgetAI({ trip: TRIP, activities: ACTIVITIES });

    expect(fetchMock.mock.calls[0][0]).toBe('/api/ai/budget');
    expect(result).toEqual(canned);
  });

  it('suggestDayOfAI hits /api/ai/dayof and returns data', async () => {
    const canned = { nextUp: null, suggestions: [] };
    fetchMock.mockResolvedValueOnce(dataResponse(canned));

    const result = await suggestDayOfAI({ trip: TRIP, activities: ACTIVITIES, now: '09:00' });

    expect(fetchMock.mock.calls[0][0]).toBe('/api/ai/dayof');
    expect(result).toEqual(canned);
  });

  it('maps a 401 from a feature endpoint to the friendly server-access message', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ error: 'Unauthorized' }, 401));

    await expect(refineItineraryAI({ trip: TRIP, activities: ACTIVITIES })).rejects.toThrow(
      'AI features require server access. Check your server configuration.'
    );
  });

  it('maps an unconfigured feature endpoint to the friendly message', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ error: 'AI proxy is not configured (GEMINI_API_KEY missing).' }, 503)
    );

    await expect(generatePackingListAI({ trip: TRIP, activities: ACTIVITIES })).rejects.toThrow(
      'AI features are not configured on this server yet.'
    );
  });
});