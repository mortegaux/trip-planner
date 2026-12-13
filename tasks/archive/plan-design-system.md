# Plan: design-system

Spec: `spec/SPEC-design-system.md` (APPROVED)
Decision: `design-tile/DECISION.md` - Horizon default; Field Notes + Signal as themes.
Prior module plans archived in `tasks/archive/`.

## Frozen architecture decisions

1. **Themes = token overrides.** `src/tokens.css` defines semantic base roles plus three
   `[data-theme="..."]` blocks: `horizon` (default, dark), `fieldnotes` (light), `signal`
   (light). No theme-specific component code paths, ever.
2. **ThemeContext keeps its provider/consumer API.** Theme values become
   `'horizon' | 'fieldnotes' | 'signal'`; persisted at `localStorage['tp-theme']`; applied as
   `data-theme` on `document.documentElement`. The old light/dark ThemeToggle becomes a
   ThemePicker (three swatches). Placement (Mike, 2026-12-12): the picker lives in a
   **Settings dialog** opened from a gear button in the topbar, not inline in the topbar.
   Tests wrapping `AppRoutes` in `ThemeProvider` keep working.
3. **Fonts self-hosted via Fontsource** (ask-first boundary cleared by spec approval):
   `@fontsource-variable/inter`, `@fontsource-variable/fraunces`,
   `@fontsource/atkinson-hyperlegible`, `@fontsource-variable/outfit`,
   `@fontsource-variable/space-grotesk`. Per-theme `--font-heading` / `--font-body` tokens.
   Browsers only fetch faces actually rendered; no CDN at runtime.
4. **Token gate is a test, not a habit.** A vitest test scans every CSS file under `src/`
   (excluding `tokens.css`) for hex color literals and fails on any hit. Runs at every gate.
5. **axe-core joins devDependencies** for automated a11y scans of primitives in all three themes.
6. **No component deletions or re-architecture.** Existing components adopt tokens in place;
   `itinerary-planning` and friends own page-level redesigns later.
7. **Server untouched.** Zero server changes in this module (same rule as client-identity).
8. **One task = one commit = green gate** (vitest + tsc + lint + build); existing tests never
   regress.

## Task breakdown

| # | Task | Deliverable | Gate note |
|---|------|-------------|-----------|
| T1 | Theme architecture | tokens.css rewrite (base + 3 theme blocks), ThemeContext three themes + persistence + `data-theme` attr, ThemePicker component, tests | old toggle tests updated in same commit |
| T2 | Typography | Fontsource packages installed, font imports, `--font-heading`/`--font-body` per theme, family names verified in built CSS | build output checked |
| T3 | Token adoption | every component CSS file converted to tokens; raw-hex gate test added and passing | gate test is the proof |
| T4 | Primitives | button (all states), text input, card, dialog, toast, badge, tab, list row, empty state restyled on tokens across all three themes; visible focus; reduced-motion | axe clean per theme |
| T5 | A11y verification | axe scans of primitives + app shell in 3 themes; contrast pair tests; touch-target check | 0 serious/critical |
| T6 | Module close | full gate (frontend + server), theme screenshots for the record, HERMES_ACTIVITY entry, push | tree clean |

## Test strategy

- Token gate: CSS scan test (T3 onward).
- ThemeContext: default = horizon, persistence round-trip, `data-theme` attribute applied,
  invalid stored value falls back to horizon.
- ThemePicker: keyboard operable, announces selection, calls setTheme.
- axe: `@axe-core/react` or axe-core against rendered primitives in each theme.
- Visual: screenshots of the real app in all three themes, vision-checked before T6 close.
- Existing 137 tests stay green at every commit; server 20/20 re-verified at T6.

## Risks

- Fontsource packages add build weight; subsetted woff2 keeps runtime cost low. Verified in
  build output at T2.
- ThemePicker replacing ThemeToggle may break existing ThemeToggle tests; they get updated in
  the same commit (allowed: tests encoding the old contract change with the contract).
- axe in jsdom has limits; it catches structure/ARIA/label issues, not rendered contrast.
  Contrast is measured separately from token values (computed pairs in a test).