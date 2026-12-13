/**
 * PackingModal tests (ai-intelligence T5): empty state + generate wiring,
 * checklist rendering grouped by category, persisted check-off, error state,
 * axe. The AI bridge is mocked; applyPackingList's db logic is covered by
 * packingApply.test.ts. The checklist reads the real (fake-indexeddb) store.
 */
import { describe, it, expect, afterEach, vi, beforeEach } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { PackingModal } from '../components/PackingModal';
import { generatePackingListAI, applyPackingList } from '../utils/aiBridge';
import { db } from '../db';
import type { Trip, Activity } from '../db';

vi.mock('../utils/aiBridge', () => ({
  generatePackingListAI: vi.fn(),
  applyPackingList: vi.fn(),
}));

const trip = {
  id: 'trip-1',
  userId: 'user-1',
  name: 'Lisbon',
  startDate: '2027-04-02',
  endDate: '2027-04-05',
  destination: 'Lisbon, Portugal',
} as Trip;
const activities = [] as Activity[];

const renderModal = (props: Partial<React.ComponentProps<typeof PackingModal>> = {}) =>
  render(
    <PackingModal
      tripId="trip-1"
      trip={trip}
      activities={activities}
      onClose={vi.fn()}
      {...props}
    />
  );

beforeEach(async () => {
  await db.packingItems.clear();
  vi.mocked(generatePackingListAI).mockReset();
  vi.mocked(applyPackingList).mockReset();
});

afterEach(() => {
  cleanup();
});

describe('empty state + generate', () => {
  it('offers to generate when there is no list, and wires the AI call', async () => {
    const user = userEvent.setup();
    vi.mocked(generatePackingListAI).mockResolvedValue({ items: [], notes: '' });
    vi.mocked(applyPackingList).mockResolvedValue([]);

    renderModal();
    const btn = await screen.findByRole('button', { name: /Generate packing list/i });
    await user.click(btn);

    await waitFor(() => expect(generatePackingListAI).toHaveBeenCalled());
    const arg = vi.mocked(generatePackingListAI).mock.calls[0][0];
    expect(arg.trip.id).toBe('trip-1');
    await waitFor(() => expect(applyPackingList).toHaveBeenCalled());
  });

  it('surfaces a generate error', async () => {
    const user = userEvent.setup();
    vi.mocked(generatePackingListAI).mockRejectedValue(new Error('The AI service is busy right now.'));

    renderModal();
    await user.click(await screen.findByRole('button', { name: /Generate packing list/i }));

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('The AI service is busy right now.')
    );
  });
});

describe('checklist + check-off', () => {
  it('renders items grouped by category and persists check-off', async () => {
    const user = userEvent.setup();
    await db.packingItems.add({ id: 'p1', tripId: 'trip-1', name: 'Umbrella', category: 'Other', checked: false });
    await db.packingItems.add({ id: 'p2', tripId: 'trip-1', name: 'Hiking boots', category: 'Clothing', checked: false });

    renderModal();
    await waitFor(() => expect(screen.getByText('Umbrella')).toBeInTheDocument());
    expect(screen.getByText('Hiking boots')).toBeInTheDocument();
    expect(screen.getByText('Clothing')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('0 of 2 packed');

    // Check off the umbrella.
    const checkbox = screen.getByLabelText('Umbrella');
    await user.click(checkbox);

    await waitFor(async () => {
      const stored = await db.packingItems.get('p1');
      expect(stored!.checked).toBe(true);
    });
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('1 of 2 packed'));
  });

  it('offers Regenerate when a list already exists', async () => {
    await db.packingItems.add({ id: 'p1', tripId: 'trip-1', name: 'Umbrella', category: 'Other', checked: false });
    renderModal();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Regenerate/i })).toBeInTheDocument()
    );
  });
});

describe('a11y', () => {
  it('has no serious or critical axe violations', async () => {
    await db.packingItems.add({ id: 'p1', tripId: 'trip-1', name: 'Umbrella', category: 'Other', checked: false });
    const { container } = renderModal();
    await waitFor(() => screen.getByText('Umbrella'));
    const results = await axe.run(container);
    const bad = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(bad.map((v) => v.id)).toEqual([]);
  });
});