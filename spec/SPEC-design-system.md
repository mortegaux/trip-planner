# Spec: Design System — V1

Module: `design-system` (see `spec/capability-map.md`, approved)
Status: APPROVED - SPECIFY gate passed 2026-12-12. Direction ruling in `design-tile/DECISION.md`:
Horizon is the default theme; Field Notes and Signal ship as selectable themes.

ASSUMPTIONS I'M MAKING:
1. This module delivers tokens + fonts + core primitives + the style-tile gate; full page redesigns belong to `itinerary-planning` and friends.
2. Fonts are self-hosted via Fontsource variable packages; no CDN at runtime (offline-first app).
3. Three named themes instead of a light/dark axis: `horizon` (dark, default), `fieldnotes`
   (light), `signal` (light). A light variant of Horizon is deferred.
4. lucide-react icons stay (distinctiveness comes from composition, type, and color, not reinvented icons).
5. Themes are token overrides only; no theme-specific component code paths.
6. WCAG 2.2 AA is the bar, verified automatically (axe) plus vision-checked screenshots.
→ Correct me now or I'll proceed with these.

## Objective

Replace the current template-default visual layer (Inter + sky-500 on Tailwind slate, i.e. every
AI-generated app's default look) with a distinctive, accessible design system that every later
module builds on. Users are trip planners: individuals, families, groups, on phones mid-trip and
on laptops planning at home.

Deliverables:
1. **Style-tile option board (the gate).** Three visual directions rendered as real HTML, each
   with its own composition (not color swaps), showing the app's actual surfaces: trip dashboard,
   itinerary day view, activity card, budget summary. Screenshot, vision-verify, present to Mike.
   He chooses one direction + one headline font from a comparison sheet (4-6 candidates, real
   headlines per row, including Outfit — the face he picked for Nommable).
2. **Token layer.** `src/tokens.css` rewritten around the chosen direction: semantic color roles
   (surface/text/primary/accent/status), type scale, spacing, radius, shadow, motion. Light + dark.
   Components reference tokens only — zero raw hex/px values in component CSS (grep-enforced).
3. **Typography.** Self-hosted variable fonts (Fontsource), heading + body pairing from the
   chosen direction, weights re-tuned per face. Family names verified in built CSS.
4. **Core primitives** restyled on the new tokens: button (all states), text input, card, dialog,
   toast, badge, tab, list row, empty state. Existing components adopt tokens; no component is
   deleted or re-architected here.
5. **WCAG 2.2 AA baseline** (see Success Criteria).

## Directions (DECIDED - see design-tile/DECISION.md)

- **A. Horizon Refined - DEFAULT THEME.** Cool slate substrate, cyan accent, Inter.
- **B. Field Notes - THEME.** Warm paper, cartographic navy, trail-marker rust; Fraunces
  display + Atkinson Hyperlegible body. Travel-journal DNA.
- **C. Signal - THEME.** Bold editorial: cream/ink/electric orange, hard borders, offset
  shadows; Outfit display + Space Grotesk body.

## Tech Stack

- React 19 + Vite (existing), CSS custom properties (existing mechanism, rewritten)
- `@fontsource-variable/*` packages (new dev deps; ask-first boundary below)
- axe-core + @testing-library/jest-dom for automated a11y checks
- Browser tool + vision_analyze for visual verification (ui-design-workflow)

## Commands

```
Build:  npm run build
Test:   npx vitest run
Lint:   npm run lint
Typecheck: npx tsc -p tsconfig.json --noEmit
Dev:    npm run dev
Token grep gate: grep -rEn "#[0-9a-fA-F]{3,8}" src/components/*.css src/*.css | grep -v tokens.css
```

## Project Structure

```
src/tokens.css            → rewritten token layer (base roles + light/dark themes)
src/index.css             → global styles, token-only
src/components/*.css      → adopt tokens; no raw values
design-tile/              → the option board: standalone HTML, committed for review
src/__tests__/            → a11y + token tests live with existing tests
```

## Code Style

Tokens are the only visual vocabulary. Components say `var(--color-surface)`, never `#fff`.

```css
/* good */
.activity-card { background: var(--color-surface); border: 1px solid var(--color-border); }

/* banned */
.activity-card { background: #ffffff; border: 1px solid #e2e8f0; }
```

Font stacks come from tokens (`--font-heading`, `--font-body`); no component sets font-family.

## Testing Strategy

- **Token gate:** the grep above returns empty at every commit (part of the test gate).
- **A11y:** axe scan over rendered primitives in both themes; 0 serious/critical violations.
- **Contrast:** text pairs measured ≥ 4.5:1 (≥ 3:1 large text) in both themes.
- **Visual:** screenshot the real app (dashboard + itinerary) at 375px and desktop, light + dark,
  inspected with vision_analyze before declaring done. The option board itself is screenshot-verified
  before presentation (rows must look distinctly different; a silent font fallback = re-shoot).
- Existing 137 tests stay green at every commit.

## Boundaries

- **Always:** run test + lint + tsc + build gate per commit; tokens-only in component CSS;
  vision-verify screenshots in both themes; keep the app functional (offline core untouched).
- **Ask first:** adding Fontsource packages; deleting or replacing an existing component;
  changing the app's information architecture.
- **Never:** ship a component whose look is a stock library default (token tweaks over a library's
  visual DNA don't count as design); pick the direction myself — the tile gate decides; use emoji
  as icons; skip reduced-motion handling.

## Success Criteria

1. ~~Mike approves one direction~~ DECIDED: Horizon default, Field Notes + Signal as themes
   (`design-tile/DECISION.md`).
2. `src/tokens.css` rewritten as base roles + three `[data-theme]` blocks; the raw-hex grep
   gate is empty.
3. Theme picker ships: three swatch options, keyboard accessible, choice persisted, applied as
   `data-theme` on the document element. Old light/dark toggle replaced.
4. Chosen fonts self-hosted via Fontsource; family names confirmed in built CSS.
5. axe: 0 serious/critical violations on primitives in ALL THREE themes; contrast pairs pass.
6. Focus states visible on every interactive primitive; `prefers-reduced-motion` honored.
7. Touch targets ≥ 24px (WCAG 2.5.8), 44px preferred on mobile nav/actions.
8. Full gate green: 137+ tests, tsc, lint, production build.

## Out of Scope (Deferred)

- Full page/UX redesign of dashboard and itinerary (that is `itinerary-planning`).
- Illustrations, mascot, custom icon set (lucide stays; brand mark work is a later module).
- Print stylesheet redesign beyond token adoption.
- Component library adoption (MUI etc.) — explicitly rejected; hand-rolled primitives on tokens.
- Marketing/landing page for the app.

## Open Questions

All resolved 2026-12-12: direction = Horizon default + B/C as themes (DECISION.md);
Outfit stays a candidate (it headlines the Signal theme); three themes replace light/dark.