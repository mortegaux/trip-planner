/**
 * ShareDialog tests: safe external link creation (allowlisted payload only),
 * QR rendering, revocation, publish failure handling, standard share options,
 * and an axe scan of the open dialog with an active link + open QR code.
 */
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { render, screen, waitFor, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { ToastProvider } from '../context/ToastContext';
import type { Trip, Activity } from '../db';
import ShareDialog from '../components/ShareDialog';
import { publishPublicTrip, revokePublicTrip } from '../utils/publicClient';
import { downloadTripICS } from '../utils/exportIcs';

vi.mock('../utils/publicClient', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../utils/publicClient')>();
  return {
    ...actual,
    publishPublicTrip: vi.fn(),
    revokePublicTrip: vi.fn(),
  };
});

// Mock the ICS exporter so the .ics click test never touches
// URL.createObjectURL (not implemented in jsdom).
vi.mock('../utils/exportIcs', () => ({
  downloadTripICS: vi.fn(),
}));

const TRIP: Trip = {
  id: 'trip-1',
  name: 'Alps Adventure',
  destination: 'Zermatt',
  startDate: '2026-06-01',
  endDate: '2026-06-05',
  budget: 2400,
  currency: 'EUR',
  notes: 'PRIVATE-TRIP-NOTE',
};

const ACTIVITIES: Activity[] = [
  {
    id: 'act-1',
    tripId: 'trip-1',
    title: 'Gornergrat Train',
    date: '2026-06-02',
    time: '09:00',
    location: 'Zermatt Station',
    cost: 95,
    notes: 'PRIVATE-ACT-NOTE',
    category: 'Transport',
    duration: 45,
    status: 'confirmed',
    source: 'user',
  },
];

function renderDialog() {
  return render(
    <ToastProvider>
      <ShareDialog open trip={TRIP} activities={ACTIVITIES} onClose={() => {}} />
    </ToastProvider>,
  );
}

