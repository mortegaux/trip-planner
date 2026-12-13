# Plan: wcag-audit V1

Spec: `spec/SPEC-wcag-audit.md` (approved 2026-12-13). Capability-map #9.
Cross-cutting WCAG 2.2 AA gate that must clear before `production-delivery`.

## Locked decisions

1. **Remediation breadth:** fix serious/critical findings + the six WCAG 2.2
   new AA criteria now; document minor findings with a rationale.
2. **Screen-reader depth:** best-effort manual NVDA/VoiceOver spot checks,
   documented in the ledger. Deep automated SR is out of scope.
3. **Audit ledger:** `spec/audits/wcag-2.2-aa.md` - the single source of truth
   for every finding (criterion, surface, severity, fix, status).

## Approach

This module measures first, then fixes. We do not start remediation blind; T1
builds the measurement harness and produces a findings ledger, and later tasks
remediate against it.

- **Harness:** extend the existing vitest + axe-core ^4.14.1 setup (jsdom +
  fake-indexeddb + @testing-library/react). Add a route-level axe suite that
  renders each surface with a seeded real trip, in all three themes. This goes
  beyond the current shell/component-level scans and catches composed-view
  issues (sticky chrome over content, dense itinerary, tab panels).
- **Targeted checks:** scripted checks for the criteria axe cannot fully cover
  - target size (2.5.8), focus-not-obscured (2.4.11), keyboard reorder
  announcement (2.5.7), accessible auth (3.3.8). Manual reflow / text-spacing /
  reduced-motion / SR spot checks are performed in a real browser and recorded.
- **Remediation:** one finding cluster = one commit = green gate. Every
  serious/critical fix ships with a regression test. Existing a11y tests are
  never weakened to force a pass.

## Order + dependencies

T1 (harness + first-pass ledger) -> T2 (remediate serious/critical) ->
T3 (six 2.2 criteria + target size + focus-not-obscured) -> T4 (keyboard-only
flows) -> T5 (manual checks: reflow / text spacing / reduced motion / SR) ->
T6 (module close). T2-T5 all depend on T1's ledger; T3/T4/T5 are otherwise
independent and can be worked in any order after T2.

## Risks + mitigations

- **jsdom axe vs real browser divergence.** jsdom misses layout-dependent issues
  (actual overlap, real focus occlusion). Mitigation: cross-check the key
  surfaces (trip page with sticky topbar + bottom nav, public share page) in a
  real browser during the smoke pass and record anything jsdom missed.
- **PublicSharePage needs a server.** `/view/:token` fetches a public trip.
  Mitigation: stub `fetch` in the route-level suite to return a canned public
  projection; no live server needed.
- **Criteria that are not fully automatable** (3.3.8 accessible auth, 2.5.7
  drag announcement, SR behavior). Mitigation: scripted check where possible +
  documented manual verification in the ledger; never mark "pass" without a real
  check behind it.
- **Remediation brushing against approved design.** Boundary: a11y-only fixes
  (focus rings, target sizing, spacing, aria) are in scope; any visual/interaction
  change beyond an a11y fix is "ask first."
- **dnd-kit keyboard reorder exists but may be unannounced.** Verify the sortable
  items are focusable and that reorder state is announced (aria-live / dnd-kit
  announcements); add if missing.

## Verification checkpoints

- After T1: route-level axe suite green; ledger populated with findings + severities.
- After each remediation task: full gate green (frontend + server + tsc + lint +
  build) AND the new regression tests pass.
- At close (T6): real-browser smoke across themes + the ledger has zero open
  serious/critical items.
