# Style-Tile Decision

Date: 2026-12-12
Decision by: Mike

## Ruling

**Direction A (Horizon Refined) is the default theme.**
**Direction B (Field Notes) and Direction C (Signal) ship as optional themes.**

Users pick their theme; Horizon is what they see first.

## What each theme owns

| Theme | Mode | Palette | Type |
|-------|------|---------|------|
| `horizon` (default) | dark | slate + cyan glow | Inter |
| `fieldnotes` | light | paper + navy + rust + sage | Fraunces headings, Atkinson Hyperlegible body |
| `signal` | light | cream + ink + electric orange | Outfit headings, Space Grotesk body |

## Consequences

- Theme switching is a token-layer feature: `[data-theme]` overrides on semantic roles.
- A theme picker replaces the old light/dark toggle.
- A light variant of Horizon is NOT in scope for V1 (deferred).
- Fonts: all five families self-hosted via Fontsource; browsers only download faces actually rendered.

## Artifacts

- `design-tile/a-horizon.html`, `b-fieldnotes.html`, `c-signal.html` - the rendered option board.
- Screenshots reviewed via vision_analyze before the ruling (full page, icons fixed).