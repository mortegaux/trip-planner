import React, { useState, useEffect } from 'react';
import { RefreshCw, Check, AlertCircle, CloudOff } from 'lucide-react';
import { runSync, subscribeSyncState, getLastSyncTime, initBackgroundSync } from '../utils/syncEngine';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useToast } from '../context/ToastContext';
import './SyncIndicator.css';

export const SyncIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const { showToast } = useToast();
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncTime, setLastSyncTimeState] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  useEffect(() => {
    // Initial fetch of last sync time
    getLastSyncTime().then(time => setLastSyncTimeState(time));

    // Subscribe to sync state updates
    const unsubscribeState = subscribeSyncState(status => {
      setIsSyncing(status.isSyncing);
      setLastSyncTimeState(status.lastSyncTime);
      setSyncError(status.error);
    });

    // Auto-sync on reconnect
    const cleanupBg = initBackgroundSync({
      onSyncComplete: result => {
        if (result.success) {
          showToast('Sync complete: changes mirrored');
        }
      },
    });

    return () => {
      unsubscribeState();
      cleanupBg();
    };
  }, [showToast]);

  const handleManualSync = async () => {
    if (!isOnline) {
      showToast('Offline: Changes are saved locally and will sync when connected.');
      return;
    }

    if (isSyncing) return;

    const result = await runSync();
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
