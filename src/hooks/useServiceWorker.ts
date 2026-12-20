import { useCallback, useSyncExternalStore } from 'react';

/**
 * Module-level service worker update store.
 *
 * The store lives at module scope (not in React state) so that `onNeedRefresh`
 * events fired by the service worker BEFORE React mounts are never lost: the
 * flag is captured here and any later subscriber immediately sees it.
 *
 * NOTE: this module must NEVER import 'virtual:pwa-register' directly — that
 * import lives only in src/main.tsx so Vitest can run without the Vite PWA
 * plugin's virtual module.
 */

type RegisterSWFn = (options?: {
  onNeedRefresh?: () => void;
  onOfflineReady?: () => void;
}) => (reloadPage?: boolean) => Promise<void>;

let registered = false;
let updateSW: ((reloadPage?: boolean) => Promise<void>) | null = null;
let needRefresh = false;
const listeners = new Set<() => void>();

function emitChange(): void {
  listeners.forEach((listener) => listener());
}

/**
 * Registers the app service worker exactly once. Safe to call multiple times;
 * only the first call has any effect. The returned `updateSW` callback is
 * stored so `useServiceWorker().updateApp()` can trigger a real SW update.
 */
export function registerAppServiceWorker(registerFn: RegisterSWFn): void {
  if (registered) return;
  registered = true;
  updateSW = registerFn({
    onNeedRefresh() {
      needRefresh = true;
      emitChange();
    },
    onOfflineReady() {
      console.log('App ready for offline use');
    },
  });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): boolean {
  return needRefresh;
}

export function useServiceWorker(): {
  needRefresh: boolean;
  updateApp: () => Promise<void>;
  dismissUpdate: () => void;
} {
  const refreshNeeded = useSyncExternalStore(subscribe, getSnapshot);

  const updateApp = useCallback(async () => {
    if (updateSW) {
      await updateSW(true);
    } else {
      window.location.reload();
    }
  }, []);

  const dismissUpdate = useCallback(() => {
    needRefresh = false;
    emitChange();
  }, []);

  return { needRefresh: refreshNeeded, updateApp, dismissUpdate };
}

/** Resets all module state. For unit tests only. */
export function resetServiceWorkerStateForTests(): void {
  registered = false;
  updateSW = null;
  needRefresh = false;
  listeners.clear();
}

/**
 * Simulates the service worker signalling that a new version is available.
 * Optionally installs a mock `updateSW` callback so tests can assert on
 * `updateApp()` behaviour. For unit tests only.
 */
export function triggerNeedRefreshForTests(
  mockUpdateFn?: (reloadPage?: boolean) => Promise<void>,
): void {
  if (mockUpdateFn) updateSW = mockUpdateFn;
  needRefresh = true;
  emitChange();
}