# Tasks: client-identity (V1)

Plan: `tasks/plan.md`. Spec: `spec/SPEC-client-identity.md`.
One task = one commit = green gate. Check off as completed.

- [x] T1 `cloudConfig.ts` + unit tests
- [x] T2 `authClient.ts` (better-auth client wrappers, 401 state) + tests
- [x] T3 `db.ts` `migrateLocalIdentity` + Dexie tests
- [x] T4 `syncEngine.ts` rewrite to frozen server contract + rewrite old tests
- [x] T5 `AccountDialog.tsx` + render tests
- [x] T6 `SyncIndicator.tsx` local-only / signed-out states + tests
- [x] T7 App boot hydration, basename `/`, aiBridge friendly errors
- [x] T8 Full gate (test + lint + build), HERMES_ACTIVITY, commit, push