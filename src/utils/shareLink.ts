/**
 * Share-link payload encoding (itinerary-planning T2 verification found the
 * latent bug: standard base64 contains `+`, `/`, and `=`, and a `/` inside
 * the /share/:data path segment breaks routing - with ~500 chars of
 * high-entropy payload that is nearly certain).
 *
 * Links now use base64url (no +, /, or =). Decoding still accepts legacy
 * standard-base64 links that happened to avoid `/`.
 */
export function encodeSharePayload(payload: unknown): string {
  return btoa(encodeURIComponent(JSON.stringify(payload)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export function decodeSharePayload<T>(encoded: string): T {
  // base64url -> standard; atob tolerates missing padding.
  const standard = encoded.replace(/-/g, '+').replace(/_/g, '/');
  return JSON.parse(decodeURIComponent(atob(standard))) as T;
}