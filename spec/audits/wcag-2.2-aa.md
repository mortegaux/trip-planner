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

## T3 close - WCAG 2.2 new AA criteria + target size + focus-not-obscured

Date: 2026-12-13. Method: real-browser measurement (Chrome via CDP, viewport
emulation 1280x800 desktop / 390x844 mobile) against `vite preview` of the
production build, plus scripted regression tests in `wcag22.test.tsx`. Occlusion
was measured by focusing each interactive element, `scrollIntoView({block:
'nearest'})`, and computing overlap against every `position:fixed|sticky`
chrome element (excluding a chrome element that contains or is contained by the
target). Target size measured every visible interactive element's rendered box
against the 24x24 CSS px floor.

### Findings fixed (both real, both measured, both regression-guarded)

| Criterion | Surface | Finding | Fix | Verified |
|---|---|---|---|---|
| 2.4.11 Focus Not Obscured (Min) | Trip page, mobile 390x844 | The fixed 56px BottomNav parked over whatever the browser scrolled into view on focus: **26 of 44** focusable controls landed fully under it (e.g. "+ Add Activity" focused at top 795 / bottom 844, nav at 788-844, `elementFromPoint` at its centre returned the nav, not the button). No `scroll-margin` reserved the bottom chrome. | `scroll-margin-bottom: 96px; scroll-margin-top: 24px` on every interactive element (`index.css`). | Re-measured after rebuild: **0** content controls occluded (was 26). |
| 2.5.8 Target Size (Min) | Trip Map tab | Leaflet's default attribution links (`Leaflet`, `OpenStreetMap`) rendered **14px** tall, under the 24px floor. | `padding: 5px 2px` on `.leaflet-control-attribution a` (`index.css`). | Re-measured: both links now **27px** tall. |

### Scripted-criteria results (wcag22.test.tsx, 8 tests, all green)

- **2.5.7 Dragging Movements** - itinerary drag handles are keyboard-focusable,
  carry sortable semantics, and reorder works end-to-end via keyboard
  (Space to lift, arrows to move, Space/Enter to drop). Pass.
- **3.3.8 Accessible Authentication (Min)** - sign-in uses `autocomplete`
  tokens (email/`current-password`), sign-up swaps to `new-password` + name
  labels, and there are no challenge-like fields (no captcha / puzzle /
  transcription). Pass.
- **3.3.7 Redundant Entry** - quick-add pre-fills the day and never re-asks for
  trip identity already provided. Pass.

### 3.2.6 Consistent Help - documented (N/A)

The app ships **no help / contact / FAQ mechanism** (the only grep hit was the
word "helper" in a code comment). With no help content there is no help
mechanism to be consistent about, so the criterion is trivially satisfied. If a
help affordance is ever added it must appear in one consistent location. No fix
required; logged here so the reasoning is on the record.

### Minor / transient finding (documented, not fixed)

The PWA install banner's `slideUp` entrance (0.2s, `translateY(100%)` ->
`translateY(0)`, no `fill-mode`) briefly passes **over** the bottom nav while it
slides into its resting position (`bottom: 56px`, i.e. above the nav). This is a
~200ms transient during page load, not a persistent occlusion: the banner
settles above the nav, and under `prefers-reduced-motion` the blanket block
makes the animation instant (0.01ms) so those users never see the transit.
2.4.11 targets persistent occlusion of focused content, so this is logged as
minor rather than fixed - changing it would alter the intended slide-up design.

### Gate

Full gate re-run green after the fixes: frontend **370/370** (52 files, incl.
the 8 new `wcag22` tests), server **66/66**, tsc + lint + build green.
`tokenGate` and `contrastPairs` unaffected by the new CSS (no raw hex, no
dangling tokens). T3 closed.

## Pending verification (not covered by automated axe)

These need scripted or manual checks and are tracked against their tasks:

| Criterion | What is checked | Task | Status |
|---|---|---|---|
| 2.4.11 Focus Not Obscured (Min) | focus never fully hidden under sticky topbar / BottomNav / toasts | T3 | **fixed** (scroll-margin; was 26/44 occluded on mobile trip page, now 0; transient install-banner slide documented) |
| 2.5.7 Dragging Movements | itinerary reorder has an announced keyboard / single-pointer alternative | T3 | **pass** (wcag22 scripted tests) |
| 2.5.8 Target Size (Min) | interactive targets >= 24x24 CSS px (or spacing exception) | T3 | **fixed** (Leaflet attribution 14px -> 27px; all other surfaces already >= 24px) |
| 3.2.6 Consistent Help | help/contact mechanism in a consistent place | T3 | **documented** (no help mechanism exists; trivially satisfied) |
| 3.3.7 Redundant Entry | no re-entering info already provided in a flow | T3 | **pass** (wcag22 scripted tests) |
| 3.3.8 Accessible Authentication (Min) | no cognitive-function test required to log in | T3 | **pass** (wcag22 scripted tests) |
| 2.1.1 / 2.1.2 Keyboard, no traps | keyboard-only completes every core flow | T4 | pending |
| 2.4.3 / 2.4.7 Focus order + visible | focus order sensible, indicator visible throughout | T4 | pending |
| 1.4.4 / 1.4.10 Resize + Reflow | 200% zoom, 320px width | T5 | pending |
| 1.4.12 Text Spacing | text spacing without loss of content | T5 | pending |
| Reduced motion | `prefers-reduced-motion` honoured | T5 | pending |
| Screen reader behavior | landmarks, labels, live regions (toasts, sync status) | T5 | pending |

## Status legend

`pending` -> `in-progress` -> `fixed` (with regression test) or `documented`
(minor, with rationale). A criterion is never `fixed`/`pass` without a check.
