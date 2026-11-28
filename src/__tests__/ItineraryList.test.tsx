import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ItineraryList from '../components/ItineraryList';
import type { Activity } from '../db';

const mockActivities: Activity[] = [
  { id: 'act-1', tripId: 'trip-1', title: 'Visit Temple', date: '2026-03-01', time: '09:00', cost: 25, lat: 35.67, lng: 139.65, location: 'Senso-ji Temple', status: 'confirmed', source: 'user' },
  { id: 'act-2', tripId: 'trip-1', title: 'Lunch at Sushi Bar', date: '2026-03-01', time: '12:00', cost: 40, status: 'confirmed', source: 'user' },
  { id: 'act-3', tripId: 'trip-1', title: 'Mount Fuji Hike', date: '2026-03-02', time: '07:00', cost: 0, status: 'confirmed', source: 'user' },
];

describe('ItineraryList', () => {
  it('groups activities by date', () => {
    render(<ItineraryList activities={mockActivities} onDelete={vi.fn()} onEdit={vi.fn()} onReorder={vi.fn()} />);
    expect(screen.getByText('Visit Temple')).toBeInTheDocument();
    expect(screen.getByText('Mount Fuji Hike')).toBeInTheDocument();
  });

  it('sorts activities by time within a day', () => {
    render(<ItineraryList activities={mockActivities} onDelete={vi.fn()} onEdit={vi.fn()} onReorder={vi.fn()} />);
    const items = screen.getAllByTestId('activity-item');
    expect(items[0]).toHaveTextContent('Visit Temple');
    expect(items[1]).toHaveTextContent('Lunch at Sushi Bar');
  });

  it('shows empty state when no activities', () => {
    render(<ItineraryList activities={[]} onDelete={vi.fn()} onEdit={vi.fn()} onReorder={vi.fn()} />);
    expect(screen.getByText(/your itinerary is empty/i)).toBeInTheDocument();
  });

  it('calls onDelete with activity id when delete is confirmed', async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    render(<ItineraryList activities={mockActivities} onDelete={onDelete} onEdit={vi.fn()} onReorder={vi.fn()} />);

    const deleteButtons = screen.getAllByRole('button', { name: /delete/i });
    await user.click(deleteButtons[0]);
    // Confirm in the dialog
    await user.click(screen.getByRole('button', { name: /confirm/i }));

    expect(onDelete).toHaveBeenCalledWith('act-1');
  });

  it('shows location name for activities with location', () => {
    render(<ItineraryList activities={mockActivities} onDelete={vi.fn()} onEdit={vi.fn()} onReorder={vi.fn()} />);
    expect(screen.getByText('Senso-ji Temple')).toBeInTheDocument();
  });
});
