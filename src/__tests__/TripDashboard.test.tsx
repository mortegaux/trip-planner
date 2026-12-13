import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '../context/ToastContext';
import { db } from '../db';
import TripDashboard from '../TripDashboard';

describe('TripDashboard', () => {
  beforeEach(async () => {
    await db.trips.clear();
    await db.activities.clear();
    await db.documents.clear();
  });

  it('renders empty state when no trips exist', async () => {
    render(<MemoryRouter><ToastProvider><TripDashboard /></ToastProvider></MemoryRouter>);
    expect(await screen.findByText(/no trips yet/i)).toBeInTheDocument();
  });

  it('renders trip cards for existing trips', async () => {
    // Verifies auto-generation of UUID when not explicitly provided
    await db.trips.add({ name: 'Japan 2026', startDate: '2026-03-01', endDate: '2026-03-15' } as unknown as import('../db').Trip);
    render(<MemoryRouter><ToastProvider><TripDashboard /></ToastProvider></MemoryRouter>);
    expect(await screen.findByText('Japan 2026')).toBeInTheDocument();
  });

  it('shows an inclusive days chip on trip cards', async () => {
    await db.trips.add({ name: 'Lisbon', startDate: '2027-04-02', endDate: '2027-04-05' } as unknown as import('../db').Trip);
    await db.trips.add({ name: 'Pop-in', startDate: '2027-05-01', endDate: '2027-05-01' } as unknown as import('../db').Trip);
    render(<MemoryRouter><ToastProvider><TripDashboard /></ToastProvider></MemoryRouter>);
    expect(await screen.findByText('Lisbon')).toBeInTheDocument();
    const chips = screen.getAllByTestId('trip-days-chip');
    expect(chips.some((c) => c.textContent === '4 days')).toBe(true);
    expect(chips.some((c) => c.textContent === '1 day')).toBe(true);
  });

  it('omits the days chip when the trip range is unusable', async () => {
    await db.trips.add({ name: 'No dates', startDate: '', endDate: '' } as unknown as import('../db').Trip);
    render(<MemoryRouter><ToastProvider><TripDashboard /></ToastProvider></MemoryRouter>);
    expect(await screen.findByText('No dates')).toBeInTheDocument();
    expect(screen.queryByTestId('trip-days-chip')).not.toBeInTheDocument();
  });

  it('creates a new trip via the form', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><ToastProvider><TripDashboard /></ToastProvider></MemoryRouter>);

    await user.click(screen.getByText('New Trip'));
    await user.type(screen.getByLabelText(/where are you going/i), 'Paris Trip');
    await user.type(screen.getByLabelText(/start date/i), '2026-06-01');
    await user.type(screen.getByLabelText(/end date/i), '2026-06-10');
    await user.click(screen.getByText('Create Trip'));

    expect(await screen.findByText('Paris Trip')).toBeInTheDocument();
  });

  it('deletes a trip with confirmation', async () => {
    await db.trips.add({ id: crypto.randomUUID(), name: 'Delete Me', startDate: '2026-01-01', endDate: '2026-01-05' });
    const user = userEvent.setup();
    render(<MemoryRouter><ToastProvider><TripDashboard /></ToastProvider></MemoryRouter>);

    expect(await screen.findByText('Delete Me')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /delete/i }));
    await user.click(screen.getByRole('button', { name: /confirm/i }));

    await waitFor(() => {
      expect(screen.queryByText('Delete Me')).not.toBeInTheDocument();
    });
  });

  it('prevents creating trip with end date before start date', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><ToastProvider><TripDashboard /></ToastProvider></MemoryRouter>);

    await user.click(screen.getByText('New Trip'));
    await user.type(screen.getByLabelText(/where are you going/i), 'Bad Trip');
    await user.type(screen.getByLabelText(/start date/i), '2026-06-10');
    await user.type(screen.getByLabelText(/end date/i), '2026-06-01');
    await user.click(screen.getByText('Create Trip'));

    expect(await screen.findByText(/end date must be after start date/i)).toBeInTheDocument();
  });
});
