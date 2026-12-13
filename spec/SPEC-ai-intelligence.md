# Spec: AI Intelligence - V1

Module: `ai-intelligence` (capability-map #7). Depends on: `client-identity`
(done), `itinerary-planning` (done); builds on `shared-trips` (done) +
`trip-execution` (done). Branch: `rearchitect-v2`.
Status: SHIPPED - T1-T7 complete 2026-12-13 (branch rearchitect-v2). Decisions
locked at approval: (1) server-side feature registry + POST /api/ai/:feature;
(2) packing = new synced `packingItems` entity (option A); (3) build all 7
tasks; packing surface = modal. Deviation on (2): the "rides sync free as a
generic mirror" assumption was false - sync is entity-specific (trips /
activities / documents only). Packing shipped V1 as a local-only Dexie v13
`packingItems` table (generate + persisted check-off); wiring it into the
frozen multi-tenant sync contract is a deliberate fast-follow, not silently
dropped. Full gate green: 343/343 frontend, 66/66 server, tsc, lint, build.

## Goal

Make the AI a real travel assistant, not just a one-shot generator. Today the
only AI surface is Magic Wand (generate a fresh itinerary from a destination
prompt). This module adds four purpose-built capabilities on top of the trip
you already have:

1. **Refine** - improve an existing itinerary (pacing, gaps, swaps, notes).
2. **Packing list** - a checklist generated from destination, dates, and plan.
3. **Budget estimate** - realistic costs for un-costed activities + a read on
   whether the plan fits the trip budget.
4. **Day-of suggestions** - what to do next / nearby / alternatives while
   traveling (rides the trip-execution day-of panel).

Magic Wand generation stays exactly as-is. Success = each capability produces
structured, reviewable output the user can apply, with the Gemini key and all
prompt logic staying server-side.

## Current state (grounded)

- **Server AI proxy** (`server/ai.js`): one route, `POST /api/generate`
  (router mounted at `/api`). Takes `{ prompt, systemInstruction }`, calls
  Vercel AI SDK `generateText` with `@ai-sdk/google`, model `gemini-3.8-flash`
  (override `GEMINI_MODEL`), `responseFormat: { type: 'json' }`, returns
  `{ text, model }`. `requireAuth` on the route; `GEMINI_API_KEY` required
  (503 if missing); provider status codes passed through (429/400/etc.), else
  502. 52/52 server tests green.
- **Client bridge** (`src/utils/aiBridge.ts`): `generateItineraryAI()` builds
  the system instruction + JSON schema **client-side**, POSTs to
  `${serverUrl}/api/generate` with `credentials: 'include'`, parses `text` as
  JSON -> `AIPlanningResponse`. `importAISuggestions()` writes activities with
  `status: 'suggested'`, `source: 'ai'`, `aiMetadata`. `friendlyAIError()` maps
  401/429/5xx/unconfigured to one-sentence messages. Tests in
  `src/__tests__/aiBridge.test.ts`.
- **UI entry**: a single Magic Wand button in the TripDetails header actions
  row, gated `canEdit`. `MagicWandModal` is a 3-step flow (prompt -> thinking
  -> review) using design tokens.
- **Data model** (`src/db.ts`): `Trip { name, startDate, endDate, destination?,
  budget?, currency?, homeCurrency?, exchangeRate? }`; `Activity { title, time?,
  location?, notes?, date, cost?, currency?, lat?, lng?, sortOrder?, duration?,
  category?, completedAt?, status, source, aiMetadata? }`; categories = Food /
  Transport / Sightseeing / Shopping / Accommodation / Other. No packing-list
  entity exists. `Document` is file-upload only (Blob).
- **Standing rules**: Vercel AI SDK owns provider wiring (no hand-rolled
  provider HTTP); the key never reaches the client; design-system tokens +
  WCAG 2.2 AA for all new UI; one task = one commit = green gate.

## Assumptions I'm making

1. **Scope is all four capabilities** (refine / packing / budget / day-of) plus
   keeping Magic Wand, per capability-map #7 and approved decision #4. If you
   want to stage them, say so and I'll sequence a subset first.
2. **Non-destructive by default.** AI output is always `status: 'suggested'`,
   `source: 'ai'`, and the user reviews before it lands. Refine will not delete
   or silently overwrite existing activities in V1; destructive "replace my
   itinerary" is deferred.
3. **Same auth + error contract** as Magic Wand: session cookie, `friendlyAIError`
   mapping, 503 when `GEMINI_API_KEY` is absent. Local-only mode (no server
   configured) shows a friendly "AI needs a server" state, never a crash.
4. **New UI uses existing design-system tokens + primitives** and passes the
   token gate, axe, and contrast suites. No new font/color primitives.
5. **No new provider deps.** Everything rides the existing `ai` +
   `@ai-sdk/google` already in `server/package.json`.

## Decision 1 (the big one): where do prompts + schemas live?

**Recommendation: move to server-side structured feature endpoints.**

- Today the generic `/api/generate` proxy is thin and the client owns the
  system prompt + JSON schema. That works for one feature but scatters prompt
  engineering across the frontend and puts AI "intelligence" on the client.
- Proposal: a server-side **feature registry** (`server/aiFeatures.js`) - one
  entry per capability (`refine`, `packing`, `budget`, `dayof`) holding its
  system instruction, output schema, input validator, and prompt builder. A new
  route `POST /api/ai/:feature` dispatches to it, validates structured trip
  input, calls the same `generate()`, parses JSON server-side, and returns
  `{ data, model }`. The existing `/api/generate` stays for Magic Wand
  (back-compat; migrating it into the registry is a deferred cleanup).
