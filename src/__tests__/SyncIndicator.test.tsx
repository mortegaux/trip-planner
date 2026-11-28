import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ToastProvider } from '../context/ToastContext';
import { SyncIndicator } from '../components/SyncIndicator';
import { db } from '../db';
import * as syncEngine from '../utils/syncEngine';

describe('SyncIndicator Component', () => {
  beforeEach(async () => {
    await db.syncMeta.clear();
    vi.restoreAllMocks();
  });

  it('renders synced state with last sync time', async () => {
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
});
