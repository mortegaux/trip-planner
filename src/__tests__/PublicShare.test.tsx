/**
 * PublicSharePage tests: the standalone read-only view behind /view/:token.
 * Covers the ready state, the unavailable state, empty itinerary, and an axe
 * scan of the rendered page.
 */
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import axe from 'axe-core';
import PublicSharePage from '../PublicShare';
import { fetchPublicTrip, type PublicTripResponse } from '../utils/publicClient';

vi.mock('../utils/publicClient', () => ({
  fetchPublicTrip: vi.fn(),
}));

const validData: PublicTripResponse = {
  trip: {
    name: 'Lisbon Long Weekend',
    destination: 'Lisbon, Portugal',
    startDate: '2027-04-02',
    endDate: '2027-04-05',
  },
  days: [
    {
      date: '2027-04-03',
      activities: [
        { title: 'Tram 28 ride', time: '09:30', date: '2027-04-03', location: 'Martim Moniz', category: 'Sightseeing', duration: 45 },
        { title: 'Pastel de nata stop', time: '11:00', date: '2027-04-03', location: 'Belém', category: 'Food', duration: 30 },
      ],
    },
    {
      date: '2027-04-04',
      activities: [
        { title: 'Miradouro sunset', time: '20:00', date: '2027-04-04', location: '', category: 'Sightseeing', duration: null },
      ],
    },
  ],
};

function renderPage(token = 'AAAA-BBBB-CCCC-DDDD-EEEE-FFFF') {
  return render(
    <MemoryRouter initialEntries={[`/view/${token}`]}>
      <Routes>
        <Route path="/view/:token" element={<PublicSharePage />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('PublicSharePage', () => {
  beforeEach(() => {
    vi.mocked(fetchPublicTrip).mockReset();
  });

  afterEach(() => {
    cleanup();
    document.documentElement.removeAttribute('data-theme');
  });

  it('renders the trip header and day-by-day itinerary', async () => {
    vi.mocked(fetchPublicTrip).mockResolvedValue({ ok: true, data: validData });
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Lisbon Long Weekend', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('Lisbon, Portugal')).toBeInTheDocument();
    // Day headings + activities.
    expect(screen.getByRole('heading', { name: /April 3/i })).toBeInTheDocument();
    expect(screen.getByText('Tram 28 ride')).toBeInTheDocument();
    expect(screen.getByText('Pastel de nata stop')).toBeInTheDocument();
    expect(screen.getByText('Miradouro sunset')).toBeInTheDocument();
    expect(screen.getByText('09:30')).toBeInTheDocument();
    expect(fetchPublicTrip).toHaveBeenCalledWith('AAAA-BBBB-CCCC-DDDD-EEEE-FFFF');
  });

  it('shows the unavailable state when the link is dead', async () => {
    vi.mocked(fetchPublicTrip).mockResolvedValue({
      ok: false,
      status: 404,
      message: 'This link is no longer available',
    });
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Link unavailable' })).toBeInTheDocument();
    expect(screen.getByText('This link is no longer available')).toBeInTheDocument();
    expect(screen.getByText(/can expire or be revoked/i)).toBeInTheDocument();
  });

  it('shows an empty state when the trip has no activities', async () => {
    vi.mocked(fetchPublicTrip).mockResolvedValue({
      ok: true,
      data: { trip: { name: 'New Trip', destination: '', startDate: '', endDate: '' }, days: [] },
    });
    renderPage();

    expect(await screen.findByText(/no activities have been added/i)).toBeInTheDocument();
  });

  it('renders visitor action buttons on the ready page', async () => {
    vi.mocked(fetchPublicTrip).mockResolvedValue({ ok: true, data: validData });
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Lisbon Long Weekend', level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /add to calendar \(\.ics\)/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /copy itinerary/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^print$/i })).toBeInTheDocument();
  });

  it('adopts the visitor\'s saved theme when present', async () => {
    localStorage.setItem('tp-theme', 'signal');
    vi.mocked(fetchPublicTrip).mockResolvedValue({ ok: true, data: validData });
    renderPage();
    await screen.findByRole('heading', { name: 'Lisbon Long Weekend', level: 1 });
    expect(document.documentElement.getAttribute('data-theme')).toBe('signal');
  });

  it('has no serious or critical axe violations', async () => {
    vi.mocked(fetchPublicTrip).mockResolvedValue({ ok: true, data: validData });
    const { container } = renderPage();
    await screen.findByRole('heading', { name: 'Lisbon Long Weekend', level: 1 });

    const results = await axe.run(container);
    const blocking = results.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
    expect(blocking.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });
});