/**
 * App-shell a11y scan (design-system T5, spec/SPEC-design-system.md).
 *
 * axe over the rendered app shell (topbar, nav, sync indicator, dialogs'
 * hosts) in each theme: 0 serious/critical violations. The primitives-level
 * scan lives in primitivesA11y.test.tsx (T4).
 *
 * jsdom limits: structure/ARIA/label rules only; rendered contrast is
 * covered by contrastPairs.test.ts instead.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '../context/ToastContext';
import { ThemeProvider } from '../context/ThemeContext';
import { AppRoutes } from '../App';
import { clearServerUrl } from '../utils/cloudConfig';
import * as authClient from '../utils/authClient';
import axe from 'axe-core';

// Keep the scan on the shell: lazy routes stay out of it.
vi.mock('../TripDashboard', () => ({ default: () => null }));
vi.mock('../TripDetails', () => ({ default: () => null }));
vi.mock('../components/ShareImport', () => ({ default: () => null }));

const THEMES = ['horizon', 'fieldnotes', 'signal'] as const;

describe('app shell: axe scan per theme', () => {
  beforeEach(() => {
    clearServerUrl();
    localStorage.clear();
    vi.restoreAllMocks();
    // No network in tests: boot hydration sees "not signed in".
    vi.spyOn(authClient, 'getSession').mockResolvedValue(null);
  });

  afterEach(() => {
    cleanup();
    document.documentElement.removeAttribute('data-theme');
  });

  for (const theme of THEMES) {
    it(`has no serious or critical violations in the ${theme} theme`, async () => {
      document.documentElement.setAttribute('data-theme', theme);
      const { container } = render(
        <MemoryRouter>
          <ThemeProvider>
            <ToastProvider>
              <AppRoutes />
            </ToastProvider>
          </ThemeProvider>
        </MemoryRouter>
      );
      const results = await axe.run(container);
      const blocking = results.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious'
      );
      expect(
        blocking.map((v) => `${v.id} (${v.nodes.length} node(s)): ${v.help}`)
      ).toEqual([]);
    });
  }
});