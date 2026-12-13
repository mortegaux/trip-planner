/**
 * Dashboard behavior for shared trips: join entry + deep link, role badges,
 * and delete gating (viewers never see the delete control).
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '../context/ToastContext';
import { db, setCurrentUserId } from '../db';
import TripDashboard from '../TripDashboard';
import { setServerUrl, clearServerUrl } from '../utils/cloudConfig';
import { joinTrip } from '../utils/sharesClient';

vi.mock('../utils/sharesClient', () => ({
  joinTrip: vi.fn(),
}));

function renderDashboard(initialEntries = ['/']) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <ToastProvider>
        <TripDashboard />
      </ToastProvider>
    </MemoryRouter>
  );
}

describe('TripDashboard - shared trips', () => {
  beforeEach(async () => {
    await db.trips.clear();
    await db.activities.clear();
    await db.documents.clear();
    await db.tripAccess.clear();
    setCurrentUserId('me');
    setServerUrl('https://trip.example.com');
    vi.mocked(joinTrip).mockReset();
  });

  afterEach(() => {
    clearServerUrl();
  });

  it('offers a Join Trip entry that opens the invite dialog', async () => {
    const user = userEvent.setup();
    renderDashboard();

    await user.click(screen.getByRole('button', { name: /join trip/i }));
    expect(await screen.findByLabelText(/invite code/i)).toBeInTheDocument();
  });

  it('opens the join dialog prefilled from a ?join= deep link', async () => {
    renderDashboard(['/?join=QWERTYUIOP']);
    const input = await screen.findByLabelText(/invite code/i);
    expect(input).toHaveValue('QWERTYUIOP');
  });

  it('shows a View only badge and hides delete for viewer trips', async () => {
    await db.trips.add({
      id: 't-view',
      userId: 'owner-x',
      name: 'Watch Party',
      startDate: '2026-06-01',
      endDate: '2026-06-05',
    });
    await db.tripAccess.put({ userId: 'me', tripId: 't-view', role: 'viewer', updatedAt: new Date().toISOString() });

    renderDashboard();
    expect(await screen.findByText('Watch Party')).toBeInTheDocument();
    expect(screen.getByText('View only')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /delete Watch Party/i })).not.toBeInTheDocument();
  });

  it('shows a Shared badge but keeps delete for editor trips', async () => {
    await db.trips.add({
      id: 't-edit',
      userId: 'owner-x',
      name: 'Collab Trip',
      startDate: '2026-06-01',
      endDate: '2026-06-05',
    });
    await db.tripAccess.put({ userId: 'me', tripId: 't-edit', role: 'editor', updatedAt: new Date().toISOString() });

    renderDashboard();
    expect(await screen.findByText('Collab Trip')).toBeInTheDocument();
    expect(screen.getByText('Shared')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /delete Collab Trip/i })).toBeInTheDocument();
  });

  it('counts every member\'s activities on a shared trip', async () => {
    await db.trips.add({
      id: 't-shared',
      userId: 'owner-x',
      name: 'Count Trip',
      startDate: '2026-06-01',
      endDate: '2026-06-05',
    });
    await db.tripAccess.put({ userId: 'me', tripId: 't-shared', role: 'editor', updatedAt: new Date().toISOString() });
    await db.activities.bulkAdd([
      { id: 'a1', tripId: 't-shared', userId: 'owner-x', title: 'Theirs', date: '2026-06-02', status: 'confirmed', source: 'user' },
      { id: 'a2', tripId: 't-shared', userId: 'me', title: 'Mine', date: '2026-06-02', status: 'confirmed', source: 'user' },
    ]);

    renderDashboard();
    expect(await screen.findByText('Count Trip')).toBeInTheDocument();
    expect(await screen.findByText('2 activities')).toBeInTheDocument();
  });
});