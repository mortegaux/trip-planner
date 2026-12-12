/**
 * Cloud configuration for the opt-in sync layer.
 *
 * The app is local-first: with no server URL configured, no /api/* request is
 * ever made and all data stays in IndexedDB. Configuring a server URL (via
 * AccountDialog) opts this device into cloud sync; clearing it returns to
 * local-only mode. The server URL is not a secret, so localStorage is fine.
 */

const SERVER_URL_KEY = 'tp-server-url';

/** The configured server origin (no trailing slash), or null if local-only. */
export function getServerUrl(): string | null {
  try {
    return localStorage.getItem(SERVER_URL_KEY);
  } catch {
    return null;
  }
}

/**
 * Store the server origin, trimming surrounding whitespace and any trailing
 * slashes so `${serverUrl}/api/sync` never doubles up.
 */
export function setServerUrl(url: string): void {
  const trimmed = url.trim().replace(/\/+$/, '');
  try {
    localStorage.setItem(SERVER_URL_KEY, trimmed);
  } catch {
    // Ignore storage failures; the app stays local-only.
  }
}

/** Remove the server URL, returning the app to local-only mode. */
export function clearServerUrl(): void {
  try {
    localStorage.removeItem(SERVER_URL_KEY);
  } catch {
    // Ignore storage failures.
  }
}

/** True when a server URL is configured and cloud sync is eligible. */
export function isCloudEnabled(): boolean {
  return getServerUrl() !== null;
}