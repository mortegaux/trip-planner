import { describe, it, expect } from 'vitest';
import { encodeSharePayload, decodeSharePayload } from '../utils/shareLink';

describe('shareLink', () => {
  it('round-trips a payload', () => {
    const payload = { v: 1, t: { name: 'Lisbon', startDate: '2027-04-02', endDate: '2027-04-05' }, a: [{ title: 'Tram 28', date: '2027-04-03', time: '09:30' }] };
    expect(decodeSharePayload(encodeSharePayload(payload))).toEqual(payload);
  });

  it('round-trips high-entropy payloads (unicode, long notes)', () => {
    const payload = { v: 1, t: { name: 'Lisbon 🇵🇹 café & naïve', startDate: '2027-04-02', endDate: '2027-04-05' }, a: Array.from({ length: 40 }, (_, i) => ({ title: `Activity ${i} — crème brûlée 🍮`, notes: 'x'.repeat(50) })) };
    expect(decodeSharePayload(encodeSharePayload(payload))).toEqual(payload);
  });

  it('emits URL-safe base64url: no +, /, or = characters', () => {
    // Many random payloads to catch the + and / cases the old encoder hit.
    for (let i = 0; i < 200; i++) {
      const payload = { v: 1, t: { name: `Trip ${i} ${'ÿþĀ😀'.repeat(i % 7)}`, startDate: '2027-01-01', endDate: '2027-02-01' }, a: [{ title: 'x'.repeat(i) }] };
      const encoded = encodeSharePayload(payload);
      expect(encoded).not.toMatch(/[+/=]/);
      expect(decodeSharePayload(encoded)).toEqual(payload);
    }
  });

  it('still decodes legacy standard-base64 links (the ones that worked)', () => {
    const payload = { v: 1, t: { name: 'Legacy', startDate: '2027-01-01', endDate: '2027-01-02' }, a: [] };
    const legacy = btoa(encodeURIComponent(JSON.stringify(payload)));
    expect(decodeSharePayload(legacy)).toEqual(payload);
  });
});