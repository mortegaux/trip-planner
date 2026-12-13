/**
 * RefineModal tests (ai-intelligence T3): goal step, refine -> review flow,
 * apply wiring, empty + error states, axe. The AI bridge is mocked so these are
 * pure component tests; applyRefineSuggestions' db logic is covered separately.
 */
import { describe, it, expect, afterEach, vi, beforeEach } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { RefineModal } from '../components/RefineModal';
import { refineItineraryAI, applyRefineSuggestions } from '../utils/aiBridge';
import type { Trip, Activity } from '../db';

vi.mock('../utils/aiBridge', () => ({
  refineItineraryAI: vi.fn(),
  applyRefineSuggestions: vi.fn(),
}));

const trip = {
  id: 'trip-1',
  userId: 'user-1',
  name: 'Lisbon',
  startDate: '2027-04-02',
  endDate: '2027-04-05',
} as Trip;
const activities = [] as Activity[];

const renderModal = (props: Partial<React.ComponentProps<typeof RefineModal>> = {}) =>
  render(
    <RefineModal
      tripId="trip-1"
      trip={trip}
      activities={activities}
      onClose={vi.fn()}
      onComplete={vi.fn()}
      {...props}
    />
  );

beforeEach(() => {
  vi.mocked(refineItineraryAI).mockReset();
  vi.mocked(applyRefineSuggestions).mockReset();
});

afterEach(() => {
  cleanup();
});

describe('goal step', () => {
  it('shows the heading, an optional goal field, and the refine button', () => {
    renderModal();
    expect(screen.getByRole('heading', { name: 'Refine itinerary' })).toBeInTheDocument();
    expect(screen.getByLabelText(/What should I focus on/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Refine my itinerary/i })).toBeInTheDocument();
  });
});

describe('refine flow', () => {
  it('calls refineItineraryAI with the trip context and shows suggestions', async () => {
    const user = userEvent.setup();
    const result = {
      activities: [{ title: 'Time Out Market', date: '2027-04-03', category: 'Food', notes: 'locals love it' }],
      changes: ['Added a food hall evening'],
      reasoning: 'Filled the empty evening slot.',
    };
    vi.mocked(refineItineraryAI).mockResolvedValue(result);

    renderModal();
    await user.click(screen.getByRole('button', { name: /Refine my itinerary/i }));

    await waitFor(() => expect(screen.getByText('Time Out Market')).toBeInTheDocument());
    expect(refineItineraryAI).toHaveBeenCalledTimes(1);
    const arg = vi.mocked(refineItineraryAI).mock.calls[0][0];
    expect(arg.trip.id).toBe('trip-1');
    expect(screen.getByText('Filled the empty evening slot.')).toBeInTheDocument();
    expect(screen.getByText('Added a food hall evening')).toBeInTheDocument();
  });

  it('passes the typed goal through when provided', async () => {
    const user = userEvent.setup();
    vi.mocked(refineItineraryAI).mockResolvedValue({ activities: [], changes: [], reasoning: 'ok' });

    renderModal();
    await user.type(screen.getByLabelText(/What should I focus on/), 'more local food');
    await user.click(screen.getByRole('button', { name: /Refine my itinerary/i }));

    await waitFor(() => expect(refineItineraryAI).toHaveBeenCalled());
    expect(vi.mocked(refineItineraryAI).mock.calls[0][0].goal).toBe('more local food');
  });

  it('apply calls applyRefineSuggestions and completes', async () => {
    const user = userEvent.setup();
    const result = {
      activities: [{ title: 'Time Out Market', date: '2027-04-03', category: 'Food' }],
      changes: [],
      reasoning: 'why',
    };
    vi.mocked(refineItineraryAI).mockResolvedValue(result);
    vi.mocked(applyRefineSuggestions).mockResolvedValue([{ id: 'new-1' } as Activity]);
    const onComplete = vi.fn();
    const onClose = vi.fn();

    renderModal({ onComplete, onClose });
    await user.click(screen.getByRole('button', { name: /Refine my itinerary/i }));
    await waitFor(() => screen.getByText('Time Out Market'));
    await user.click(screen.getByRole('button', { name: /Add to Trip/i }));

    await waitFor(() => expect(applyRefineSuggestions).toHaveBeenCalled());
    const [tripId, res, fallback] = vi.mocked(applyRefineSuggestions).mock.calls[0];
    expect(tripId).toBe('trip-1');
    expect(res).toEqual(result);
    expect(fallback).toBe('2027-04-02');
    await waitFor(() => expect(onComplete).toHaveBeenCalled());
    expect(onClose).toHaveBeenCalled();
  });

  it('shows a friendly empty state and no Add button when nothing is suggested', async () => {
    const user = userEvent.setup();
    vi.mocked(refineItineraryAI).mockResolvedValue({ activities: [], changes: [], reasoning: 'solid' });

    renderModal();
    await user.click(screen.getByRole('button', { name: /Refine my itinerary/i }));

    await waitFor(() => expect(screen.getByText(/already looks solid/i)).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: /Add to Trip/i })).toBeNull();
  });

  it('surfaces a refine error and returns to the goal step', async () => {
    const user = userEvent.setup();
    vi.mocked(refineItineraryAI).mockRejectedValue(new Error('The AI service is busy right now.'));

    renderModal();
    await user.click(screen.getByRole('button', { name: /Refine my itinerary/i }));

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('The AI service is busy right now.')
    );
    // Back on the goal step, so the refine button is available again.
    expect(screen.getByRole('button', { name: /Refine my itinerary/i })).toBeInTheDocument();
  });
});

describe('a11y', () => {
  it('has no serious or critical axe violations', async () => {
    const { container } = renderModal();
    const results = await axe.run(container);
    const bad = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(bad.map((v) => v.id)).toEqual([]);
  });
});