describe('ShareDialog', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.mocked(publishPublicTrip).mockReset();
    vi.mocked(revokePublicTrip).mockReset();
    vi.mocked(downloadTripICS).mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it('renders the safe external link section, standard share options, and portable copy', async () => {
    renderDialog();

    // Safe external link section with privacy notice.
    expect(await screen.findByRole('heading', { name: 'Safe External Link' })).toBeInTheDocument();
    expect(screen.getByText(/no account needed/i)).toBeInTheDocument();
    expect(screen.getByText(/never shared/i)).toBeInTheDocument();

    // Expiration select defaults to 30 days.
    const expiry = screen.getByLabelText(/link expiration/i) as HTMLSelectElement;
    expect(expiry.value).toBe('30');
    expect(screen.getByRole('button', { name: /create safe link/i })).toBeInTheDocument();

    // Standard share options.
    expect(screen.getByRole('button', { name: /copy itinerary/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /email itinerary/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /calendar \(\.ics\)/i })).toBeInTheDocument();

    // Portable editable copy with costs opt-in unchecked by default.
    expect(screen.getByRole('heading', { name: 'Send an Editable Copy' })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /include budget & activity costs/i })).not.toBeChecked();
  });

  it('publishes only allowlisted fields and shows the created link actions', async () => {
    const user = userEvent.setup();
    vi.mocked(publishPublicTrip).mockResolvedValue({
      ok: true,
      data: {
        token: 'TOKEN-123',
        path: '/view/TOKEN-123',
        createdAt: Date.now(),
        expiresAt: Date.now() + 30 * 86400000,
        manageToken: 'MANAGE-123',
      },
    });

    renderDialog();
    await user.click(screen.getByRole('button', { name: /create safe link/i }));

    await waitFor(() => expect(publishPublicTrip).toHaveBeenCalledTimes(1));
    const call = vi.mocked(publishPublicTrip).mock.calls[0][0];

    // Allowlisted trip/activity fields only: no notes, no budget, no costs.
    const serialized = JSON.stringify(call);
    expect(serialized).not.toContain('PRIVATE-TRIP-NOTE');
    expect(serialized).not.toContain('PRIVATE-ACT-NOTE');
    expect(serialized).not.toContain('2400');
    expect(serialized).not.toContain('95');
    expect(call.trip).toEqual({
      name: 'Alps Adventure',
      destination: 'Zermatt',
      startDate: '2026-06-01',
      endDate: '2026-06-05',
    });
    expect(call.activities).toEqual([
      {
        title: 'Gornergrat Train',
        date: '2026-06-02',
        time: '09:00',
        location: 'Zermatt Station',
        category: 'Transport',
        duration: 45,
      },
    ]);
    expect(call.expiresInDays).toBe(30);

    // Created link is displayed with its management actions.
    expect(await screen.findByText(`${window.location.origin}/view/TOKEN-123`)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /copy link/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^qr code$/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^open$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /revoke/i })).toBeInTheDocument();
  });

  it('renders an accessible QR code svg for an active link', async () => {
    const user = userEvent.setup();
    vi.mocked(publishPublicTrip).mockResolvedValue({
      ok: true,
      data: {
        token: 'TOKEN-QR',
        path: '/view/TOKEN-QR',
        createdAt: Date.now(),
        expiresAt: null,
        manageToken: 'MANAGE-QR',
      },
    });

    renderDialog();
    await user.click(screen.getByRole('button', { name: /create safe link/i }));
    await screen.findByRole('button', { name: /^qr code$/i });
    await user.click(screen.getByRole('button', { name: /^qr code$/i }));

    const svg = await screen.findByRole('img', { name: /qr code for alps adventure/i });
    expect(svg.tagName.toLowerCase()).toBe('svg');
    const path = svg.querySelector('path');
    expect(path).not.toBeNull();
    expect(path!.getAttribute('d')).toBeTruthy();
  });

  it('revokes a link with its manage token and removes it from UI and storage', async () => {
    const user = userEvent.setup();
    vi.mocked(publishPublicTrip).mockResolvedValue({
      ok: true,
      data: {
        token: 'TOKEN-REV',
        path: '/view/TOKEN-REV',
        createdAt: Date.now(),
        expiresAt: null,
        manageToken: 'MANAGE-REV',
      },
    });
    vi.mocked(revokePublicTrip).mockResolvedValue({ ok: true, data: { revoked: true } });

    renderDialog();
    await user.click(screen.getByRole('button', { name: /create safe link/i }));
    await screen.findByRole('button', { name: /revoke/i });

    // Link is persisted locally.
    expect(localStorage.getItem('tp_public_links_v1')).toContain('TOKEN-REV');

    await user.click(screen.getByRole('button', { name: /revoke/i }));

    await waitFor(() => {
      expect(revokePublicTrip).toHaveBeenCalledWith('TOKEN-REV', 'MANAGE-REV');
    });
    await waitFor(() => {
      expect(screen.queryByText(`${window.location.origin}/view/TOKEN-REV`)).not.toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: /revoke/i })).not.toBeInTheDocument();
    expect(localStorage.getItem('tp_public_links_v1') ?? '').not.toContain('TOKEN-REV');
  });

  it('shows an alert when publishing fails but keeps standard share options usable', async () => {
    const user = userEvent.setup();
    vi.mocked(publishPublicTrip).mockResolvedValue({
      ok: false,
      status: 500,
      message: 'Could not publish this trip. Please try again.',
    });

    renderDialog();
    await user.click(screen.getByRole('button', { name: /create safe link/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/could not publish this trip/i);

    // Standard share options remain present and usable.
    expect(screen.getByRole('button', { name: /copy itinerary/i })).toBeEnabled();
    expect(screen.getByRole('link', { name: /email itinerary/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /calendar \(\.ics\)/i })).toBeEnabled();

    // The .ics option works without invoking URL.createObjectURL.
    await user.click(screen.getByRole('button', { name: /calendar \(\.ics\)/i }));
    expect(downloadTripICS).toHaveBeenCalledWith(TRIP, ACTIVITIES);
  });

  it('has no serious or critical axe violations with an active link and open QR code', async () => {
    const user = userEvent.setup();
    vi.mocked(publishPublicTrip).mockResolvedValue({
      ok: true,
      data: {
        token: 'TOKEN-AXE',
        path: '/view/TOKEN-AXE',
        createdAt: Date.now(),
        expiresAt: null,
        manageToken: 'MANAGE-AXE',
      },
    });

    const { container } = renderDialog();
    await user.click(screen.getByRole('button', { name: /create safe link/i }));
    await screen.findByRole('button', { name: /^qr code$/i });
    await user.click(screen.getByRole('button', { name: /^qr code$/i }));
    await screen.findByRole('img', { name: /qr code for alps adventure/i });

    const results = await axe.run(container);
    const blocking = results.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious',
    );
    expect(blocking.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });
});