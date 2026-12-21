import { describe, it, expect } from 'vitest';
import {
  formatItineraryText,
  buildMailtoUrl,
  buildPortableShareUrl,
} from '../utils/shareFormat';
import { decodeSharePayload } from '../utils/shareLink';
import type { Trip, Activity } from '../db';

const TRIP = {
  name: 'Tokyo Trip',
  destination: 'Tokyo, Japan',
  startDate: '2026-10-01',
  endDate: '2026-10-05',
} as const;

describe('formatItineraryText', () => {
  it('sorts dates ascending and times within each day', () => {
    const text = formatItineraryText(TRIP, [
      { title: 'Dinner', date: '2026-10-01', time: '19:00' },
      { title: 'Temple', date: '2026-10-01', time: '09:00' },
      { title: 'Museum', date: '2026-09-28', time: '10:00' },
      { title: 'Market', date: '2026-10-02', time: '11:00' },
    ]);

    const museumIdx = text.indexOf('Museum');
    const templeIdx = text.indexOf('Temple');
    const dinnerIdx = text.indexOf('Dinner');
    const marketIdx = text.indexOf('Market');

    expect(museumIdx).toBeLessThan(templeIdx);
    expect(templeIdx).toBeLessThan(dinnerIdx);
    expect(dinnerIdx).toBeLessThan(marketIdx);
  });

  it('includes shareUrl when provided', () => {
    const withUrl = formatItineraryText(TRIP, [], 'https://trip.example.com/share/ABC');
    expect(withUrl).toContain('https://trip.example.com/share/ABC');

    const withoutUrl = formatItineraryText(TRIP, []);
    expect(withoutUrl).not.toContain('View itinerary');
  });

  it('never leaks notes or costs cast onto the input', () => {
    const trip = { ...TRIP, notes: 'secret trip note', cost: 999 };
    const activities = [
      {
        title: 'Temple',
        date: '2026-10-01',
        time: '09:00',
        notes: 'secret activity note',
        cost: 42,
      },
    ];
    const text = formatItineraryText(trip, activities);

    expect(text).not.toContain('secret trip note');
    expect(text).not.toContain('secret activity note');
    expect(text).not.toContain('999');
    expect(text).not.toContain('42');
  });
});

describe('buildMailtoUrl', () => {
  it('produces a valid mailto URL with subject and body', () => {
    const url = buildMailtoUrl(TRIP, [{ title: 'Temple', date: '2026-10-01', time: '09:00' }]);

    expect(url.startsWith('mailto:?')).toBe(true);
    expect(url).toContain('subject=');
    expect(url).toContain('body=');

    const query = url.slice('mailto:?'.length);
    const params = new URLSearchParams(query);
    expect(params.get('subject')).toContain('Tokyo Trip');
    expect(params.get('body')).toContain('Temple');
  });

  it('caps the body at <= 1600 chars ending with an ellipsis', () => {
    const many = Array.from({ length: 200 }, (_, i) => ({
      title: `Activity number ${i} with a fairly long descriptive title`,
      date: '2026-10-01',
      time: '09:00',
    }));
    const url = buildMailtoUrl(TRIP, many);

    const query = url.slice('mailto:?'.length);
    const params = new URLSearchParams(query);
    const body = params.get('body') ?? '';

    expect(body.length).toBeLessThanOrEqual(1600);
    expect(body.endsWith('…')).toBe(true);
  });
});

describe('buildPortableShareUrl', () => {
  const FULL_TRIP = {
    id: 't1',
    name: 'Tokyo Trip',
    startDate: '2026-10-01',
    endDate: '2026-10-05',
    destination: 'Tokyo, Japan',
    budget: 1500,
    currency: 'USD',
    notes: 'secret trip note',
  } as unknown as Trip;
  const FULL_ACTIVITIES = [
    {
      id: 'a1',
      tripId: 't1',
      title: 'Temple',
      date: '2026-10-01',
      time: '09:00',
      location: 'Asakusa',
      duration: 60,
      category: 'Sightseeing',
      cost: 42,
      notes: 'secret activity note',
    },
  ] as unknown as Activity[];

  function payloadFrom(url: string) {
    const encoded = url.split('/share/')[1];
    return decodeSharePayload<{ t: Record<string, unknown>; a: Record<string, unknown>[] }>(
      encoded
    );
  }

  it('strips budget, currency, and cost by default', () => {
    const { url } = buildPortableShareUrl(FULL_TRIP, FULL_ACTIVITIES);
    const payload = payloadFrom(url);

    expect(payload.t.budget).toBeUndefined();
    expect(payload.t.currency).toBeUndefined();
    expect(payload.a[0].cost).toBeUndefined();
    expect(url).not.toContain('1500');
  });

  it('includes budget, currency, and cost when includeCosts is true', () => {
    const { url } = buildPortableShareUrl(FULL_TRIP, FULL_ACTIVITIES, { includeCosts: true });
    const payload = payloadFrom(url);

    expect(payload.t.budget).toBe(1500);
    expect(payload.t.currency).toBe('USD');
    expect(payload.a[0].cost).toBe(42);
  });

  it('never includes notes', () => {
    const { url } = buildPortableShareUrl(FULL_TRIP, FULL_ACTIVITIES, { includeCosts: true });
    const payload = payloadFrom(url);

    expect(payload.t.notes).toBeUndefined();
    expect(payload.a[0].notes).toBeUndefined();
    expect(url).not.toContain('secret');
  });

  it('decodes cleanly via decodeSharePayload', () => {
    const { url } = buildPortableShareUrl(FULL_TRIP, FULL_ACTIVITIES);
    const payload = payloadFrom(url);

    expect(payload.t.name).toBe('Tokyo Trip');
    expect(payload.a[0].title).toBe('Temple');
  });
});