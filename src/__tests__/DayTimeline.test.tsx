/**
 * DayTimeline tests (itinerary-planning T2): day scaffolding, cost totals,
 * Today marker, quick-add, out-of-range flagging, readOnly gating, delete
 * confirmation, and an axe scan.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import DayTimeline from '../components/DayTimeline';
import type { Activity } from '../db';

const act = (over: Partial<Activity> & { id: string; date: string }): Activity => ({
  tripId: 'trip-1',
  title: 'x',
  status: 'confirmed',
  source: 'user',
  ...over,
});

const trip = { startDate: '2027-04-02', endDate: '2027-04-04' };

const renderTimeline = (props: Partial<React.ComponentProps<typeof DayTimeline>> = {}) =>
  render(
    <DayTimeline
      trip={trip}
      activities={[]}
      onDelete={vi.fn()}
      onEdit={vi.fn()}
      onReorder={vi.fn()}
      onQuickAdd={vi.fn()}
      {...props}
    />
  );

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('DayTimeline', () => {
  it('scaffolds every trip day, including empty ones', () => {
    renderTimeline();
    const sections = screen.getAllByTestId('day-section');
    expect(sections).toHaveLength(3);
    expect(screen.getAllByTestId('day-empty')).toHaveLength(3);
    expect(screen.getAllByText('Nothing planned')).toHaveLength(3);
  });

  it('shows the classic empty state only without a usable range', () => {
    renderTimeline({ trip: { startDate: '', endDate: '' } });
    expect(screen.getByText(/your itinerary is empty/i)).toBeInTheDocument();
    expect(screen.queryAllByTestId('day-section')).toHaveLength(0);
  });

  it('sorts activities within a day and shows them on their day', () => {
    renderTimeline({
      activities: [
        act({ id: 'b', date: '2027-04-03', title: 'Lunch', time: '13:00', sortOrder: 1 }),
        act({ id: 'a', date: '2027-04-03', title: 'Museum', time: '09:00', sortOrder: 0 }),
        act({ id: 'c', date: '2027-04-02', title: 'Arrival', time: '10:00' }),
      ],
    });
    const day2 = screen.getAllByTestId('day-section')[0];
    const day3 = screen.getAllByTestId('day-section')[1];
    expect(day2.textContent).toContain('Arrival');
    expect(day3.textContent).not.toContain('Arrival');
    const day3Items = day3.querySelectorAll('[data-testid="activity-item"]');
    expect(day3Items[0]).toHaveTextContent('Museum');
    expect(day3Items[1]).toHaveTextContent('Lunch');
  });

  it('shows the per-day cost total', () => {
    renderTimeline({
      activities: [
        act({ id: 'a', date: '2027-04-02', title: 'Museum', cost: 25 }),
        act({ id: 'b', date: '2027-04-02', title: 'Lunch', cost: 40 }),
        act({ id: 'c', date: '2027-04-03', title: 'Free day' }),
      ],
    });
    const costs = screen.getAllByTestId('day-cost');
    expect(costs).toHaveLength(1);
    expect(costs[0]).toHaveTextContent('$65');
  });

  it('marks the current day with a Today chip', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2027, 3, 3, 12, 0, 0)); // Apr 3 2027 local
    renderTimeline();
    const todayChips = screen.getAllByText('Today');
    expect(todayChips).toHaveLength(1);
    const sections = screen.getAllByTestId('day-section');
    expect(sections[1]).toHaveTextContent('Today');
    expect(sections[0]).not.toHaveTextContent('Today');
  });

  it('quick-add on an empty day hands the date back', async () => {
    const user = userEvent.setup();
    const onQuickAdd = vi.fn();
    renderTimeline({ onQuickAdd });
    const buttons = screen.getAllByRole('button', { name: /add activity on/i });
    expect(buttons).toHaveLength(3);
    await user.click(buttons[1]);
    expect(onQuickAdd).toHaveBeenCalledWith('2027-04-03');
  });

  it('readOnly hides quick-add but keeps the empty-day text', () => {
    renderTimeline({ readOnly: true });
    expect(screen.getAllByText('Nothing planned')).toHaveLength(3);
    expect(screen.queryByRole('button', { name: /add activity on/i })).not.toBeInTheDocument();
  });

  it('shows a map-focus button only on cards with coordinates', async () => {
    const user = userEvent.setup();
    const onFocusActivity = vi.fn();
    renderTimeline({
      activities: [
        act({ id: 'geo', date: '2027-04-02', title: 'Tram 28', lat: 38.71, lng: -9.13 }),
        act({ id: 'nogeoa', date: '2027-04-02', title: 'No coords here' }),
      ],
      onFocusActivity,
    });
    const buttons = screen.getAllByRole('button', { name: /show .* on map/i });
    expect(buttons).toHaveLength(1);
    expect(buttons[0]).toHaveAttribute('aria-label', 'Show Tram 28 on map');
    await user.click(buttons[0]);
    expect(onFocusActivity).toHaveBeenCalledTimes(1);
    const calledWith = onFocusActivity.mock.calls[0][0];
    expect(calledWith.id).toBe('geo');
    expect(calledWith.lat).toBe(38.71);
  });

  it('viewers keep the map-focus button (read-only action)', () => {
    renderTimeline({
      activities: [act({ id: 'geo', date: '2027-04-02', title: 'Tram 28', lat: 38.71, lng: -9.13 })],
      onFocusActivity: vi.fn(),
      readOnly: true,
    });
    expect(screen.getByRole('button', { name: 'Show Tram 28 on map' })).toBeInTheDocument();
  });

  it('out-of-range cards with coordinates also get the map button', () => {
    renderTimeline({
      activities: [act({ id: 'stray', date: '2027-04-09', title: 'Stray spot', lat: 1, lng: 2 })],
      onFocusActivity: vi.fn(),
    });
    const section = screen.getByTestId('out-of-range-section');
    expect(section.querySelector('.map-focus-btn')).not.toBeNull();
  });

  it('renders a check-off toggle and reports the activity on click', async () => {
    const user = userEvent.setup();
    const onToggleComplete = vi.fn();
    renderTimeline({
      activities: [act({ id: 'a', date: '2027-04-02', title: 'Museum' })],
      onToggleComplete,
    });
    const checkbox = screen.getByRole('button', { name: 'Mark "Museum" done' });
    expect(checkbox).toHaveAttribute('aria-pressed', 'false');
    await user.click(checkbox);
    expect(onToggleComplete).toHaveBeenCalledTimes(1);
    expect(onToggleComplete.mock.calls[0][0].id).toBe('a');
  });

  it('shows completed state: pressed, checked icon class, done card class', () => {
    renderTimeline({
      activities: [act({ id: 'a', date: '2027-04-02', title: 'Museum', completedAt: 1700000000000 })],
      onToggleComplete: vi.fn(),
    });
    const checkbox = screen.getByRole('button', { name: 'Mark "Museum" not done' });
    expect(checkbox).toHaveAttribute('aria-pressed', 'true');
    expect(checkbox.className).toContain('activity-check--done');
    expect(screen.getByTestId('activity-item').className).toContain('activity-item--done');
  });

  it('viewers get a disabled, visible checkbox (read-only look)', () => {
    renderTimeline({
      activities: [act({ id: 'a', date: '2027-04-02', title: 'Museum', completedAt: 5 })],
      // No onToggleComplete: viewer mode.
    });
    const checkbox = screen.getByRole('button', { name: 'Mark "Museum" not done' });
    expect(checkbox).toBeDisabled();
  });

  it('out-of-range cards get the check-off toggle too', () => {
    renderTimeline({
      activities: [act({ id: 'stray', date: '2027-04-09', title: 'Stray' })],
      onToggleComplete: vi.fn(),
    });
    const section = screen.getByTestId('out-of-range-section');
    expect(section.querySelector('.activity-check')).not.toBeNull();
  });

  it('flags out-of-range activities instead of hiding them', () => {
    renderTimeline({
      activities: [
        act({ id: 'in', date: '2027-04-03', title: 'Inside' }),
        act({ id: 'before', date: '2027-04-01', title: 'Too early' }),
        act({ id: 'after', date: '2027-04-09', title: 'Too late' }),
      ],
    });
    const section = screen.getByTestId('out-of-range-section');
    expect(section).toHaveTextContent('Outside trip dates');
    expect(section).toHaveTextContent('Too early');
    expect(section).toHaveTextContent('Too late');
    expect(section).not.toHaveTextContent('Inside');
    // In-range activity still rendered in its day section.
    expect(screen.getAllByTestId('activity-item')).toHaveLength(3);
  });

  it('calls onDelete after the confirm dialog', async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    renderTimeline({
      activities: [act({ id: 'act-1', date: '2027-04-02', title: 'Museum' })],
      onDelete,
    });
    await user.click(screen.getByRole('button', { name: /delete/i }));
    await user.click(screen.getByRole('button', { name: 'Delete activity' }));
    expect(onDelete).toHaveBeenCalledWith('act-1');
  });

  it('has no serious or critical axe violations', async () => {
    const { container } = renderTimeline({
      activities: [
        act({ id: 'a', date: '2027-04-02', title: 'Museum', category: 'Sightseeing', cost: 10 }),
        act({ id: 'b', date: '2027-04-09', title: 'Stray' }),
      ],
    });
    const results = await axe.run(container);
    const bad = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(bad.map((v) => v.id)).toEqual([]);
  });
});