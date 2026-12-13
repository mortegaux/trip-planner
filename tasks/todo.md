# Tasks: shared-trips

Spec: `spec/SPEC-shared-trips.md` | Plan: `tasks/plan.md`
Rule: one task = one commit = green gate (vitest frontend + server, tsc, lint, build).

- [ ] T1 Server: trip-scoped storage + ACL in sync. New schema (trips.owner_id,
      activities/documents keyed by trip, trip_members, trip_invites, trip-scoped
      deleted_records) + in-transaction migration from the legacy per-user mirror.
      sync.js: per-record ACL validation on push (trips before children, tombstones
      last, per-record rejection report), pull spans all accessible trips, fresh
      membership trips bypass the since-filter, memberships array in responses,
      deletion tombstones reach former members via surviving member rows.
      Tests: syncShared.test.js, migration.test.js, updated sync.test.js.
- [ ] T2 Server: sharing API. server/sharing.js at /api/shares: invite create/list/
      revoke, join (idempotent, expiry/use-limit/revocation checks), member list,
      role change, member remove/leave. Owner-only management, 403/404/409/410
      semantics, no cross-owner leaks. Tests: sharing.test.js.
- [ ] T3 Client: data layer. Dexie v12 (tripAccess table, tombstone tripId +
      backfill), syncEngine: writable-trip push filter, memberships -> tripAccess,
      purge-on-revoke, join seeding via next sync. Access-aware scoped queries
      (trips visible if owned OR in tripAccess; all records of an accessible trip
      visible). useTripAccess hook. Tests.
- [ ] T4 UI: ShareDialog (member list, invite create/copy/revoke, role change,
      remove; read-only for non-owners), join flow on dashboard + ?join= deep link,
      viewer read-only gating (banner + hidden edit affordances). Token-only CSS,
      axe 0 serious/critical in all 3 themes. Tests.
- [ ] T5 Module close: full gate re-verified, HERMES_ACTIVITY.md entry,
      screenshots, spec/todo status updates, push.