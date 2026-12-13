/**
 * DayExecution tests (trip-execution T3): phase rendering, up-next badges,
 * progress, checklist check-off, quick-note dialog, viewer gating, axe.
 */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import DayExecution from '../components/DayExecution';
import { formatQuickNoteLine } from '../utils/tripExecution';
import { suggestDayOfAI } from '../utils/aiBridge';
import type { Activity, Trip } from '../db';

vi.mock('../utils/aiBridge', () => ({
  suggestDayOfAI: vi.fn(),
}));

const act = (over: Partial<Activity> & { id: string; date: string }): Activity => ({
  tripId: 'trip-1',
  title: 'x',
  status: 'confirmed',
  source: 'user',
  ...over,
});

const trip = { id: 'trip-1', userId: 'user-1', name: 'Lisbon', startDate: '2027-04-02', endDate: '2027-04-05' } as Trip;

const renderPanel = (props: Partial<React.ComponentProps<typeof DayExecution>> = {}) =>
  render(
    <DayExecution
      trip={trip}
      activities={[]}
      canEdit={true}
      onToggleComplete={vi.fn()}
      onSaveQuickNote={vi.fn()}
      {...props}
    />
  );

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const atApr3 = (h = 9, m = 0) => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2027, 3, 3, h, m, 0));
};

describe('formatQuickNoteLine', () => {
  it('stamps [HH:MM] with zero padding', () => {
    expect(formatQuickNoteLine('great view', new Date(2027, 3, 3, 9, 5))).toBe('[09:05] great view');
    expect(formatQuickNoteLine('x', new Date(2027, 3, 3, 23, 59))).toBe('[23:59] x');
  });
});

describe('phase rendering', () => {
  it('shows the day chip, date, and progress while active', () => {
    atApr3();
    renderPanel({
      activities: [
        act({ id: 'a', date: '2027-04-03', title: 'Museum', time: '10:30' }),
        act({ id: 'b', date: '2027-04-03', title: 'Lunch', time: '13:00', completedAt: 1 }),
      ],
    });
    expect(screen.getByTestId('execution-day-chip')).toHaveTextContent('Day 2 of 4');
    expect(screen.getByTestId('execution-progress')).toHaveTextContent('1 of 2 done');
    // Museum appears in the up-next card and the checklist; Lunch (done) only
    // in the checklist.
    expect(screen.getAllByText('Museum')).toHaveLength(2);
    expect(screen.getAllByText('Lunch')).toHaveLength(1);
  });

  it('shows a friendly message before the trip', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2027, 3, 1, 12, 0));
    renderPanel();
    expect(screen.getByRole('status')).toHaveTextContent(/starts in 1 day/);
  });

  it('shows a friendly message after the trip', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2027, 3, 8, 12, 0));
    renderPanel();
    expect(screen.getByRole('status')).toHaveTextContent(/ended 3 days ago/);
  });

  it('asks for dates when the trip is undated', () => {
    atApr3();
    renderPanel({ trip: { ...trip, startDate: '', endDate: '' } });
    expect(screen.getByRole('status')).toHaveTextContent(/Add start and end dates/);
  });

  it('says so when today has no activities', () => {
    atApr3();
    renderPanel({ activities: [act({ id: 'a', date: '2027-04-02', title: 'Other day' })] });
    expect(screen.getByText('No activities planned for today.')).toBeTruthy();
  });

  it('celebrates when everything today is done', () => {
    atApr3();
    renderPanel({
      activities: [act({ id: 'a', date: '2027-04-03', title: 'Done thing', time: '08:00', completedAt: 1 })],
    });
    expect(screen.getByText('All done for today.')).toBeTruthy();
  });
});

describe('up-next card', () => {
  it('shows the next timed activity with an "in N min" badge', () => {
    atApr3(9, 0);
    renderPanel({
      activities: [
        act({ id: 'past', date: '2027-04-03', title: 'Past', time: '08:00' }),
        act({ id: 'next', date: '2027-04-03', title: 'Next up', time: '10:30', location: 'Alfama' }),
      ],
    });
    const card = screen.getByTestId('up-next-card');
    expect(card).toHaveTextContent('Next up');
    expect(card).toHaveTextContent('in 1 h 30 min');
    expect(card).toHaveTextContent('Alfama');
  });

  it('badges a start inside the window as happening now', () => {
    atApr3(9, 0);
    renderPanel({ activities: [act({ id: 'a', date: '2027-04-03', title: 'Now thing', time: '09:10' })] });
    expect(screen.getByTestId('up-next-card')).toHaveTextContent('Happening now');
  });

  it('badges an all-past day as overdue', () => {
    atApr3(20, 0);
    renderPanel({ activities: [act({ id: 'a', date: '2027-04-03', title: 'Missed', time: '09:00' })] });
    expect(screen.getByTestId('up-next-card')).toHaveTextContent('Overdue');
  });

  it('badges an untimed fallback', () => {
    atApr3(20, 0);
    renderPanel({ activities: [act({ id: 'a', date: '2027-04-03', title: 'No time' })] });
    expect(screen.getByTestId('up-next-card')).toHaveTextContent('No time set');
  });
});

