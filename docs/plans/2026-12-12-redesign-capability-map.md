# Trip Planner Redesign - Capability Map (Phase 0)

Date: 2026-12-12
Branch: `rearchitect-v2`
Status: PROPOSED - awaiting Mike's approval before any module spec is written
Extends: `2026-12-12-rearchitecture-v2.md` (G1 + G2 complete; G3-G6 absorbed below)

## Goal

Turn the working offline-first planner + rebuilt cloud layer into a scalable
professional product: multi-user with real access control, external sharing,
genuine planning AND trip-execution assistance, WCAG 2.2 AA, distinctive
non-generic design, for individuals, families, and groups.

## Foundation state (already landed)

- Server boots and is integration-tested: better-auth (drizzle + SQLite),
  session-only identity, sync mirror with LWW + tombstones, AI proxy on
  Vercel AI SDK 7. 20/20 server tests, 94/94 frontend tests, build green.
- Blueprint gates G1, G2 complete. G3 (client identity) becomes module 1.

## Capability map

Module ids are stable, kebab-case, and never renamed. Dependencies are acyclic.

| # | module id | responsibility | depends on |
|---|-----------|----------------|------------|
| 1 | `client-identity` | Login/signup UI, session hydration, server URL config, syncEngine with credentials, migrate legacy `default-user` local records to the signed-in account. Blueprint G3. | server (done) |
| 2 | `design-system` | Tokens, typography, palette, component primitives, motion principles; WCAG 2.2 AA baseline built in (contrast, focus, semantics, reduced motion). Distinctive, not template-pretty. | - |
| 3 | `shared-trips` | Server-side trip membership + roles (owner/editor/viewer), trip-scoped record storage replacing per-user-only mirror, invite flow, member management UI. The multi-user core. | 1 |
| 4 | `external-share` | Revocable, optionally expiring read-only public links. Viewers need no account. Public read API + public view page. | 3 |
| 5 | `itinerary-planning` | Planning UX rebuilt on the design system: dashboard, day-by-day timeline, map, budget, documents. | 1, 2 |
| 6 | `trip-execution` | Day-of mode: what is next now, check-off, quick notes, live updates visible to collaborators. | 5, 3 |
| 7 | `ai-intelligence` | Beyond Magic Wand: itinerary refinement, packing lists, budget estimates, day-of suggestions. Server-side via AI SDK; keys stay server-side. | 1, 5 |
| 8 | `production-delivery` | One-paste Portainer stack (web + server), node:24, healthchecks, non-root, DEPLOYMENT.md, CI, update story. Blueprint G4 + G6. | 1-7 |
| 9 | `wcag-audit` | Cross-cutting gate: automated + manual WCAG 2.2 AA verification across every UI module; remediation before release. | 2, 3, 4, 5, 6 |

## Build order

- Wave 1 (parallel): `client-identity`, `design-system`
- Wave 2: `shared-trips`, `itinerary-planning`
- Wave 3: `external-share`, `trip-execution`, `ai-intelligence`
- Wave 4: `wcag-audit`
- Wave 5: `production-delivery` (then docs/release, blueprint G6)

## Decisions needing Mike's approval

1. **Shared storage model.** Move from per-user mirror to trip-scoped records
   with server-side membership/ACLs, so families collaborate on ONE live trip
   (recommended). Alternative: copy-on-share (each member keeps their own
   copy; simpler, but no single source of truth).
2. **Design direction.** Before components, `design-system` produces a small
   style tile (type scale, palette, sample cards, motion rules) for sign-off.
   No component building until the tile is approved.
3. **External sharing defaults.** Read-only, opt-in per trip, revocable,
   optional expiry, no account required for viewers.
4. **AI scope.** Magic Wand generation stays; add refinement, packing,
   budget, day-of suggestions. Server holds the key; client never sees it.

## Out of scope (deferred)

- Native mobile apps (PWA covers install)
- Realtime collaborative editing (LWW + refresh is enough for v2; CRDTs later)
- Payments/monetization
- Third-party integrations (calendar, weather APIs) beyond AI suggestions
- Postgres migration path (drizzle adapter makes it possible later; SQLite
  is the zero-config default per Mike's rule)

## Process

Per spec-driven-development: one module spec per gate, human review at each
gate (SPECIFY -> PLAN -> TASKS -> IMPLEMENT), every module traced to an id
above. Small verified increments only; no big-bang drops.