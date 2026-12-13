/**
 * Read-only gating for shared-trip viewers: edit/delete/reorder/upload
 * affordances disappear from ItineraryList, DocumentPanel, and BudgetCard.
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import DayTimeline from '../components/DayTimeline';
import DocumentPanel from '../components/DocumentPanel';
import BudgetCard from '../components/BudgetCard';
import type { Activity, Document } from '../db';

const mockActivities: Activity[] = [
  { id: 'act-1', tripId: 'trip-1', title: 'Visit Temple', date: '2026-03-01', time: '09:00', cost: 25, location: 'Senso-ji Temple', status: 'confirmed', source: 'user' },
];

const mockTrip = { startDate: '2026-03-01', endDate: '2026-03-02' };

const mockDocuments: Document[] = [
  { id: 'doc-1', tripId: 'trip-1', name: 'boarding-pass.pdf', type: 'application/pdf', data: new Blob(), category: 'Flight' },
];

describe('read-only gating (viewers)', () => {
  it('DayTimeline hides edit/delete and drag handles in readOnly mode', () => {
    render(
      <DayTimeline trip={mockTrip} activities={mockActivities} onDelete={vi.fn()} onEdit={vi.fn()} onReorder={vi.fn()} onQuickAdd={vi.fn()} readOnly />
    );
    expect(screen.getByText('Visit Temple')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /edit/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /delete/i })).not.toBeInTheDocument();
    expect(document.querySelector('.drag-handle')).toBeNull();
    expect(screen.queryByRole('button', { name: /optimize route/i })).not.toBeInTheDocument();
    // Empty day (2026-03-02) shows no quick-add for viewers.
    expect(screen.queryByRole('button', { name: /add activity on/i })).not.toBeInTheDocument();
  });

  it('DayTimeline keeps edit/delete in editable mode', () => {
    render(
      <DayTimeline trip={mockTrip} activities={mockActivities} onDelete={vi.fn()} onEdit={vi.fn()} onReorder={vi.fn()} onQuickAdd={vi.fn()} />
    );
    expect(screen.getByRole('button', { name: /edit/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /delete/i })).toBeInTheDocument();
    expect(document.querySelector('.drag-handle')).not.toBeNull();
  });

  it('DocumentPanel hides upload form and delete in readOnly mode', () => {
    render(
      <DocumentPanel documents={mockDocuments} onUpload={vi.fn()} onDownload={vi.fn()} onDelete={vi.fn()} readOnly />
    );
    expect(screen.getByText('boarding-pass.pdf')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /view/i })).toBeInTheDocument();
    expect(screen.queryByLabelText(/upload file/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /upload/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /delete/i })).not.toBeInTheDocument();
  });

  it('BudgetCard hides the edit control in readOnly mode', async () => {
    const user = userEvent.setup();
    const onBudgetUpdate = vi.fn();
    render(
      <BudgetCard budget={500} totalSpent={100} onBudgetUpdate={onBudgetUpdate} readOnly />
    );
    expect(screen.queryByLabelText(/edit budget/i)).not.toBeInTheDocument();
    // Clicking the displayed amount must not open the editor.
    await user.click(screen.getByText('$500'));
    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument();
  });

  it('BudgetCard keeps the edit control in editable mode', async () => {
    const user = userEvent.setup();
    render(<BudgetCard budget={500} totalSpent={100} onBudgetUpdate={vi.fn()} />);
    await user.click(screen.getByLabelText(/edit budget/i));
    expect(screen.getByRole('spinbutton')).toBeInTheDocument();
  });
});