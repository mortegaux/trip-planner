# Tasks: production-delivery

Spec: `spec/SPEC-production-delivery.md` | Plan: `tasks/plan.md`
Rule: one task = one commit = green gate where code is touched.

- [x] T1 Stack artifacts: Dockerfile.server, Dockerfile.web,
      docker-compose.yml, nginx.conf, .dockerignore. Verify: compose parses
      under a real YAML parser; on-disk bytes clean (no `***`, no secret
      values); no host-path bind mounts; no Unraid paths; nginx prefix
      preserved.
- [ ] T2 Production smoke of the exact container CMD: foreground script that
      spawns `node server/index.js` the way the container does (temp data
      dir, free port) and asserts boot fails fast without BETTER_AUTH_SECRET,
      /health 200, protected routes 401 without a session, and the
      signup -> login -> sync round-trip happy path. Delete temp artifacts
      after. Verify: every assertion passes.
- [ ] T3 DEPLOYMENT.md from the skill template: hosting requirements, Portainer
      compose + bare compose install paths, env table, Cloudflare -> NPM ->
      container chain, bootstrap curls, WAL-aware backup/restore, update
      story, rollback rule, security checklist, known gaps. Verify: no real
      secret values; full coverage.
- [ ] T4 CI: .github/workflows/ci.yml - npm ci, frontend tests, server tests,
      lint, builds, both image builds (no push). Verify: valid YAML; green on
      the module commit after push.
- [ ] T5 Runbook (vault Projects/trip-planner/, local only, not pushed) +
      module close: full gate (375/375 + 66/66 + lint + build),
      HERMES_ACTIVITY.md entry, spec/todo status, push.