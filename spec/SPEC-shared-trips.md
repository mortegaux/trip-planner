# Spec: Shared Trips - V1

Module: `shared-trips` (see `spec/capability-map.md`, approved 2026-12-12)
Depends on: `client-identity` (done), builds on the frozen sync contract.
Status: SHIPPED - T1-T5 complete 2026-12-12 (branch rearchitect-v2). Trip-scoped
storage + server ACL, /api/shares invite flow, client tripAccess mirror, and the
sharing UI (ShareDialog, join deep link, viewer read-only gating) all landed with
the full gate green (203 frontend + 44 server tests, tsc, lint, build).

ASSUMPTIONS I'M MAKING:
1. **Storage model = trip-scoped records** (capability-map decision #1, the
   recommended option): ONE live copy of each trip on the server; members read
   and write the same records. No copy-on-share.
2. **Invite mechanism = invite codes.** Owner generates a code (optionally
   with expiry + use limit), shares it however they like (text, group chat).
   No email infrastructure, honoring the zero-config rule. Add-by-email and
   public join links are deferred.
3. **Roles: owner / editor / viewer.** Owner = full control incl. member and
   invite management. Editor = edit trip content. Viewer = read-only.
4. **No ownership transfer in V1.** The owner cannot remove themselves; to
   give up a trip they delete it. Transfer/leave-with-handoff is deferred.
5. **External read-only public links are module `external-share`**, not here.
6. Realtime collaboration stays out of scope (LWW + next sync, per map).

## Objective

Turn the single-user mirror into a multi-user collaboration core: families and
groups plan ONE trip together, with server-enforced access control, an invite
flow, member management UI, and honest read-only behavior for viewers.

## Server design

### Schema (additive + migration in `server/db.js`)

New tables:

- `trip_members(trip_id, user_id, role CHECK owner|editor|viewer, added_at, updated_at, PK(trip_id, user_id))`
  - Owner rows are NOT stored here; ownership lives on `trips.owner_id`.
- `trip_invites(code PK, trip_id, role CHECK editor|viewer, created_by, created_at, expires_at NULL, max_uses, uses, revoked_at NULL)`
  - Codes: 10+ chars, crypto-random, unguessable.

Record tables move from per-user keys to trip-scoped keys:

- `trips(id PK, owner_id, data, updated_at)` (was PK(id, user_id))
- `activities(id, trip_id, data, updated_at, PK(id, trip_id))`
- `documents(id, trip_id, data, updated_at, PK(id, trip_id))`
- `deleted_records(id, entity_type, trip_id, deleted_at, deleted_by, PK(id, entity_type, trip_id))`
  - Trip tombstones carry trip_id = the trip's own id.

**Migration:** on open, detect the old schema (user_id column present) and
migrate in one transaction: trips keep owner_id = old user_id; activities and
documents resolve trip_id from the stored JSON; old tombstones resolve via the
live record or are dropped. Fresh installs just get the new schema.

### Access rules (server-enforced, session identity only)

- Access a trip: `trips.owner_id = session.user` OR a `trip_members` row.
- Write a trip's records (push/trip edit/delete): owner or editor.
- Manage members + invites: owner only.
- Viewer: pull works (read), push of that trip's records is rejected per-record.

### Sync contract changes (`server/sync.js`)

- Push: every record is validated against the trip ACL before it touches a
  table. Trips are processed before activities/documents so a same-payload
  new trip + its activities work. Rejected records are counted and reported
  (`pushed.rejected` with reasons), never silently dropped, never fail the
  whole push.
- Pull: returns all records for all trips the user can access (any role),
  plus `memberships: [{tripId, role}]` covering owned trips (role `owner`)
  and membership rows.
- Tombstones are trip-scoped and validated the same way; they propagate to
  every member of the trip.

### Sharing API (new `server/sharing.js`, mounted at `/api/shares`)

| Method + path | Who | Effect |
|---|---|---|
| `POST /trips/:tripId/invites` | owner | create invite {role, expiresInDays?, maxUses?} -> {code, joinPath} |
| `GET /trips/:tripId/invites` | owner | list active (unrevoked, unexpired, under use limit) |
| `DELETE /trips/:tripId/invites/:code` | owner | revoke |
| `POST /join` | any signed-in user | redeem {code}; idempotent if already a member |
| `GET /trips/:tripId/members` | any member | list members (id, name, email, role) + owner |
| `PATCH /trips/:tripId/members/:userId` | owner | change role editor<->viewer (owner role immutable) |
| `DELETE /trips/:tripId/members/:userId` | owner (others) or self (leave, non-owner) | remove member |

Errors: 401 unauthenticated, 403 not owner/member as required, 404 trip or
invite unknown (never leak existence across owners), 409 invalid state
(expired/revoked/exhausted invite, owner-role mutations).

## Client design

### Data layer (`src/db.ts`, Dexie v12)

- New `tripAccess` table: `{tripId PK, role, updatedAt}` - the local mirror of
  server memberships (written only by sync, never by UI).
- `DeletedRecord` gains `tripId`; v12 backfill resolves it from the parent
  record where possible.
- Scoped queries become access-aware: a trip is visible if owned locally OR
  present in `tripAccess`; activities/documents of an accessible trip are all
  visible (no per-record userId filtering within an accessible trip).
- `useTripAccess(tripId)` hook for components.

### Sync engine (`src/utils/syncEngine.ts`)

- Push filter: only records of writable trips (locally owned, or tripAccess
  role owner/editor). Viewer trips never upload.
- Pull merge: store all pulled records regardless of `userId` field; update
  `tripAccess` from `memberships`.
- **Revocation purge:** a local trip whose userId is not mine and which is no
  longer in `memberships` gets purged locally (trip + records + access row).
  Locally-owned trips are exempt (may be pre-first-sync).
- `deleteTripWithTombstone` and friends stamp tripId onto tombstones.

### UI

- **ShareDialog** (trip details, owner sees full management): member list with
  role badges, invite creation (role select, optional expiry, use limit),
  copyable code + join link, revoke, member remove, role change. Non-owners
  see a read-only member list. Built on the design-system dialog/list-row
  primitives, token-only CSS, axe-clean.
- **Join flow:** "Join a trip" entry on the dashboard (code input) +
  `?join=CODE` deep-link handling that opens the same flow.
- **Viewer mode:** read-only banner on trip details; edit/delete/add
  affordances (trip edit, activity CRUD, document upload, Magic Wand, budget
  edit) hidden or disabled via `useTripAccess`. Server rejection remains the
  backstop.

## Success criteria

1. Two real accounts (integration tests, real sessions): A creates a trip,
   invites B as editor and C as viewer. B edits; A and C pull the edit. C's
   push is rejected per-record. A removes C; C's next sync purges the trip.
2. Invite expiry, use-limit, revocation, and idempotent re-join all covered
   by tests. Non-members get 403/404; no cross-owner data leaks (extend the
   existing multiTenancy test discipline to shared trips).
3. Legacy per-user mirror data migrates correctly (migration test on a
   hand-built old-schema DB).
4. Frontend: tripAccess lifecycle, push-filter, purge-on-revoke, and viewer
   read-only gating unit-tested; ShareDialog + join flow component-tested with
   axe (0 serious/critical) in all three themes.
5. Full gate stays green: vitest (frontend + server), tsc, lint, build.

## Out of scope (deferred)

- Public read-only links (module `external-share`)
- Ownership transfer / leave-with-handoff
- Email invites, add-by-username
- Realtime presence/collaboration
- Per-record authorship UI ("who changed this")