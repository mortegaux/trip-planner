# Tasks: design-system

Spec: `spec/SPEC-design-system.md` | Plan: `tasks/plan.md`
Rule: one task = one commit = green gate (vitest + tsc + lint + build).

- [x] T1 Theme architecture: tokens.css base + 3 theme blocks, ThemeContext three themes,
      persistence, data-theme attr, ThemePicker component + tests. Picker placed in a
      Settings dialog (gear button in topbar) per Mike 2026-12-12.
- [x] T2 Typography: Fontsource self-hosted fonts, per-theme font tokens, verify built CSS.
      Done 2026-12-12: 5 Fontsource packages imported in main.tsx; caught + fixed family-name
      mismatch (Fontsource registers "Inter Variable" etc., tokens.css said "Inter" - fonts
      would never have matched); headings now consume --font-heading; built CSS verified to
      emit woff2 for all 5 families. Extras: theme options upgraded to labeled rows with mini
      previews + checkmark (Mike feedback: bare swatch circles were not a look); settings
      dialog got sticky footer (Close never clipped) + max-height scroll; empty-state emoji
      swapped for inline SVG globe.
- [ ] T3 Token adoption: component CSS to tokens only, raw-hex gate test
- [ ] T4 Primitives: button/input/card/dialog/toast/badge/tab/list-row/empty-state on tokens,
      focus states, reduced motion
- [ ] T5 A11y verification: axe in 3 themes, contrast pairs, touch targets
- [ ] T6 Module close: full gate, theme screenshots, HERMES_ACTIVITY, push