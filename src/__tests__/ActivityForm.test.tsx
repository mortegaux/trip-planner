import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ActivityForm from '../components/ActivityForm';

describe('ActivityForm', () => {
  const defaultProps = {
    tripStartDate: '2026-03-01',
    tripEndDate: '2026-03-10',
    selectedLocation: undefined as { lat: number; lng: number } | undefined,
    onSubmit: vi.fn(),
  };

  it('starts collapsed with Add Activity button', () => {
    render(<ActivityForm {...defaultProps} />);
    expect(screen.getByRole('button', { name: /add activity/i })).toBeInTheDocument();
    expect(screen.queryByLabelText('Title')).not.toBeInTheDocument();
  });

  it('renders all form fields', async () => {
    const user = userEvent.setup();
    render(<ActivityForm {...defaultProps} />);
    await user.click(screen.getByRole('button', { name: /add activity/i }));
    expect(screen.getByLabelText('Title')).toBeInTheDocument();
    expect(screen.getByLabelText('Date')).toBeInTheDocument();
    expect(screen.getByLabelText('Time')).toBeInTheDocument();
    expect(screen.getByLabelText('Cost ($)')).toBeInTheDocument();
    expect(screen.getByLabelText('Location')).toBeInTheDocument();
    expect(screen.getByLabelText('Duration (min)')).toBeInTheDocument();
    expect(screen.getByLabelText('Category')).toBeInTheDocument();
    expect(screen.getByLabelText('Notes')).toBeInTheDocument();
  });

  it('submits activity data', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<ActivityForm {...defaultProps} onSubmit={onSubmit} />);

    await user.click(screen.getByRole('button', { name: /add activity/i }));
    await user.type(screen.getByLabelText('Title'), 'Visit Temple');
    await user.type(screen.getByLabelText('Date'), '2026-03-05');
    await user.type(screen.getByLabelText('Time'), '09:00');
    await user.type(screen.getByLabelText('Cost ($)'), '25');
    await user.click(screen.getByRole('button', { name: /add to itinerary/i }));

    expect(onSubmit).toHaveBeenCalledWith({
      title: 'Visit Temple',
      date: '2026-03-05',
      time: '09:00',
      cost: 25,
      lat: undefined,
      lng: undefined,
      location: '',
      notes: '',
      duration: 60,
      category: 'Other',
    });
  });

  it('clears form after submission', async () => {
    const user = userEvent.setup();
    render(<ActivityForm {...defaultProps} onSubmit={vi.fn()} />);

    await user.click(screen.getByRole('button', { name: /add activity/i }));
    await user.type(screen.getByLabelText('Title'), 'Visit Temple');
    await user.type(screen.getByLabelText('Date'), '2026-03-05');
    await user.click(screen.getByRole('button', { name: /add to itinerary/i }));

    // After submission, form collapses back to the toggle button
    expect(screen.getByRole('button', { name: /add activity/i })).toBeInTheDocument();
  });

  it('displays selected location when provided', async () => {
    const user = userEvent.setup();
    render(<ActivityForm {...defaultProps} selectedLocation={{ lat: 35.6762, lng: 139.6503 }} />);
    await user.click(screen.getByRole('button', { name: /add activity/i }));
    expect(screen.getByText(/35\.6762/)).toBeInTheDocument();
  });

  it('enforces date range with min/max', async () => {
    const user = userEvent.setup();
    render(<ActivityForm {...defaultProps} />);
    await user.click(screen.getByRole('button', { name: /add activity/i }));
    const dateInput = screen.getByLabelText('Date');
    expect(dateInput).toHaveAttribute('min', '2026-03-01');
    expect(dateInput).toHaveAttribute('max', '2026-03-10');
  });

  // WCAG 2.4.3 Focus Order regression (T4, measured 2026-12-13): expanding
  // unmounted the focused toggle and dropped focus to <body>.
  it('moves focus to the Title field when the form expands', async () => {
    const user = userEvent.setup();
    render(<ActivityForm {...defaultProps} />);
    await user.click(screen.getByRole('button', { name: /add activity/i }));
    expect(screen.getByLabelText('Title')).toHaveFocus();
  });

  it('returns focus to the toggle when the form is cancelled', async () => {
    const user = userEvent.setup();
    render(<ActivityForm {...defaultProps} />);
    const toggle = screen.getByRole('button', { name: /add activity/i });
    await user.click(toggle);
    await user.click(screen.getByRole('button', { name: /cancel/i }));
    expect(screen.getByRole('button', { name: /add activity/i })).toHaveFocus();
  });

  it('returns focus to the toggle after a successful submit', async () => {
    const user = userEvent.setup();
    render(<ActivityForm {...defaultProps} onSubmit={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: /add activity/i }));
    await user.type(screen.getByLabelText('Title'), 'Visit Temple');
    await user.type(screen.getByLabelText('Date'), '2026-03-05');
    await user.click(screen.getByRole('button', { name: /add to itinerary/i }));
    expect(screen.getByRole('button', { name: /add activity/i })).toHaveFocus();
  });

  it('does not steal focus on quick-add mount (initialDate)', () => {
    render(<ActivityForm {...defaultProps} initialDate="2026-03-05" />);
    // Form is open from mount; focus must stay where the user left it.
    expect(screen.getByLabelText('Title')).not.toHaveFocus();
  });
});
