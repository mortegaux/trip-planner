# WCAG 2.2 AA Audit Ledger - Trip Planner

Module: `wcag-audit` (capability-map #9) | Spec: `spec/SPEC-wcag-audit.md`
Branch: `rearchitect-v2` | Started: 2026-12-13

Single source of truth for every accessibility finding: criterion, surface,
severity, fix, status. Nothing is marked "pass" without a real check behind it.

## Method

- **Automated (route-level):** axe-core ^4.14.1 via
  `src/__tests__/routesA11y.test.tsx`, which renders the COMPOSED view (app
  shell + route content) with seeded real data in all three themes. Blocking
  threshold: impact = `serious` or `critical`.
- **Automated (static):** `contrastPairs.test.ts` (text >= 4.5:1, all themes),
  `tokenGate.test.ts` (no raw hex / dangling tokens), `appShellA11y` +
  `primitivesA11y` (shell + primitives per theme), and component-level axe in
  9 suites (modals, DayExecution, etc.).
- **Scripted / manual:** the six WCAG 2.2 new AA criteria, keyboard-only flows,
  and reflow / text-spacing / reduced-motion / screen-reader checks - tracked
  below against their tasks.

## jsdom limitations (read this before trusting a green scan)

axe under jsdom covers structure / ARIA / label rules. Layout-dependent issues -
real focus occlusion under sticky chrome, actual pixel overlap, rendered
contrast - are NOT fully caught here. Those are cross-checked by
`contrastPairs.test.ts` (contrast) and the real-browser smoke pass (occlusion /
reflow). A green jsdom scan is necessary but not sufficient on its own.

## First pass (T1) - automated route-level axe

Date: 2026-12-13. Result: **0 serious/critical violations** on every surface.

| Surface | Themes | Serious/critical | Status |
|---|---|---|---|
| Dashboard (`/`) | horizon, fieldnotes, signal | 0 | pass |
| Trip itinerary (`/trip/:id`) | horizon, fieldnotes, signal | 0 | pass |
| Public share (`/view/:token`) | horizon, fieldnotes, signal | 0 | pass |
| Share import - valid (`/share/:data`) | horizon, fieldnotes, signal | 0 | pass |
| Share import - invalid link | horizon | 0 | pass |
| Settings dialog | horizon, fieldnotes, signal | 0 | pass |
| Account dialog (auth) | horizon, fieldnotes, signal | 0 | pass |

## Findings

None serious/critical in the first automated pass. Minor/moderate axe output is
not blocking; anything worth fixing is logged here as it is triaged.

## T2 close - remediation pass

Date: 2026-12-13. The T1 pass surfaced **zero serious/critical violations**, so
there was nothing to remediate. Re-verified the harness and re-ran the full
gate to close T2 honestly:

- Route-level axe suite (`routesA11y.test.tsx`): green, 0 serious/critical on
  every surface x 3 themes (included in the 51-file run below).
- Full gate: frontend 362/362 (51 files), server 66/66, tsc + lint + build green.

No fixes and no new regression tests (nothing to fix); T1 logged no
minor/moderate findings either. T2 closed with the ledger unchanged.

## Pending verification (not covered by automated axe)

These need scripted or manual checks and are tracked against their tasks:

| Criterion | What is checked | Task | Status |
|---|---|---|---|
| 2.4.11 Focus Not Obscured (Min) | focus never fully hidden under sticky topbar / BottomNav / toasts | T3 | pending |
| 2.5.7 Dragging Movements | itinerary reorder has an announced keyboard / single-pointer alternative | T3 | pending |
| 2.5.8 Target Size (Min) | interactive targets >= 24x24 CSS px (or spacing exception) | T3 | pending |
| 3.2.6 Consistent Help | help/contact mechanism in a consistent place | T3 | pending |
| 3.3.7 Redundant Entry | no re-entering info already provided in a flow | T3 | pending |
| 3.3.8 Accessible Authentication (Min) | no cognitive-function test required to log in | T3 | pending |
| 2.1.1 / 2.1.2 Keyboard, no traps | keyboard-only completes every core flow | T4 | pending |
| 2.4.3 / 2.4.7 Focus order + visible | focus order sensible, indicator visible throughout | T4 | pending |
| 1.4.4 / 1.4.10 Resize + Reflow | 200% zoom, 320px width | T5 | pending |
| 1.4.12 Text Spacing | text spacing without loss of content | T5 | pending |
| Reduced motion | `prefers-reduced-motion` honoured | T5 | pending |
| Screen reader behavior | landmarks, labels, live regions (toasts, sync status) | T5 | pending |

## Status legend

`pending` -> `in-progress` -> `fixed` (with regression test) or `documented`
(minor, with rationale). A criterion is never `fixed`/`pass` without a check.
