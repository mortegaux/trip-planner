# Plan: shared-trips

Spec: `spec/SPEC-shared-trips.md`
Prior module plans archived in `tasks/archive/`.

## Frozen architecture decisions

1. **Trip-scoped storage is the single source of truth.** Record tables key on
   trip, not user. The per-user mirror is replaced, not supplemented.
   `trips.owner_id` is the only ownership truth; `trip_members` holds
   additional members only (owner rows are never duplicated into it).
2. **Server-side ACL is absolute.** Every sync route and every sharing route
   validates the session user against the trip ACL before reading or writing.
   Client-side gating is UX only; the server never trusts client claims about
   identity or membership.
3. **Per-record rejection, not whole-push failure.** A push containing one
   record for a trip the user cannot write reports that record under
   `pushed.rejected` and applies the rest. Sync must stay resilient for
   offline-first clients.
4. **Memberships ride on the sync response.** `pull` is unchanged in shape
   except it now spans all accessible trips; a sibling `memberships` array
   (tripId + role) drives client tripAccess. No extra round trip.
5. **Revocation = purge.** If a non-owned local trip disappears from
   `memberships`, the client deletes it locally. Owned trips are exempt
   (pre-first-sync records). This is deliberate: removed members must not keep
   a live copy.
6. **Invite codes, no email infra.** Codes are crypto-random (>= 10 chars),
   optionally expiring and use-limited, revocable, redeemable only by signed-in
   users, idempotent on re-join.
7. **Migration is in-transaction and detectable.** Old schema = user_id column
   on mirror tables. Migration resolves trip_id from stored JSON; unresolvable
   legacy tombstones are dropped. Fresh DBs never run it.
8. **Viewer read-only is enforced in UI via `useTripAccess`,** hiding edit
   affordances on trip details (edit trip, activity CRUD, docs, Magic Wand,
   budget edit) and showing a read-only banner. Server rejection is the
   backstop, not the primary mechanism.

## Data-flow sketch (two users sharing a trip)

```
A (owner)            server                     B (editor)
create trip T   ->  trips(T, owner=A)
invite B       ->  trip_invites(code)
                   B redeems code        <-  trip_members(T, B, editor)
push activity  ->  ACL: A owns T, ok
pull                  -> memberships[T]=owner   pull -> tripAccess[T]=editor
                   B edits activity (local record keeps tripId=T)
push activity  ->  ACL: B member of T, ok (LWW vs stored)
A pulls        ->  sees B's activity (same trip-scoped record)
A removes B   ->  member row deleted
B syncs       ->  memberships lacks T  ->  client purges T locally
```

## Testing strategy

- Server: extend the real-session integration helpers. New
  `server/__tests__/sharing.test.js` (invites/members/join lifecycle + ACL
  matrix) and `server/__tests__/syncShared.test.js` (trip-scoped push/pull,
  per-record rejection, tombstone propagation, purge signal). Migration test
  builds a hand-crafted old-schema DB and asserts the upgrade.
- Frontend: `tripAccess` lifecycle + push filter + purge-on-revoke in
  `syncEngine.test.ts` (or a new `sharedSync.test.ts`); ShareDialog and join
  flow component tests with axe across themes; scoped-query updates covered by
  existing dashboard/details tests plus new cases.
- Gate per task: `npx vitest run` (frontend), `cd server && npx vitest run`,
  `npm run build`, `npm run lint`.

## Task order

See `tasks/todo.md`. T1 (server storage+ACL) and T2 (sharing API) are the
multi-user core; T3 client data layer; T4 UI; T5 gate + docs close.