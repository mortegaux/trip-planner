/**
 * generateId() must produce RFC 4122 v4 UUIDs in BOTH environments:
 *  - secure contexts (HTTPS/localhost) where crypto.randomUUID exists, and
 *  - plain HTTP LAN deployments where crypto.randomUUID is undefined and we
 *    fall back to crypto.getRandomValues (or the Math.random shim).
 */
import { describe, it, expect, afterEach } from 'vitest';
import { generateId } from '../utils/id';

// RFC 4122 v4 UUID: 8-4-4-4-12 hex, version nibble = 4, variant nibble = 8|9|a|b.
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const originalRandomUUID = crypto.randomUUID;

afterEach(() => {
  // Restore the real crypto.randomUUID after every test, whatever it stubbed.
  if (originalRandomUUID === undefined) {
    // Environment never had it: nothing to restore.
    return;
  }
  Object.defineProperty(crypto, 'randomUUID', {
    value: originalRandomUUID,
    writable: true,
    configurable: true,
  });
});

describe('generateId()', () => {
  it('returns RFC 4122 v4 UUIDs when crypto.randomUUID is available', () => {
    expect(typeof crypto.randomUUID).toBe('function');
    const id = generateId();
    expect(id).toMatch(UUID_V4);
  });

  it('returns unique UUIDs across many calls (normal path)', () => {
    const ids = new Set(Array.from({ length: 1000 }, () => generateId()));
    expect(ids.size).toBe(1000);
    for (const id of ids) {
      expect(id).toMatch(UUID_V4);
    }
  });

  it('returns unique RFC 4122 v4 UUIDs when crypto.randomUUID is undefined (plain HTTP LAN)', () => {
    // Simulate a non-secure context: crypto.randomUUID is missing entirely.
    Object.defineProperty(crypto, 'randomUUID', {
      value: undefined,
      writable: true,
      configurable: true,
    });
    expect(crypto.randomUUID).toBeUndefined();

    const ids = new Set(Array.from({ length: 1000 }, () => generateId()));
    expect(ids.size).toBe(1000);
    for (const id of ids) {
      expect(id).toMatch(UUID_V4);
    }
  });
});