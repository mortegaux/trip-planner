/**
 * Touch target gate (design-system T5, spec/SPEC-design-system.md).
 *
 * "Touch targets >= 24px (WCAG 2.5.8), 44px preferred on mobile nav/actions."
 * jsdom performs no layout, so this audits the declared sizes of the
 * smallest interactive surfaces in the CSS: topbar icon buttons, the mobile
 * bottom nav bar, the theme-picker option content, and the drag handle.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';

const SRC_DIR = join(process.cwd(), 'src');
const read = (rel: string) => readFileSync(join(SRC_DIR, rel), 'utf8');

function ruleDecls(css: string, selector: string): string {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = css.match(new RegExp(`${esc}\\s*\\{([^}]*)\\}`));
  if (!m) throw new Error(`rule not found: ${selector}`);
  return m[1];
}

function px(decls: string, prop: string, selector: string): number {
  const m = decls.match(new RegExp(`${prop}:\\s*([\\d.]+)px`));
  if (!m) throw new Error(`${selector}: no ${prop} in px`);
  return parseFloat(m[1]);
}

const MIN_TARGET = 24; // WCAG 2.5.8
const MOBILE_PREFERRED = 44; // spec: preferred on mobile nav/actions

describe('touch targets (WCAG 2.5.8: >= 24px, 44px preferred on mobile nav)', () => {
  it('topbar icon buttons are at least 24x24', () => {
    const decls = ruleDecls(read('App.css'), '.topbar-icon-btn');
    expect(px(decls, 'width', '.topbar-icon-btn')).toBeGreaterThanOrEqual(MIN_TARGET);
    expect(px(decls, 'height', '.topbar-icon-btn')).toBeGreaterThanOrEqual(MIN_TARGET);
  });

  it('mobile bottom nav bar meets the 44px preference', () => {
    const css = read('components/BottomNav.css');
    const esc = '.bottom-nav'.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // The bar is declared twice (hidden by default, flex inside the mobile
    // media query); the height that matters is the largest declared one.
    const heights = [...css.matchAll(new RegExp(`${esc}\\s*\\{([^}]*)\\}`, 'g'))]
      .map((m) => m[1].match(/height:\s*([\d.]+)px/))
      .filter((m): m is RegExpMatchArray => m !== null)
      .map((m) => parseFloat(m[1]));
    expect(heights.length, 'no height declared for .bottom-nav').toBeGreaterThan(0);
    // Items are flex:1 columns filling this bar, so bar height is their height.
    expect(Math.max(...heights)).toBeGreaterThanOrEqual(MOBILE_PREFERRED);
  });

  it('theme picker option content clears 24px', () => {
    // The option is a button row; its preview swatch is the tallest fixed
    // child, and the row adds padding around it.
    const decls = ruleDecls(read('components/ThemePicker.css'), '.theme-picker-preview');
    expect(px(decls, 'height', '.theme-picker-preview')).toBeGreaterThanOrEqual(MIN_TARGET);
  });

  it('drag handle reaches 24px via padding around the 16px grip icon', () => {
    const decls = ruleDecls(read('components/ItineraryList.css'), '.drag-handle');
    expect(decls).toMatch(/padding:\s*var\(--space-1\)/);
    const rem = read('tokens.css').match(/--space-1:\s*([\d.]+)rem/);
    expect(rem, '--space-1 not found in tokens.css').toBeTruthy();
    const paddingPx = parseFloat(rem![1]) * 16; // 1rem = 16px default root
    const ICON_PX = 16; // grip svg width/height in ItineraryList.tsx
    expect(paddingPx * 2 + ICON_PX).toBeGreaterThanOrEqual(MIN_TARGET);
  });
});