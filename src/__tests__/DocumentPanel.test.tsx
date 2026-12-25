import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import DocumentPanel from '../components/DocumentPanel';
import type { Document } from '../db';

const mockDocuments: Document[] = [
  { id: 'doc-1', tripId: 'trip-1', name: 'boarding-pass.pdf', type: 'application/pdf', data: new Blob(), category: 'Flight' },
  { id: 'doc-2', tripId: 'trip-1', name: 'hotel-booking.pdf', type: 'application/pdf', data: new Blob(), category: 'Hotel' },
];

describe('DocumentPanel', () => {
  it('renders document list with categories', () => {
    const { container } = render(<DocumentPanel documents={mockDocuments} onUpload={vi.fn()} onDownload={vi.fn()} onDelete={vi.fn()} />);
    expect(screen.getByText('boarding-pass.pdf')).toBeInTheDocument();
    expect(screen.getByText('hotel-booking.pdf')).toBeInTheDocument();
    // Category labels appear both in the select dropdown and as document category spans;
    // verify the document-category spans are rendered
    const categorySpans = container.querySelectorAll('.document-category');
    expect(categorySpans).toHaveLength(2);
    expect(categorySpans[0].textContent).toBe('Flight');
    expect(categorySpans[1].textContent).toBe('Hotel');
  });

  it('shows empty state when no documents', () => {
    render(<DocumentPanel documents={[]} onUpload={vi.fn()} onDownload={vi.fn()} onDelete={vi.fn()} />);
    expect(screen.getByText(/no documents yet/i)).toBeInTheDocument();
  });

  it('calls onDownload when view button is clicked', async () => {
    const user = userEvent.setup();
    const onDownload = vi.fn();
    render(<DocumentPanel documents={mockDocuments} onUpload={vi.fn()} onDownload={onDownload} onDelete={vi.fn()} />);

    const viewButtons = screen.getAllByRole('button', { name: /view/i });
    await user.click(viewButtons[0]);
    expect(onDownload).toHaveBeenCalledWith(mockDocuments[0]);
  });

  it('calls onDelete with doc id after confirmation', async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    render(<DocumentPanel documents={mockDocuments} onUpload={vi.fn()} onDownload={vi.fn()} onDelete={onDelete} />);

    const deleteButtons = screen.getAllByRole('button', { name: /delete/i });
    await user.click(deleteButtons[0]);
    await user.click(screen.getByRole('button', { name: 'Remove document' }));
    expect(onDelete).toHaveBeenCalledWith('doc-1');
  });

  it('renders upload form with category select', () => {
    render(<DocumentPanel documents={[]} onUpload={vi.fn()} onDownload={vi.fn()} onDelete={vi.fn()} />);
    expect(screen.getByLabelText(/upload file/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/category/i)).toBeInTheDocument();
  });
});
