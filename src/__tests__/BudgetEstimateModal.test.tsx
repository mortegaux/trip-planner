/**
 * BudgetEstimateModal tests (ai-intelligence T4): auto-run on open, review
 * display (budget read + per-activity estimates + total), apply wiring, empty
 * + error states, axe. The AI bridge is mocked; applyBudgetEstimates' matching
 * logic is covered by budgetApply.test.ts.
 */
import { describe, it, expect, afterEach, vi, beforeEach } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { BudgetEstimateModal } from '../components/BudgetEstimateModal';
import { estimateBudgetAI, applyBudgetEstimates } from '../utils/aiBridge';
import type { Trip, Activity } from '../db';

vi.mock('../utils/aiBridge', () => ({
  estimateBudgetAI: vi.fn(),
  applyBudgetEstimates: vi.fn(),
}));

const trip = {
  id: 'trip-1',
  userId: 'user-1',
  name: 'Lisbon',
  startDate: '2027-04-02',
  endDate: '2027-04-05',
  budget: 1500,
  currency: 'USD',
} as Trip;
const activities = [
  { id: 'a1', tripId: 'trip-1', title: 'Tram 28 ride', date: '2027-04-03', status: 'confirmed', source: 'user' },
] as Activity[];

const renderModal = (props: Partial<React.ComponentProps<typeof BudgetEstimateModal>> = {}) =>
  render(
    <BudgetEstimateModal
      trip={trip}
      activities={activities}
      onClose={vi.fn()}
      onComplete={vi.fn()}
      {...props}
    />
  );

beforeEach(() => {
  vi.mocked(estimateBudgetAI).mockReset();
  vi.mocked(applyBudgetEstimates).mockReset();
});

afterEach(() => {
  cleanup();
});

describe('auto-run', () => {
  it('estimates on open and shows the review', async () => {
    const result = {
      estimates: [{ activityId: 'a1', title: 'Tram 28 ride', estimatedCost: 5, currency: 'USD' }],
      totalEstimate: 5,
      budgetRead: { budget: 1500, projected: 1505, delta: -5, guidance: 'Comfortably within budget.' },
    };
    vi.mocked(estimateBudgetAI).mockResolvedValue(result);

    renderModal();
    await waitFor(() => expect(screen.getByText('Tram 28 ride')).toBeInTheDocument());
    expect(estimateBudgetAI).toHaveBeenCalledTimes(1);
    const arg = vi.mocked(estimateBudgetAI).mock.calls[0][0];
    expect(arg.trip.id).toBe('trip-1');
    expect(screen.getByText('Comfortably within budget.')).toBeInTheDocument();
  });
});

describe('apply', () => {
  it('calls applyBudgetEstimates and completes', async () => {
    const user = userEvent.setup();
    const result = {
      estimates: [{ activityId: 'a1', title: 'Tram 28 ride', estimatedCost: 5, currency: 'USD' }],
      totalEstimate: 5,
      budgetRead: null,
    };
    vi.mocked(estimateBudgetAI).mockResolvedValue(result);
    vi.mocked(applyBudgetEstimates).mockResolvedValue(1);
    const onComplete = vi.fn();
    const onClose = vi.fn();

    renderModal({ onComplete, onClose });
    await waitFor(() => screen.getByText('Tram 28 ride'));
    await user.click(screen.getByRole('button', { name: /Apply costs/i }));

    await waitFor(() => expect(applyBudgetEstimates).toHaveBeenCalled());
    const [res, acts] = vi.mocked(applyBudgetEstimates).mock.calls[0];
    expect(res).toEqual(result);
    expect(acts).toBe(activities);
    await waitFor(() => expect(onComplete).toHaveBeenCalled());
    expect(onClose).toHaveBeenCalled();
  });
});

describe('empty + error', () => {
  it('shows an empty state and no Apply button when nothing is estimated', async () => {
    vi.mocked(estimateBudgetAI).mockResolvedValue({ estimates: [], totalEstimate: 0, budgetRead: null });

    renderModal();
    await waitFor(() => expect(screen.getByText(/No un-costed activities/i)).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: /Apply costs/i })).toBeNull();
  });

  it('surfaces an estimate error', async () => {
    vi.mocked(estimateBudgetAI).mockRejectedValue(new Error('The AI service is busy right now.'));

    renderModal();
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('The AI service is busy right now.')
    );
  });
});

describe('a11y', () => {
  it('has no serious or critical axe violations', async () => {
    vi.mocked(estimateBudgetAI).mockResolvedValue({
      estimates: [{ activityId: 'a1', title: 'Tram 28 ride', estimatedCost: 5, currency: 'USD' }],
      totalEstimate: 5,
      budgetRead: { budget: 1500, projected: 1505, delta: -5, guidance: 'Within budget.' },
    });
    const { container } = renderModal();
    await waitFor(() => screen.getByText('Tram 28 ride'));
    const results = await axe.run(container);
    const bad = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(bad.map((v) => v.id)).toEqual([]);
  });
});