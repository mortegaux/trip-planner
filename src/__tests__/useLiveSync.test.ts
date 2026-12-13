/**
 * useLiveSync tests (trip-execution T4): periodic pull, visibility catch-up,
 * local-only no-op, cleanup on unmount.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useLiveSync, LIVE_SYNC_INTERVAL_MS } from '../utils/useLiveSync';

const mocks = vi.hoisted(() => ({
  runSync: vi.fn(() => Promise.resolve({} as never)),
  cloudEnabled: { value: true },
}));

vi.mock('../utils/syncEngine', () => ({ runSync: mocks.runSync }));
vi.mock('../utils/cloudConfig', () => ({
  isCloudEnabled: () => mocks.cloudEnabled.value,
  getServerUrl: () => (mocks.cloudEnabled.value ? 'http://test' : null),
}));

beforeEach(() => {
  vi.useFakeTimers();
  mocks.runSync.mockClear();
  mocks.cloudEnabled.value = true;
});

afterEach(() => {
  vi.useRealTimers();
});

describe('useLiveSync', () => {
  it('polls runSync on the interval when a server is configured', () => {
    renderHook(() => useLiveSync());
    expect(mocks.runSync).not.toHaveBeenCalled();
    vi.advanceTimersByTime(LIVE_SYNC_INTERVAL_MS);
    expect(mocks.runSync).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(LIVE_SYNC_INTERVAL_MS * 2);
    expect(mocks.runSync).toHaveBeenCalledTimes(3);
  });

  it('pulls immediately when a hidden tab becomes visible', () => {
    renderHook(() => useLiveSync());
    // Simulate tab hidden -> visible.
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(mocks.runSync).toHaveBeenCalledTimes(1);
  });

  it('does not pull when becoming hidden', () => {
    renderHook(() => useLiveSync());
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(mocks.runSync).not.toHaveBeenCalled();
  });

  it('is a no-op in local-only mode', () => {
    mocks.cloudEnabled.value = false;
    renderHook(() => useLiveSync());
    vi.advanceTimersByTime(LIVE_SYNC_INTERVAL_MS * 3);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(mocks.runSync).not.toHaveBeenCalled();
  });

  it('stops polling and detaches listeners on unmount', () => {
    const { unmount } = renderHook(() => useLiveSync());
    unmount();
    vi.advanceTimersByTime(LIVE_SYNC_INTERVAL_MS * 3);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(mocks.runSync).not.toHaveBeenCalled();
  });

  it('a failed pull does not break the interval', async () => {
    mocks.runSync.mockRejectedValueOnce(new Error('offline'));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    renderHook(() => useLiveSync());
    vi.advanceTimersByTime(LIVE_SYNC_INTERVAL_MS);
    await Promise.resolve(); // let the rejection settle
    vi.advanceTimersByTime(LIVE_SYNC_INTERVAL_MS);
    expect(mocks.runSync).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });
});