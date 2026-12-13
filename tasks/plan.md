# Plan: external-share V1

Spec: `spec/SPEC-external-share.md` (frozen assumptions). Capability-map #4.

## Frozen decisions

1. **Same-origin public read API** (`/api/public/trips/:token`, no auth).
   Owner-side management rides `/api/shares` (authenticated, owner-only).
   Vite dev proxy `/api` -> `http://localhost:3001` so dev behaves like the
   deployed same-origin stack.
2. **Field-scope projection happens server-side.** The public route returns
   an explicit allowlist (trip name/destination/dates; activity title/time/
   date/location/category/duration). Notes, costs, budget, documents never
   leave the server on this route. Tests assert the negative.
3. **Token**: 128-bit CSPRNG over an unambiguous uppercase alphabet, formatted
   XXXX-XXXX-XXXX-XXXX, stored/compared as issued (normalized on input).
   Unknown / revoked / expired all return the same 404 shape.
4. **Links are trip-owned**: survive member changes, cascade with the trip,
   revocation is the only manual kill switch. Multiple live links per trip.
5. **Public page.** Standalone read-only route (`/view/:token`) outside the app
   shell: no auth prompts, no sync, token-only CSS, themed via the existing
   theme tokens (default Horizon), axe-clean.
6. One task = one commit = green gate (frontend vitest + token gate, server
   node --test, tsc, eslint, build).

## Risks / notes

- The public page must NOT boot the sync engine or auth client (no side
  effects, no network calls beyond the one public GET).
- Dev proxy must not shadow the absolute-URL clients (they bypass it by
  design; only same-origin calls use it).
- Expiry comparison uses server millis; tests stub time via explicit
  expires_at values, never real clocks.