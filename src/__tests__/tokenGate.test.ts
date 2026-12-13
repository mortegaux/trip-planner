/**
 * Token gate (design-system T3, spec/SPEC-design-system.md).
 *
 * Components reference var(--token) ONLY. Two enforced rules:
 *  1. No raw hex color literals in any CSS file under src/ (tokens.css excluded).
 *  2. Every var(--token) used in component CSS is defined in tokens.css
 *     (no dangling references - they silently kill the style they guard).
 *
 * Runs at every gate: vitest + tsc + lint + build.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';

const SRC_DIR = join(process.cwd(), 'src');
const TOKENS_FILE = join(SRC_DIR, 'tokens.css');

function collectCssFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      out.push(...collectCssFiles(full));
    } else if (entry.endsWith('.css')) {
      out.push(full);
    }
  }
  return out;
}

function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

function componentCssFiles(): string[] {
  return collectCssFiles(SRC_DIR).filter((f) => f !== TOKENS_FILE);
}

// Hex color literals: 3, 4, 6, or 8 hex digits. ID selectors like #root or
// #tripName never match (their first char after # is not a hex digit); if one
// ever looks hex-like, rename it or add it to the allowlist below.
const HEX_COLOR = /#[0-9a-fA-F]{3,8}\b/g;
const HEX_ID_ALLOWLIST = new Set<string>();

describe('token gate', () => {
  it('scans a real set of component CSS files', () => {
    const files = componentCssFiles();
    expect(files.length).toBeGreaterThan(10);
  });

  it('component CSS contains no raw hex color literals', () => {
    const violations: string[] = [];
    for (const file of componentCssFiles()) {
      const rel = file.slice(SRC_DIR.length + 1);
      const lines = stripComments(readFileSync(file, 'utf8')).split('\n');
      lines.forEach((line, i) => {
        for (const match of line.matchAll(HEX_COLOR)) {
          if (HEX_ID_ALLOWLIST.has(match[0])) continue;
          violations.push(`${rel}:${i + 1}: ${match[0]} in "${line.trim()}"`);
        }
      });
    }
    expect(violations, `raw hex colors found (use tokens from tokens.css):\n${violations.join('\n')}`).toEqual([]);
  });

  it('every var(--token) in component CSS is defined in tokens.css', () => {
    const defined = new Set<string>();
    for (const m of stripComments(readFileSync(TOKENS_FILE, 'utf8')).matchAll(/(--[a-zA-Z0-9-]+)\s*:/g)) {
      defined.add(m[1]);
    }
    expect(defined.size).toBeGreaterThan(40);

    const missing: string[] = [];
    for (const file of componentCssFiles()) {
      const rel = file.slice(SRC_DIR.length + 1);
      const css = stripComments(readFileSync(file, 'utf8'));
      for (const m of css.matchAll(/var\(\s*(--[a-zA-Z0-9-]+)/g)) {
        if (!defined.has(m[1])) missing.push(`${rel}: ${m[1]}`);
      }
    }
    expect(missing, `undefined tokens referenced (define them in tokens.css or fix the name):\n${missing.join('\n')}`).toEqual([]);
  });
});