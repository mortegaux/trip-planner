/**
 * Contrast pair gate (design-system T5, spec/SPEC-design-system.md).
 *
 * "Text pairs measured >= 4.5:1 (>= 3:1 large text) in all themes."
 * jsdom cannot compute rendered contrast, so this measures the token pairs
 * directly: parse tokens.css per theme, apply the WCAG 2.x relative
 * luminance formula, and assert every text pair clears 4.5:1.
 *
 * Pairs are the ones the app actually renders: body/secondary/muted text on
 * bg and surface, accent-as-text (small text uses --color-accent-text, not
 * the raw primary), button labels, status colors, danger fills.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';

const TOKENS_FILE = join(process.cwd(), 'src', 'tokens.css');

function themeBlocks(): Record<string, Record<string, string>> {
  const css = readFileSync(TOKENS_FILE, 'utf8');
  const iFieldnotes = css.indexOf('[data-theme="fieldnotes"]');
  const iSignal = css.indexOf('[data-theme="signal"]');
  const iSwatches = css.indexOf('/* Theme swatches');
  if (iFieldnotes < 0 || iSignal < 0 || iSwatches < 0) {
    throw new Error('tokens.css theme block markers not found');
  }
  const slices: Array<[string, string]> = [
    ['horizon', css.slice(0, iFieldnotes)],
    ['fieldnotes', css.slice(iFieldnotes, iSignal)],
    ['signal', css.slice(iSignal, iSwatches)],
  ];
  const out: Record<string, Record<string, string>> = {};
  for (const [theme, slice] of slices) {
    const tokens: Record<string, string> = {};
    for (const m of slice.matchAll(/(--[\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
      tokens[m[1]] = m[2];
    }
    out[theme] = tokens;
  }
  return out;
}

function luminance(hex: string): number {
  const m = hex.match(/^#([0-9a-f]{6})$/i);
  if (!m) throw new Error(`not a 6-digit hex: ${hex}`);
  const channel = (i: number) => {
    const c = parseInt(m[1].slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
}

function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  const [hi, lo] = la >= lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/** [foreground token, background token] - every pair the app renders as text. */
const TEXT_PAIRS: Array<[string, string]> = [
  ['--color-text', '--color-bg'],
  ['--color-text', '--color-surface'],
  ['--color-text-secondary', '--color-bg'],
  ['--color-text-secondary', '--color-surface'],
  ['--color-text-muted', '--color-bg'],
  ['--color-text-muted', '--color-surface'],
  ['--color-accent-text', '--color-bg'],
  ['--color-accent-text', '--color-surface'],
  ['--color-primary-text', '--color-primary'],
  ['--color-primary-text', '--color-primary-hover'],
  ['--color-on-fill', '--color-danger'],
  ['--color-on-fill', '--color-danger-hover'],
  ['--color-warning', '--color-bg'],
  ['--color-warning', '--color-surface'],
  ['--color-success', '--color-bg'],
  ['--color-danger', '--color-bg'],
];

const MIN_TEXT_CONTRAST = 4.5;

describe('contrast pairs (WCAG 2.x, text >= 4.5:1)', () => {
  const themes = themeBlocks();

  it('parses all three theme palettes', () => {
    expect(Object.keys(themes).sort()).toEqual(['fieldnotes', 'horizon', 'signal']);
    for (const tokens of Object.values(themes)) {
      for (const [fg, bg] of TEXT_PAIRS) {
        expect(tokens, `theme is missing ${fg} or ${bg}`).toHaveProperty(fg);
        expect(tokens).toHaveProperty(bg);
      }
    }
  });

  for (const [theme, tokens] of Object.entries(themes)) {
    it(`${theme}: every text pair clears ${MIN_TEXT_CONTRAST}:1`, () => {
      const failures: string[] = [];
      for (const [fg, bg] of TEXT_PAIRS) {
        const ratio = contrast(tokens[fg], tokens[bg]);
        if (ratio < MIN_TEXT_CONTRAST) {
          failures.push(
            `${fg} on ${bg}: ${ratio.toFixed(2)}:1 (${tokens[fg]} on ${tokens[bg]})`
          );
        }
      }
      expect(
        failures,
        `contrast below ${MIN_TEXT_CONTRAST}:1 - adjust the token values in tokens.css:\n${failures.join('\n')}`
      ).toEqual([]);
    });
  }
});