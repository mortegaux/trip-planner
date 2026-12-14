# Tasks: wcag-audit V1

Spec: `spec/SPEC-wcag-audit.md` | Plan: `tasks/plan.md`
Rule: one task = one commit = green gate (vitest frontend + server, tsc, lint, build).

- [x] T1 Audit harness + first-pass ledger. Create `spec/audits/wcag-2.2-aa.md`
      (columns: criterion, surface, severity, fix, status). Add a route-level axe
      suite (`src/__tests__/routesA11y.test.tsx`) rendering `/` (TripDashboard),
      `/trip/:id` (TripDetails + each tab), `/share/:data` (ShareImport), and the
      auth + settings dialogs, seeded with a real trip, in all three themes; stub
      fetch for `/view/:token` (PublicSharePage). Run the first pass, record every
      finding in the ledger. No remediation yet. Verify: `npx vitest run` + ledger
      committed.
- [x] T2 Remediate serious/critical findings. Fix every serious/critical item the
      T1 pass surfaced; add a regression test per fix (axe assertion, contrast
      pair, or targeted check). Never weaken an existing a11y test. Verify: full
      gate green + ledger statuses updated to fixed.
- [x] T3 WCAG 2.2 new AA criteria + target size + focus-not-obscured - scripted checks
      checks for 2.5.8 target size (>=24x24 or spacing), 2.4.11 focus not obscured
      under sticky topbar/BottomNav/toasts, 2.5.7 drag reorder keyboard
      announcement, 3.3.8 accessible auth, 3.2.6 consistent help, 3.3.7 redundant
      entry. Remediate + regression tests. Verify: gate green + ledger updated.
- [x] T4 Keyboard-only core flows. Scripted keyboard pass: create trip, add
      activity, reorder via keyboard, check off, open/close every modal (focus in +
      focus returned), sign in/out. No traps (2.1.2), focus visible (2.4.7).
      Remediate gaps + tests. Verify: gate green + ledger updated.
- [ ] T5 Manual checks: reflow / text spacing / reduced motion / SR. In a real
      browser: reflow at 320px + 200% zoom (1.4.10/1.4.4), text spacing (1.4.12),
      reduced motion, best-effort NVDA/VoiceOver spot checks (landmarks, live
      regions). Record in the ledger; remediate + tests where actionable.
      Verify: gate green + ledger updated.
- [ ] T6 Module close: full gate (frontend + server + tsc + lint + build),
      real-browser smoke across themes, ledger has zero open serious/critical
      items, HERMES_ACTIVITY.md entry, spec/todo status, push.