describe('interactions', () => {
  // Real-clock fixtures: a trip spanning today and an untimed activity, so
  // the up-next card is guaranteed whatever time the suite runs (untimed is
  // the final up-next fallback). No fake timers here - userEvent and fake
  // timers do not mix in this setup; the clock-dependent badge logic is
  // covered by the render-only fake-timer tests above.
  const now = new Date();
  const iso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const todayTrip = { ...trip, startDate: iso(now), endDate: iso(new Date(now.getTime() + 2 * 86400000)) };
  const todayAct = (over: Partial<Activity> & { id: string; title: string }): Activity =>
    act({ ...over, date: iso(now) });

  it('checklist checkbox reports the activity', async () => {
    const user = userEvent.setup();
    const onToggleComplete = vi.fn();
    renderPanel({
      trip: todayTrip,
      activities: [todayAct({ id: 'a', title: 'Museum' })],
      onToggleComplete,
    });
    await user.click(screen.getByRole('button', { name: 'Mark "Museum" done' }));
    expect(onToggleComplete.mock.calls[0][0].id).toBe('a');
  });

  it('up-next Check off button reports the activity', async () => {
    const user = userEvent.setup();
    const onToggleComplete = vi.fn();
    renderPanel({
      trip: todayTrip,
      activities: [todayAct({ id: 'a', title: 'Next up' })],
      onToggleComplete,
    });
    await user.click(screen.getByRole('button', { name: 'Check off' }));
    expect(onToggleComplete.mock.calls[0][0].id).toBe('a');
  });

  it('quick note saves a timestamped line', async () => {
    const user = userEvent.setup();
    const onSaveQuickNote = vi.fn();
    renderPanel({
      trip: todayTrip,
      activities: [todayAct({ id: 'a', title: 'Next up' })],
      onSaveQuickNote,
    });
    await user.click(screen.getByRole('button', { name: 'Quick note' }));
    await user.type(screen.getByLabelText('Note text'), 'great view');
    await user.click(screen.getByRole('button', { name: 'Save note' }));
    expect(onSaveQuickNote).toHaveBeenCalledTimes(1);
    const [activity, line] = onSaveQuickNote.mock.calls[0];
    expect(activity.id).toBe('a');
    expect(line).toMatch(/^\[\d{2}:\d{2}\] great view$/);
  });

  it('quick note cancel does not save', async () => {
    const user = userEvent.setup();
    const onSaveQuickNote = vi.fn();
    renderPanel({
      trip: todayTrip,
      activities: [todayAct({ id: 'a', title: 'Next up' })],
      onSaveQuickNote,
    });
    await user.click(screen.getByRole('button', { name: 'Quick note' }));
    await user.type(screen.getByLabelText('Note text'), 'discard me');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onSaveQuickNote).not.toHaveBeenCalled();
  });

  it('viewers get disabled checkboxes and no action buttons', () => {
    atApr3();
    renderPanel({
      canEdit: false,
      activities: [act({ id: 'a', date: '2027-04-03', title: 'Museum', time: '10:00' })],
    });
    expect(screen.getByRole('button', { name: 'Mark "Museum" done' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Check off' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Quick note' })).toBeNull();
  });
});

describe('day-of suggestions (T6)', () => {
  const now = new Date();
  const iso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const todayTrip = { ...trip, startDate: iso(now), endDate: iso(new Date(now.getTime() + 2 * 86400000)) };
  const todayAct = (over: Partial<Activity> & { id: string; title: string }): Activity =>
    act({ ...over, date: iso(now) });

  beforeEach(() => {
    vi.mocked(suggestDayOfAI).mockReset();
  });

  it('suggests day-of activities and renders them without writing to the itinerary', async () => {
    const user = userEvent.setup();
    const onToggleComplete = vi.fn();
    const onSaveQuickNote = vi.fn();
    vi.mocked(suggestDayOfAI).mockResolvedValue({
      nextUp: 'Head to the museum now',
      suggestions: [
        { title: 'Time Out Market', time: '13:00', location: 'Cais do Sodré', reason: 'Lunch nearby' },
        { title: 'Miradouro', reason: 'Sunset view' },
      ],
    });
    renderPanel({
      trip: todayTrip,
      activities: [todayAct({ id: 'a', title: 'Next up' })],
      onToggleComplete,
      onSaveQuickNote,
    });

    await user.click(screen.getByRole('button', { name: 'Suggest' }));
    await waitFor(() => expect(suggestDayOfAI).toHaveBeenCalled());
    const arg = vi.mocked(suggestDayOfAI).mock.calls[0][0];
    expect(arg.trip.id).toBe('trip-1');
    expect(arg.dayContext).toMatch(/Day \d+ of \d+/);

    expect(await screen.findByText('Head to the museum now')).toBeInTheDocument();
    expect(screen.getByText('Time Out Market')).toBeInTheDocument();
    expect(screen.getByText('Miradouro')).toBeInTheDocument();
    // Informational only: nothing written to the itinerary.
    expect(onToggleComplete).not.toHaveBeenCalled();
    expect(onSaveQuickNote).not.toHaveBeenCalled();
  });

  it('surfaces a suggestion error', async () => {
    const user = userEvent.setup();
    vi.mocked(suggestDayOfAI).mockRejectedValue(new Error('The AI service is busy right now.'));
    renderPanel({ trip: todayTrip, activities: [todayAct({ id: 'a', title: 'Next up' })] });
    await user.click(screen.getByRole('button', { name: 'Suggest' }));
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('The AI service is busy right now.')
    );
  });
});

describe('a11y', () => {
  it('has no serious or critical axe violations', async () => {
    // Real timers (axe.run uses timers internally); trip spans the real today.
    const now = new Date();
    const iso = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const end = new Date(now.getTime() + 2 * 86400000);
    const { container } = renderPanel({
      trip: { ...trip, startDate: iso(now), endDate: iso(end) },
      activities: [
        act({ id: 'a', date: iso(now), title: 'Museum', time: '23:30', location: 'Alfama' }),
        act({ id: 'b', date: iso(now), title: 'Lunch', time: '23:45', completedAt: 1 }),
      ],
    });
    const results = await axe.run(container);
    const bad = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(bad.map((v) => v.id)).toEqual([]);
  });
});