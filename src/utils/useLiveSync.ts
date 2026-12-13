/**
 * Live updates for an open trip page (trip-execution T4).
 *
 * Pulls from the server every 30s while the document is visible, and pulls
 * immediately when a hidden tab becomes visible again (catching up on what
 * collaborators changed while you were away). No-ops entirely in local-only
 * mode (no server configured) - there is nothing to poll.
 */
import { useEffect } from 'react';
import { isCloudEnabled } from './cloudConfig';
import { runSync } from './syncEngine';

export const LIVE_SYNC_INTERVAL_MS = 30000;

export function useLiveSync(): void {
  useEffect(() => {
    if (!isCloudEnabled()) return;

    const pull = () => {
      runSync().catch((e) => console.warn('Live sync pull failed:', e));
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') pull();
    };

    const timer = window.setInterval(pull, LIVE_SYNC_INTERVAL_MS);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);
}