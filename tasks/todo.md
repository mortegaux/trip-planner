# Tasks: ai-intelligence V1

Spec: `spec/SPEC-ai-intelligence.md` | Plan: `tasks/plan.md`
Rule: one task = one commit = green gate (vitest frontend + server, tsc, lint, build).

- [x] T1 Server registry + route. `server/aiFeatures.js`: registry for
      `refine|packing|budget|dayof`, each with systemInstruction, output schema,
      input validator, prompt builder. Extend `server/ai.js` with
      `POST /api/ai/:feature` (requireAuth; 503 no key; 404 unknown; 400 invalid
      input; server-side JSON parse w/ fence-strip + shape validation; provider
      status passthrough). Existing `/api/generate` untouched. Integration tests
      with injected fake `generate` (no network). Verify: `npm test` in server/.
- [x] T2 Client bridge. Four typed functions in `src/utils/aiBridge.ts`
      (refineItineraryAI, generatePackingListAI, estimateBudgetAI,
      suggestDayOfAI) + input/output types; reuse friendlyAIError/getServerUrl/
      credentials; POST to `${serverUrl}/api/ai/:feature`. Unit tests: request
      shape, credentials, same-origin fallback, friendly error mapping.
      Verify: `npx vitest run src/__tests__/aiBridge.test.ts`.
- [x] T3 Refine UI. "Refine" action (canEdit) in the itinerary toolbar ->
      RefineModal: show proposed additions/changes + reasoning, Apply writes
      them as `status:'suggested'`, `source:'ai'`. Non-destructive (never
      deletes/overwrites). Tests + axe + token gate. Verify: vitest + axe.
- [x] T4 Budget UI. "Estimate" action on BudgetCard -> shows per-activity
      estimates + budget read (budget vs projected vs delta + guidance); Apply
      fills `cost` on un-costed activities as suggestions. Tests + axe.
      Verify: vitest + axe.
- [x] T5 Packing persistence + UI. New `packingItems` Dexie table (v13:
      `id, tripId, userId, name, category, checked, quantity, reason,
      updatedAt`) + PackingModal: generate grouped checklist, check-off
      persists locally. NOTE: shipped local-only - the approved "synced entity
      (option A)" assumed a generic sync mirror that does not exist (sync is
      entity-specific); extending the frozen sync contract is a fast-follow.
      Tests + axe + token gate. Verify: vitest + axe.
- [x] T6 Day-of UI. "Suggest" affordance in DayExecution panel -> next-up /
      nearby / alternative suggestions for the current day context.
      Informational only (never written to the itinerary). Tests + axe.
      Verify: vitest + axe.
- [x] T7 Module close: full gate (frontend + server + tsc + lint + build),
      real-browser smoke, record screenshots, HERMES_ACTIVITY.md entry,
      spec/todo status, push.
