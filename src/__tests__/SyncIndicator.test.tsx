import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ToastProvider } from '../context/ToastContext';
import { SyncIndicator } from '../components/SyncIndicator';
import { db } from '../db';
import * as syncEngine from '../utils/syncEngine';
import * as authClient from '../utils/authClient';
import { setServerUrl, clearServerUrl } from '../utils/cloudConfig';

describe('SyncIndicator Component', () => {
  beforeEach(async () => {
    await db.syncMeta.clear();
    clearServerUrl();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('renders synced state with last sync time', async () => {
    setServerUrl('https://trip.example.com');
    await db.syncMeta.put({
      key: 'lastSyncTime',
      value: new Date('2026-11-28T12:00:00.000Z').toISOString(),
    });

    render(
      <ToastProvider>
        <SyncIndicator />
      </ToastProvider>
    );

    const button = await screen.findByRole('button', { name: /sync with cloud/i });
    expect(button).toBeInTheDocument();
    expect(button).toHaveTextContent(/synced/i);
  });

  it('triggers manual sync when clicked', async () => {
    setServerUrl('https://trip.example.com');
    const user = userEvent.setup();
    const runSyncSpy = vi.spyOn(syncEngine, 'runSync').mockResolvedValueOnce({
      success: true,
      pushedCount: 2,
      pulledCount: 1,
      conflictsResolved: 0,
      serverTimestamp: new Date().toISOString(),
    });

    render(
      <ToastProvider>
        <SyncIndicator />
      </ToastProvider>
    );

    const button = await screen.findByRole('button', { name: /sync with cloud/i });
    await user.click(button);

    expect(runSyncSpy).toHaveBeenCalled();
  });

  it('renders local-only state when no server is configured', async () => {
    render(
      <ToastProvider>
        <SyncIndicator />
      </ToastProvider>
    );

    const button = await screen.findByRole('button', { name: /local only/i });
    expect(button).toHaveTextContent(/local only/i);
  });

  it('opens the account dialog from local-only state', async () => {
    const user = userEvent.setup();
    const onOpenAccount = vi.fn();

    render(
      <ToastProvider>
        <SyncIndicator onOpenAccount={onOpenAccount} />
      </ToastProvider>
    );

    await user.click(await screen.findByRole('button', { name: /local only/i }));
    expect(onOpenAccount).toHaveBeenCalled();
  });

  it('renders the signed-out state and prompts sign-in', async () => {
    setServerUrl('https://trip.example.com');
    vi.spyOn(authClient, 'isSignedOut').mockReturnValue(true);
    const user = userEvent.setup();
    const onOpenAccount = vi.fn();

    render(
      <ToastProvider>
        <SyncIndicator onOpenAccount={onOpenAccount} />
      </ToastProvider>
    );

    const button = await screen.findByRole('button', { name: /signed out/i });
    expect(button).toHaveTextContent(/sign in to sync/i);
    await user.click(button);
    expect(onOpenAccount).toHaveBeenCalled();
  });
});