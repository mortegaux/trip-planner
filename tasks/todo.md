# Tasks: design-system

Spec: `spec/SPEC-design-system.md` | Plan: `tasks/plan.md`
Rule: one task = one commit = green gate (vitest + tsc + lint + build).

- [x] T1 Theme architecture: tokens.css base + 3 theme blocks, ThemeContext three themes,
      persistence, data-theme attr, ThemePicker component + tests. Picker placed in a
      Settings dialog (gear button in topbar) per Mike 2026-12-12.
- [ ] T2 Typography: Fontsource self-hosted fonts, per-theme font tokens, verify built CSS
- [ ] T3 Token adoption: component CSS to tokens only, raw-hex gate test
- [ ] T4 Primitives: button/input/card/dialog/toast/badge/tab/list-row/empty-state on tokens,
      focus states, reduced motion
- [ ] T5 A11y verification: axe in 3 themes, contrast pairs, touch targets
- [ ] T6 Module close: full gate, theme screenshots, HERMES_ACTIVITY, push