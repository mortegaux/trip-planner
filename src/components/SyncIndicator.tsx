import React, { useState, useEffect } from 'react';
import { RefreshCw, Check, AlertCircle, CloudOff, HardDrive, LogIn } from 'lucide-react';
import { runSync, subscribeSyncState, getLastSyncTime, initBackgroundSync } from '../utils/syncEngine';
import { isCloudEnabled } from '../utils/cloudConfig';
import { isSignedOut } from '../utils/authClient';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useToast } from '../context/ToastContext';
import './SyncIndicator.css';

interface SyncIndicatorProps {
  /** Opens the account dialog (server config / sign-in). Falls back to a toast. */
  onOpenAccount?: () => void;
}

export const SyncIndicator: React.FC<SyncIndicatorProps> = ({ onOpenAccount }) => {
  const isOnline = useOnlineStatus();
  const { showToast } = useToast();
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncTime, setLastSyncTimeState] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [signedOut, setSignedOut] = useState(() => isSignedOut());
  // Re-read on every sync-state notification so server config changes and
  // 401s are reflected without extra wiring.
  const [cloudEnabled, setCloudEnabled] = useState(() => isCloudEnabled());

  useEffect(() => {
    // Initial fetch of last sync time
    getLastSyncTime().then(time => setLastSyncTimeState(time));

    // Re-read server config when it is changed elsewhere (account dialog).
    const refreshServerConfig = () => setCloudEnabled(isCloudEnabled());
    window.addEventListener('tp:server-changed', refreshServerConfig);

    // Subscribe to sync state updates
    const unsubscribeState = subscribeSyncState(status => {
      setIsSyncing(status.isSyncing);
      setLastSyncTimeState(status.lastSyncTime);
      setSyncError(status.error);
      setSignedOut(status.signedOut);
      setCloudEnabled(isCloudEnabled());
    });

    // Auto-sync on reconnect
    const cleanupBg = initBackgroundSync({
      onSyncComplete: result => {
        if (result.success && !result.skipped) {
          showToast('Sync complete: changes mirrored');
        }
      },
    });

    return () => {
      unsubscribeState();
      cleanupBg();
      window.removeEventListener('tp:server-changed', refreshServerConfig);
    };
  }, [showToast]);

  const openAccount = (fallbackMessage: string) => {
    if (onOpenAccount) {
      onOpenAccount();
    } else {
      showToast(fallbackMessage);
    }
  };

  const handleManualSync = async () => {
    if (!isOnline) {
      showToast('Offline: Changes are saved locally and will sync when connected.');
      return;
    }

    if (isSyncing) return;

    const result = await runSync();

    // No network call was made: explain why instead of reporting counts.
    if (result.skipped === 'local-only') {
      openAccount('No sync server configured. This device is local-only.');
      return;
    }
    if (result.skipped === 'signed-out') {
      openAccount('Sign in to sync your trips.');
      return;
    }

    if (result.success) {
      const summary = [];
      if (result.pushedCount > 0) summary.push(`${result.pushedCount} uploaded`);
      if (result.pulledCount > 0) summary.push(`${result.pulledCount} downloaded`);
      if (result.conflictsResolved > 0) summary.push(`${result.conflictsResolved} conflicts resolved`);

      const message = summary.length > 0
        ? `Sync complete (${summary.join(', ')})`
        : 'All data is up to date';
      showToast(message);
    } else {
      showToast(`Sync failed: ${result.error || 'Server error'}`);
    }
  };

  const formatLastSync = (iso: string | null) => {
    if (!iso) return 'Not synced yet';
    try {
      const date = new Date(iso);
      return `Synced ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    } catch {
      return 'Synced';
    }
  };

  if (!isOnline) {
    return (
      <button
        type="button"
        className="sync-indicator sync-indicator--offline"
        onClick={handleManualSync}
        title="Working offline. Changes are saved locally."
        aria-label="Offline: changes saved locally"
      >
        <CloudOff className="sync-indicator-icon" />
        <span>Offline</span>
      </button>
    );
  }

  // Local-only mode: no server configured, so there is nothing to sync.
  if (!cloudEnabled) {
    return (
      <button
        type="button"
        className="sync-indicator sync-indicator--local"
        onClick={() => openAccount('No sync server configured. This device is local-only.')}
        title="Local-only mode. No sync server configured."
        aria-label="Local only: no sync server configured"
      >
        <HardDrive className="sync-indicator-icon" />
        <span>Local only</span>
      </button>
    );
  }

  // Signed out (including after a 401): prompt sign-in, never retry in a loop.
  if (signedOut) {
    return (
      <button
        type="button"
        className="sync-indicator sync-indicator--signedout"
        onClick={() => openAccount('Sign in to sync your trips.')}
        title="Signed out. Sign in to sync your trips."
        aria-label="Signed out: sign in to sync"
      >
        <LogIn className="sync-indicator-icon" />
        <span>Sign in to sync</span>
      </button>
    );
  }

  if (isSyncing) {
    return (
      <button
        type="button"
        className="sync-indicator sync-indicator--syncing"
        disabled
        aria-label="Synchronizing with server"
      >
        <RefreshCw className="sync-indicator-icon sync-indicator-icon--spin" />
        <span>Syncing...</span>
      </button>
    );
  }

  if (syncError) {
    return (
      <button
        type="button"
        className="sync-indicator sync-indicator--error"
        onClick={handleManualSync}
        title={`Sync error: ${syncError}. Click to retry.`}
        aria-label="Sync error. Click to retry."
      >
        <AlertCircle className="sync-indicator-icon" />
        <span>Sync Error (Retry)</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      className="sync-indicator sync-indicator--synced"
      onClick={handleManualSync}
      title={`Last sync: ${lastSyncTime || 'Never'}. Click to sync now.`}
      aria-label="Sync with cloud"
    >
      <Check className="sync-indicator-icon" />
      <span>{formatLastSync(lastSyncTime)}</span>
    </button>
  );
};

export default SyncIndicator;