- Why: matches capability-map "server-side via AI SDK", centralizes + protects
  prompt quality, keeps ALL AI logic server-side (not just the key), makes each
  feature integration-testable with an injected fake `generate`, and gives the
  client a typed `{ data }` contract instead of hand-parsing.
- Alternative (cheaper, rejected for V1): keep the generic proxy and add
  client-side feature functions that build their own prompts. Faster, but
  prompts stay client-side and scattered - not really "server-side AI
  intelligence."

**-> Confirm server-side registry, or tell me to keep it client-side.**

## Decision 2: packing-list persistence

A generated packing list is only useful if it persists + can be checked off.
Options:

- **A (recommended): lightweight synced entity.** New `packingItems` Dexie table
  (`id, tripId, name, category, checked, updatedAt`), synced through the existing
  generic record mirror (server stores it as a JSON blob - no migration, same
  pattern activities used for `completedAt`). Family members share one list.
- B: local-only checklist (no sync). Simpler, but each device/family member gets
  their own list.
- C: ephemeral - generate, show, check off in the modal, don't persist. Cheapest,
  but the list vanishes; weak value.

**-> Recommend A. It is a schema addition, so it's flagged per boundaries.**

## Decision 3: build order / staging

All four is a sizable module. My suggested sequencing (each a task, green gate):

1. Server: feature registry + `POST /api/ai/:feature` + integration tests.
2. Client bridge: typed functions for all four features + tests.
3. Refine UI (itinerary) - highest daily value.
4. Budget-estimate UI (budget card) - small, high value.
5. Packing-list UI (+ persistence per Decision 2).
6. Day-of suggestions UI (trip-execution panel).
7. Module close: full gate, screenshots, activity log, push.

**-> Good to build all seven, or cut/defer any?**

## Data contracts (V1, high level)

Exact prompt text + schema are finalized in the prompt during implementation;
these are the shapes.

- **Refine** - in: `{ trip, activities, goal? }`. Out: `{ activities:
  AIActivity[], changes: string[], reasoning }` (suggested additions/notes;
  never deletes).
- **Packing** - in: `{ trip, activities }`. Out: `{ items: [{ name, category,
  quantity?, reason? }], notes }` (categories like Clothing / Toiletries /
  Electronics / Documents / Health / Misc).
- **Budget** - in: `{ trip, activities }`. Out: `{ estimates: [{ activityId?,
  title, estimatedCost, currency }], totalEstimate, budgetRead?: { budget,
  projected, delta, guidance } }`.
- **Day-of** - in: `{ trip, activities, now?, dayContext }`. Out: `{ nextUp?:
  string, suggestions: [{ title, time?, location?, reason }] }`.

## UI placement (brief)

- **Refine**: "Refine" action in the itinerary toolbar (canEdit) -> review modal
  (proposed changes) -> Apply as suggestions.
- **Budget**: "Estimate" action on BudgetCard -> shows per-activity estimates +
  budget read -> Apply fills `cost` on un-costed activities (as suggestions).
- **Packing**: "Packing list" action (new surface/tab or modal) -> generated
  checklist with check-off.
- **Day-of**: "Suggest" affordance inside the existing DayExecution panel.
- Every new action respects `canEdit`/viewer read-only and the shared-trips ACL.

## Success criteria

- Four new server endpoints (`/api/ai/refine|packing|budget|dayof`) each: auth
  required, 503 without `GEMINI_API_KEY`, 400 on invalid input, 404 unknown
  feature, provider status passthrough; integration-tested with an injected fake
  `generate` (no real network in tests).
- Client bridge exposes four typed functions; unit tests cover request shape,
  credentials, same-origin fallback, and friendly error mapping (mirroring the
  existing aiBridge tests).
- Each feature has a working, accessible UI entry gated by role; output lands as
  `suggested`/`ai` and is reviewable before it affects the trip.
- Token gate, axe, contrast, and full frontend + server suites green; tsc + lint
  + build green.
- Gemini key and all prompts remain server-side (assert no prompt/key leaks to
  the client bundle).

## Boundaries

- **Always**: green gate before each commit; design tokens + WCAG for new UI;
  Vercel AI SDK for any provider call; session-auth on every AI route; output is
  `suggested` until the user applies it.
- **Ask first**: new Dexie entities / server mirror tables (Decision 2); new npm
  deps; changing the existing Magic Wand contract.
- **Never**: commit or expose `GEMINI_API_KEY`; hand-roll provider HTTP; let AI
  output write `confirmed` records without user review; delete/overwrite user
  activities silently.

## Out of scope (deferred)

- Realtime/streaming AI responses (request/response is fine for V1).
- Destructive "replace my whole itinerary" refine flows.
- Weather/calendar API integrations feeding the AI (AI suggestions only).
- Migrating Magic Wand into the new registry (cleanup, post-V1).
- Per-feature usage tracking / cost metering beyond the existing AISession table.
- Multilingual prompt tuning (English V1).

## Open questions

1. Decision 1 - server-side registry OK? (recommended)
2. Decision 2 - packing persistence A/B/C? (recommend A)
3. Decision 3 - build all seven tasks, or cut/defer any?
4. Packing surface: new tab, or a modal off the itinerary/budget area? (I lean a
   modal to avoid growing BottomNav again.)