import { describe, it, expect, beforeEach } from 'vitest';
import {
  getServerUrl,
  setServerUrl,
  clearServerUrl,
  isCloudEnabled,
} from '../utils/cloudConfig';

describe('cloudConfig', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('starts with no server configured', () => {
    expect(getServerUrl()).toBeNull();
    expect(isCloudEnabled()).toBe(false);
  });

  it('stores and returns the server URL', () => {
    setServerUrl('https://trip.example.com');
    expect(getServerUrl()).toBe('https://trip.example.com');
    expect(isCloudEnabled()).toBe(true);
  });

  it('trims surrounding whitespace and trailing slashes', () => {
    setServerUrl('  https://trip.example.com///  ');
    expect(getServerUrl()).toBe('https://trip.example.com');
  });

  it('overwrites a previously configured URL', () => {
    setServerUrl('https://old.example.com');
    setServerUrl('https://new.example.com');
    expect(getServerUrl()).toBe('https://new.example.com');
  });

  it('clears the configured server', () => {
    setServerUrl('https://trip.example.com');
    clearServerUrl();
    expect(getServerUrl()).toBeNull();
    expect(isCloudEnabled()).toBe(false);
  });

  it('clear is a no-op when nothing is configured', () => {
    expect(() => clearServerUrl()).not.toThrow();
    expect(getServerUrl()).toBeNull();
  });
});