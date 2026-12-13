# Spec: WCAG 2.2 AA Audit & Remediation - V1

Module: `wcag-audit` (capability-map #9). Depends on: `design-system`,
`shared-trips`, `external-share`, `itinerary-planning`, `trip-execution`
(all done). Cross-cutting gate that must clear before `production-delivery`
(#8) ships. Branch: `rearchitect-v2`.
Status: APPROVED by Mike 2026-12-13 - "go with your recs." Decisions locked:
(1) remediation breadth = fix serious/critical + the six WCAG 2.2 new AA
criteria now, document minor findings with rationale; (2) screen-reader depth =
best-effort manual NVDA/VoiceOver spot checks + documented (deep automated SR
out of scope); (3) audit ledger lives at `spec/audits/wcag-2.2-aa.md`.
Proceeding to PLAN.

## Goal

Prove the app meets **WCAG 2.2 Level AA** across every user-facing surface and
fix what does not. This is the pre-release accessibility gate so the
`production-delivery` stack can ship to individuals, families, and groups
without locking out keyboard, screen-reader, low-vision, or motor-impaired
users.

Success = zero serious/critical axe violations on every route in every theme,
every applicable WCAG 2.2 AA criterion passes, and a keyboard-only user can
complete every core flow end to end.

## Current state (grounded)

A solid a11y foundation already exists - this module verifies and fills gaps,
it does not start from zero:

- **Automated coverage today:** `appShellA11y.test.tsx` (axe on the app shell
  per theme), `primitivesA11y.test.tsx` (axe on design primitives per theme),
  `contrastPairs.test.ts` (every text pair x 3 themes clears 4.5:1),
  `tokenGate.test.ts` (no raw hex, no dangling CSS vars). 9 test files run
  axe-core ^4.14.1 at component level (PackingModal, RefineModal, DayExecution,
  etc.).
- **Foundations in place:** skip link (`.skip-link`), `:focus-visible` styles,
  reduced-motion blanket (design-system), and dnd-kit reorder already wires a
  **KeyboardSensor** next to PointerSensor (DayTimeline.tsx) - so a non-drag
  reorder path exists to verify, not build.
- **Surfaces to cover:** `/` (TripDashboard), `/trip/:id` (TripDetails:
  Itinerary / Map / Budget / Docs / Today tabs + Refine / BudgetEstimate /
  Packing / MagicWand / Share / ActivityForm modals + quick-note dialog),
  `/share/:data` (ShareImport), `/view/:token` (PublicSharePage - standalone,
  no chrome, no auth), auth UI (AccountDialog sign-in / sign-up), and
  SettingsDialog. Three themes: Horizon (default), Field Notes, Signal.

## Scope

**A. Automated baseline, extended to route level.** Today axe runs on the shell
and on isolated components. Add full-route scans - each route rendered with
real data, in all three themes - so violations that only appear in a composed
view (overlapping chrome, tab panels, dense itinerary) are caught.

**B. The six WCAG 2.2 new AA criteria** (the reason this is a 2.2 audit, not
2.1):

| Criterion | What we check | Known risk |
|---|---|---|
| 2.4.11 Focus Not Obscured (Min) | focused element never fully hidden under sticky topbar / BottomNav / toasts | trip page has sticky topbar + bottom nav |
| 2.5.7 Dragging Movements | every drag interaction has a single-pointer / keyboard alternative | itinerary reorder (KeyboardSensor exists - verify it is focusable + announced) |
| 2.5.8 Target Size (Min) | interactive targets >= 24x24 CSS px (or sufficient spacing) | icon-only header / checklist buttons |
| 3.2.6 Consistent Help | help/contact mechanism in a consistent place across pages | low risk |
| 3.3.7 Redundant Entry | user does not re-enter info already provided in a flow | share-import + auth flows |
| 3.3.8 Accessible Authentication (Min) | no cognitive-function test (e.g. transcription / memory) required to log in without an alternative | auth is magic-link / OAuth style - verify |

**C. Keyboard-only core flows.** Tab order + focus management, and completion
of: create a trip, add an activity, reorder it (keyboard), check it off, edit
the budget, open + close every modal (focus trapped in, focus returned out),
sign in / out. No keyboard traps (2.1.2), focus visible throughout (2.4.7).

**D. Manual / scripted checks axe cannot do:** reflow at 320px width and 200%
zoom (1.4.10 / 1.4.4), text spacing (1.4.12), reduced motion honoured, and
best-effort screen-reader spot checks (heading/label landmarks, live regions
for toasts + sync status). SR is manual + documented; it is not fully
automatable here.

**E. Remediation + regression.** Every serious/critical finding is fixed in
this module and locked with a regression test (axe assertion, contrast pair,
target-size check, or keyboard-flow test). Minor findings are fixed if cheap,
otherwise documented with a rationale.

## Approach

- Extend the existing vitest + axe-core harness; no new heavy tooling. Add a
  route-level axe suite (jsdom + fake-indexeddb, seeded with a real trip) and a
  target-size / focus-not-obscured static check where automation helps.
- Run the audit surface-by-surface; log findings in a `spec/audits/wcag-2.2-aa.md`
  ledger (criterion, surface, severity, fix, status) so remediation is traceable.
- One finding cluster = one commit = green gate, matching the repo's rhythm.
- Re-run the full gate (frontend + server + tsc + lint + build) at close.

## Success Criteria

- 0 serious/critical axe violations across every route x every theme.
- All six WCAG 2.2 new AA criteria above pass (automated where possible, the
  rest documented manual verification).
- Contrast stays >= 4.5:1 (text) / >= 3:1 (non-text UI) in all themes (existing
  suite extended to any new pairs).
- A keyboard-only pass completes every core flow in criterion C with no trap.
- Interactive targets meet 24x24px minimum (or spacing exception).
- Focus is never fully obscured by sticky chrome.
- Findings ledger complete; every serious/critical fix has a regression test.
- Full gate green (frontend + server + tsc + lint + build).

## Boundaries

- **Always:** keep axe / contrast / token gate green; every remediation adds a
  regression test; record findings in the audit ledger.
- **Ask first:** any visual or interaction change that goes beyond an a11y fix
  (i.e. alters the approved design); adding a dependency.
- **Never:** delete, weaken, or skip an existing a11y test to make a scan pass;
  ship a known serious/critical violation; mark a criterion "pass" without a
  real check behind it.

## Out of Scope (Deferred)

- WCAG AAA (e.g. 2.4.13 Focus Not Obscured Enhanced, sign-language features) -
  AA is the committed bar; AAA is a later pass.
- Native mobile apps (PWA covers install).
- Deep automated screen-reader regression testing - manual + documented only.
- Multi-language / i18n accessibility (3.1.2 Language of Parts) - app is
  English-only for V1.
- The packing-list sync fast-follow (ai-intelligence deviation) - separate
  module, not part of this audit.

## Open Questions

1. **Remediation breadth:** fix every finding found, or fix serious/critical +
   target-size + focus-obscured now and document the minor ones? (Rec: fix
   serious/critical + the 2.2 criteria now, document minor with rationale.)
2. **Screen-reader depth:** best-effort manual NVDA/VoiceOver spot checks
   (rec), or invest in a deeper automated SR pass (out of scope here)?
3. **Audit ledger location:** `spec/audits/wcag-2.2-aa.md` (rec) - OK, or
   prefer a different home?
