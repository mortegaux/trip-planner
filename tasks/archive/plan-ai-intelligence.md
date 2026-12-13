# Plan: ai-intelligence V1

Spec: `spec/SPEC-ai-intelligence.md` (approved 2026-12-13). Capability-map #7.

## Locked decisions

1. Server-side feature registry (`server/aiFeatures.js`) + `POST /api/ai/:feature`.
   Prompts, output schemas, input validation, and prompt building all live
   server-side. Client sends structured trip context, receives typed `{ data }`.
2. Packing persists as a new synced `packingItems` entity (Dexie table + generic
   JSON-blob server mirror, no migration - same pattern activities used for
   `completedAt`).
3. Build all seven tasks; packing surface is a modal (no BottomNav growth).

## Components + dependencies

- **T1 Server registry + route** (`server/aiFeatures.js`, `server/ai.js`):
  registry of `refine|packing|budget|dayof`, each with systemInstruction,
  output schema, input validator, prompt builder. New `POST /api/ai/:feature`
  route: requireAuth, 503 w/o key, 404 unknown feature, 400 invalid input,
  server-side JSON parse, provider status passthrough. Existing `/api/generate`
  (Magic Wand) untouched. Depends on: nothing (foundation).
- **T2 Client bridge** (`src/utils/aiBridge.ts`): four typed functions
  (refineItineraryAI, generatePackingListAI, estimateBudgetAI,
  suggestDayOfAI) + input/output types; reuse friendlyAIError, getServerUrl,
  credentials. Depends on: T1 contract.
- **T3 Refine UI**: "Refine" action (canEdit) in itinerary toolbar -> review
  modal (proposed additions/changes) -> Apply as `suggested`/`ai`. Non-
  destructive. Depends on: T2.
- **T4 Budget UI**: "Estimate" action on BudgetCard -> per-activity estimates +
  budget read -> Apply fills `cost` on un-costed activities (as suggestions).
  Depends on: T2.
- **T5 Packing persistence + UI**: `packingItems` Dexie table + sync mirror +
  PackingModal (generate, grouped checklist, check-off). Depends on: T2. This
  is the schema addition (approved).
- **T6 Day-of UI**: "Suggest" affordance in DayExecution panel -> next-up /
  nearby / alternative suggestions. Depends on: T2 (+ trip-execution panel).
- **T7 Module close**: full gate, screenshots, HERMES_ACTIVITY entry, spec/todo
  status, push. Depends on: T1-T6.

## Implementation order + verification checkpoints

T1 -> T2 -> T3 -> T4 -> T5 -> T6 -> T7 (strictly sequential; each UI task rides
T2's contract). Checkpoints:
- T1: new server integration tests green (fake `generate`, no network).
- T2: client bridge unit tests green (request shape, credentials, fallback,
  error mapping).
- T3-T6: frontend tests + axe + token gate + contrast green per task.
- T7: full gate (frontend + server + tsc + lint + build) + real-browser smoke.

## Risks + mitigation

- **Gemini JSON reliability**: model may wrap JSON in fences or drift from the
  schema. Mitigation: server-side parse helper that strips code fences, validates
  shape, and returns a clean error on garbage; contract tests use a fake
  `generate` so parsing is unit-tested deterministically.
- **Packing sync (new entity)**: must ride the existing generic mirror + LWW +
  tombstones without a migration. Mitigation: mirror the activities pattern
  exactly; add a server sync test for packingItems push/pull.
- **Scope across 4 features**: each is independently cuttable. Mitigation: one
  task = one commit = green gate; ship each behind its own UI entry.
- **Prompt quality untestable offline**: fake `generate` proves the contract, not
  the prose. Mitigation: prompts written conservatively; optional manual smoke
  with a real GEMINI_API_KEY at T7 if one is available.

## Boundaries (inherited from spec)

Always: green gate per commit; tokens + WCAG; AI SDK for provider calls; session
auth on every AI route; output `suggested` until applied.
Ask first: further schema changes; new deps; Magic Wand contract changes.
Never: expose the key; hand-roll provider HTTP; silent writes; delete user data.