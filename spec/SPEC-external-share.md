# Spec: External Share - V1 (public read-only links)

Module: `external-share` (capability-map #4, approved defaults #3: read-only,
opt-in per trip, revocable, optional expiry, no account required for viewers).
Depends on: `shared-trips` (done). Branch: `rearchitect-v2`.
Status: SHIPPED - T1-T3 complete 2026-12-12 (branch rearchitect-v2). Public link
API + owner management + standalone /view/:token page all landed; full gate green
(214 frontend + 52 server tests, tsc, lint, build).

## Goal

A trip owner can mint a revocable, unguessable link that shows the trip's
itinerary to anyone, with no account and no server configuration on the
viewer's side.

## Assumptions I'm making

1. **Same-origin public API.** The public view page calls relative
   `/api/public/trips/:token` (no server-URL config). Viewers never configure
   anything; the link works wherever the app and API share an origin (the
   deployed stack; dev gets a vite `/api` proxy to :3001). Owner-side link
   management rides the existing authenticated `/api/shares` router.
2. **Conservative field scope.** Public payload = trip name, destination,
   dates, and per-day activities with title, time, location, category,
   duration. **Excluded: notes, costs, budget, documents.** Documents hold
   passports and bookings; notes hold private detail. Flagged for Mike -
   widening scope later is additive, narrowing now is free.
3. **Token.** 128-bit-class CSPRNG (24 chars, ~119 bits, unambiguous
   uppercase alphabet), rendered as six XXXX groups. URL: `/view/<token>`
   (`/share/` is taken by the trip-import route). Lookup is exact
   match; unknown token = 404, no enumeration hints.
4. **Lifecycle.** Owner creates 0..N links per trip from the ShareDialog
   (new "Public link" section), each optionally with an expiry (whole days,
   cap 365). Revoke is immediate and permanent. Links survive member changes
   (they belong to the trip, not a member) but die with the trip (FK cascade)
   and with the owner's account? NO - the trip survives the owner leaving;
   links are trip-owned. Revoking is the only manual kill switch.
5. **Public page.** Standalone read-only route outside the app shell: trip
   header + day-grouped itinerary, themed with the same tokens (respects the
   visitor's theme preference via data-theme on <html>, default Horizon).
   Friendly states for invalid / expired / revoked links. No editing, no
   app chrome, no auth prompts.
6. **No view counter in V1** (lean; add with analytics if ever needed).
7. **Rate limiting** is out of scope for V1 (note in DEPLOYMENT later).

## API surface

Owner-managed (authenticated, owner-only, under /api/shares):
- `POST   /trips/:tripId/public-links`  { expiresInDays? } -> 201 { link }
- `GET    /trips/:tripId/public-links`  -> { links: [...] }
- `DELETE /public-links/:token`         -> 200 { revoked: true }

Public (no auth):
- `GET /api/public/trips/:token` -> 200 { trip, days: [{ date, activities }] }
  or 404 { error } for unknown/revoked/expired (one shape, no hints).

Link view: { token, tripId, createdAt, expiresAt | null, revokedAt | null }.

## Data

`trip_public_links(token TEXT PK, trip_id TEXT NOT NULL REFERENCES trips(id)
ON DELETE CASCADE, created_by TEXT NOT NULL, created_at INTEGER NOT NULL,
expires_at INTEGER, revoked_at INTEGER)` + index on trip_id.

## Tests

- Server: create/list/revoke (owner-only, 403/404), expiry + revocation make
  the public route 404, field-scope projection (notes/costs/documents never
  leak), token entropy/uniqueness, cascade on trip delete.
- Client: ShareDialog public section (create/copy/revoke), public page states
  (valid, expired/invalid), axe scan of the public page, token-only CSS gate.

## Out of scope (V1)

- Per-link custom content selection, view counts, password protection,
  rate limiting, printing/PDF export of the public page.