/**
 * Route-level WCAG 2.2 AA audit harness (wcag-audit T1, spec/SPEC-wcag-audit.md).
 *
 * Renders each user-facing surface with real seeded data in all three themes and
 * runs axe-core over the COMPOSED view (app shell + route content), so overlap,
 * focus-occlusion, and dense-layout issues that isolated component scans miss
 * surface here. Findings are triaged in spec/audits/wcag-2.2-aa.md.
 *
 * jsdom limits: structure / ARIA / label rules. Real rendered contrast and
 * layout-dependent occlusion are covered by contrastPairs.test.ts and the
 * real-browser smoke pass respectively.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, cleanup, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { ToastProvider } from '../context/ToastContext';
import { ThemeProvider } from '../context/ThemeContext';
import { AppRoutes } from '../App';
import PublicSharePage from '../PublicShare';
import SettingsDialog from '../components/SettingsDialog';
import ShareDialog from '../components/ShareDialog';
import { db } from '../db';
import type { Trip, Activity } from '../db';
import { encodeSharePayload } from '../utils/shareLink';
import axe from 'axe-core';

const THEMES = ['horizon', 'fieldnotes', 'signal'] as const;
const TRIP_ID = 'audit-trip-1';

/** Seed a realistic trip + activities so composed views render real content. */
async function seedTrip() {
  await db.trips.clear();
  await db.activities.clear();
  await db.documents.clear();
  await db.trips.add({
    id: TRIP_ID,
    name: 'Audit Trip',
    startDate: '2027-04-02',
    endDate: '2027-04-06',
    destination: 'Reykjavik, Iceland',
    budget: 2000,
  } as Trip);
  const acts = [
    { title: 'Blue Lagoon', date: '2027-04-02', category: 'Sightseeing', cost: 80, time: '10:00', location: 'Grindavik' },
    { title: 'Golden Circle', date: '2027-04-03', category: 'Sightseeing', cost: 120, time: '09:00' },
    { title: 'Food tour', date: '2027-04-03', category: 'Food', cost: 50 },
  ];
  for (const a of acts) {
    await db.activities.add({
      id: crypto.randomUUID(),
      tripId: TRIP_ID,
      status: 'confirmed',
      source: 'user',
      ...a,
    } as unknown as Activity);
  }
}

function blocking(results: axe.AxeResults): string[] {
  return results.violations
    .filter((v) => v.impact === 'critical' || v.impact === 'serious')
    .map((v) => `${v.id} (${v.nodes.length} node(s)): ${v.help}`);
}

describe('route-level a11y audit (wcag-audit T1)', () => {
  beforeEach(async () => {
    localStorage.clear();
    vi.restoreAllMocks();
    await seedTrip();
  });

  afterEach(() => {
    cleanup();
    document.documentElement.removeAttribute('data-theme');
    vi.unstubAllGlobals();
  });

  /** Render the app shell + a route at `path` in `theme`, wait for content, scan. */
  async function scanRoute(
    path: string,
    theme: (typeof THEMES)[number],
    ready: () => Promise<unknown>
  ) {
    document.documentElement.setAttribute('data-theme', theme);
    const { container } = render(
      <MemoryRouter initialEntries={[path]}>
        <ThemeProvider>
          <ToastProvider>
            <AppRoutes />
          </ToastProvider>
        </ThemeProvider>
      </MemoryRouter>
    );
    await ready();
    return blocking(await axe.run(container));
  }

  for (const theme of THEMES) {
    it(`dashboard (${theme}): no serious/critical violations`, async () => {
      expect(await scanRoute('/', theme, () => screen.findByText(/Audit Trip/))).toEqual([]);
    });

    it(`trip itinerary (${theme}): no serious/critical violations`, async () => {
      // The trip name appears in several nodes; anchor on the h1 title so the
      // wait is unambiguous, then confirm an itinerary activity has rendered.
      expect(
        await scanRoute(`/trip/${TRIP_ID}`, theme, async () => {
          await screen.findByText('Audit Trip', { selector: 'h1' });
          await screen.findByText('Blue Lagoon');
        })
      ).toEqual([]);
    });
  }

  /** Public share page is standalone (no app shell); stub the public fetch. */
  function stubPublicFetch() {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          trip: { name: 'Public Trip', destination: 'Oslo', startDate: '2027-05-01', endDate: '2027-05-04' },
          days: [
            {
              date: '2027-05-01',
              activities: [
                { title: 'Vigeland Museum', time: '10:00', date: '2027-05-01', location: 'Frogner', category: 'Sightseeing', duration: 60 },
              ],
            },
          ],
        }),
      }))
    );
  }

  for (const theme of THEMES) {
    it(`public share page (${theme}): no serious/critical violations`, async () => {
      document.documentElement.setAttribute('data-theme', theme);
      stubPublicFetch();
      const { container } = render(
        <MemoryRouter initialEntries={['/view/audit-token']}>
          <Routes>
            <Route path="/view/:token" element={<PublicSharePage />} />
          </Routes>
        </MemoryRouter>
      );
      await screen.findByText('Public Trip');
      expect(blocking(await axe.run(container))).toEqual([]);
    });
  }

  /** Share-import route (/share/:data): valid preview + invalid-link states. */
  const validSharePayload = encodeSharePayload({
    v: 1,
    t: { name: 'Rome Getaway', startDate: '2027-06-01', endDate: '2027-06-05', destination: 'Rome', budget: 1500 },
    a: [{ title: 'Colosseum', date: '2027-06-01', time: '09:00', cost: 20, category: 'Sightseeing' }],
  });

  for (const theme of THEMES) {
    it(`share import - valid (${theme}): no serious/critical violations`, async () => {
      expect(
        await scanRoute(`/share/${validSharePayload}`, theme, () => screen.findByText('Shared Trip'))
      ).toEqual([]);
    });
  }

  it('share import - invalid link: no serious/critical violations', async () => {
    expect(
      await scanRoute('/share/not-a-valid-payload', 'horizon', () =>
        screen.findByText(/Invalid Share Link/)
      )
    ).toEqual([]);
  });

  /** Dialogs rendered directly (open) - they are not routes. */
  for (const theme of THEMES) {
    it(`settings dialog (${theme}): no serious/critical violations`, async () => {
      document.documentElement.setAttribute('data-theme', theme);
      const { container } = render(
        <ThemeProvider>
          <ToastProvider>
            <SettingsDialog open onClose={vi.fn()} />
          </ToastProvider>
        </ThemeProvider>
      );
      await screen.findByRole('dialog');
      expect(blocking(await axe.run(container))).toEqual([]);
    });

    it(`share dialog (${theme}): no serious/critical violations`, async () => {
      document.documentElement.setAttribute('data-theme', theme);
      const trip: Trip = {
        id: TRIP_ID,
        name: 'Audit Trip',
        startDate: '2027-04-02',
        endDate: '2027-04-06',
        destination: 'Reykjavik, Iceland',
        budget: 2000,
      };
      const activities: Activity[] = [
        {
          id: 'act-1',
          tripId: TRIP_ID,
          title: 'Blue Lagoon',
          date: '2027-04-02',
          time: '10:00',
          location: 'Grindavik',
          category: 'Sightseeing',
          cost: 80,
          status: 'confirmed',
          source: 'user',
        },
      ];
      const { container } = render(
        <ThemeProvider>
          <ToastProvider>
            <ShareDialog open onClose={vi.fn()} trip={trip} activities={activities} />
          </ToastProvider>
        </ThemeProvider>
      );
      await screen.findByRole('dialog');
      expect(blocking(await axe.run(container))).toEqual([]);
    });
  }
});