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
- [x] T3 Token adoption: component CSS to tokens only, raw-hex gate test.
      Done 2026-12-12: gate test `src/__tests__/tokenGate.test.ts` enforces two rules -
      zero raw hex literals in component CSS (tokens.css excluded) AND zero dangling
      var(--token) references. The dangling check caught 3 live bugs: --color-bg-rgb
      (welcome-overlay backdrop was silently unstyled), --color-text-primary
      (SyncIndicator hover), --color-primary-contrast (AccountDialog active tab, now
      --color-primary-text). Fixed: print.css white/black/#ddd -> new theme-neutral
      --color-print-* tokens; 5 raw `color: white` on danger/category fills -> new
      per-theme --color-on-fill (dark ink on Horizon pastels, white on the light themes);
      Accommodation badge hex moved to per-theme --color-accommodation. Gate verified
      to fail on a planted violation and pass clean. Full gate green: 149 tests, tsc,
      lint, build.
- [x] T4 Primitives: button/input/card/dialog/toast/badge/tab/list-row/empty-state on tokens,
      focus states, reduced motion
      Done 2026-12-12: added --color-control-hover (secondary/ghost control hover; --color-border
      is ink in Signal and would have swallowed cancel-btn text on hover) and fixed the 3
      cancel-btn hovers to use it. Badge contrast was structurally broken (solid category fills +
      one --color-on-fill cannot hold across 5 fills x 3 themes), so category badges became soft
      tinted chips: --badge-color set inline per category, CSS tints the chip via color-mix and
      keeps the label in --color-text, so contrast rides on the guaranteed text/surface pair.
      Global disabled state (opacity + not-allowed, hover/active guarded with :not(:disabled));
      link focus-visible; reduced-motion blanket block in index.css catches hardcoded keyframe
      durations (TripDetails fadeIn tokenized, SyncIndicator dead fallbacks removed). Added
      axe-core (frozen decision #5) + `primitivesA11y.test.tsx`: axe scan of all 9 primitives in
      horizon/fieldnotes/signal, 0 serious/critical each. Full gate green: 152 tests, tsc, lint,
      build.
- [x] T5 A11y verification: axe in 3 themes, contrast pairs, touch targets
      Done 2026-12-12: three new gates. (1) contrastPairs.test.ts computes WCAG
      ratios straight from tokens.css - 16 real text pairs x 3 themes, all must
      clear 4.5:1. It caught 7 real failures: Field Notes muted (3.28) and
      Signal muted/warning/success/primary-hover all 4.29-4.50 (hair under AA),
      plus Signal's electric orange #ff4d00 is only ~3:1 on cream as text.
      Fixes: new --color-accent-text token (Signal gets deeper burnt #c2410c for
      small text, electric orange stays on fills/borders); 13 accent-as-text CSS
      sites switched to it; muted darkened in both light themes; warning rust
      #b45309 -> #a84a08; Signal success #1a7f4e -> #19784a; Signal
      primary-hover #e04400 -> #e64700 (ink label was 4.496:1). (2)
      appShellA11y.test.tsx: axe over the rendered app shell in all 3 themes, 0
      serious/critical. (3) touchTargets.test.ts: declared-size audit - topbar
      icon buttons 36px, bottom nav 56px (44 preferred met), theme-picker option
      content 30px, drag handle 24px via padding + 16px grip. Full gate green:
      163 tests, tsc, lint, build.
- [x] T6 Module close: full gate, theme screenshots, HERMES_ACTIVITY, push
      Done 2026-12-12: full gate re-verified (frontend 163/163, server 20/20, tsc,
      lint, build). Screenshots for the record in design-tile/screenshots/: horizon,
      fieldnotes, and signal dashboards (1280x800), signal settings with the theme
      picker, signal mobile (390px, bottom nav). Pixel + vision verified. Headless
      capture quirk documented: hidden pages pause CSS animations, so captures call
      animation.finish() before snapping. HERMES_ACTIVITY entry appended. Module closed.
## Post-module polish: spacing & professional pass (Mike, 2026-12-12)

- [x] Padding/spacing audit + fixes, vision-verified
      Budget card rebuilt on CSS grid: true equal thirds (was flex tracks the
      content stretched), progress bar is now a full-width row below the stats
      (was a cramped 4th cell), Edit control is a 24px pencil icon inline on the
      value baseline (was a text button wrapping under it), labels single-line,
      all cells left-aligned. Dates: parseLocalDate utility fixes the UTC-parse
      off-by-one (day pills showed Sep 30 for Oct 1 activities; trip cards showed
      5/31 for 6/1); unit tests added. Activity rows: 16px padding, badge-to-text
      8px, action buttons right-aligned (margin-left auto) + wider padding. Page
      gutters: topbar now shares the content gutter (max-width + matching padding,
      24px mobile / 40px desktop) instead of pinning to the viewport edge; dashboard
      and trip-details containers aligned to the same scale. Install banner: no
      longer clips content (padding reserved via :has) and on mobile stacks above
      the bottom nav instead of burying it (136px clearance). Mobile: trip content
      reserves 72px above the fixed nav. Sample data: activities got dates (were
      missing -> "Invalid Date" groups) and valid categories (Art/Relaxation/Nature/
      Adventure/Culture -> Sightseeing/Other). Magic-wand button got an aria-label.
      Record screenshots recaptured. Full gate green: 166 tests, tsc, lint, build.
