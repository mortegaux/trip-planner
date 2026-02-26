import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import BudgetCard from '../components/BudgetCard';

describe('BudgetCard', () => {
  it('displays budget, spent, and remaining', () => {
    render(<BudgetCard budget={1000} totalSpent={350} onBudgetUpdate={vi.fn()} />);
    expect(screen.getByText('$1000')).toBeInTheDocument();
    expect(screen.getByText('$350')).toBeInTheDocument();
    expect(screen.getByText('$650')).toBeInTheDocument();
  });

  it('shows negative remaining in red', () => {
    render(<BudgetCard budget={100} totalSpent={200} onBudgetUpdate={vi.fn()} />);
    const remaining = screen.getByText('$-100');
    expect(remaining).toBeInTheDocument();
  });

  it('enters edit mode and saves budget', async () => {
    const user = userEvent.setup();
    const onBudgetUpdate = vi.fn();
    render(<BudgetCard budget={500} totalSpent={100} onBudgetUpdate={onBudgetUpdate} />);

    await user.click(screen.getByRole('button', { name: /edit/i }));
    const input = screen.getByPlaceholderText('Set budget');
    await user.clear(input);
    await user.type(input, '2000');
    await user.click(screen.getByRole('button', { name: /save/i }));

    expect(onBudgetUpdate).toHaveBeenCalledWith(2000);
  });

  it('cancels editing without saving', async () => {
    const user = userEvent.setup();
    const onBudgetUpdate = vi.fn();
    render(<BudgetCard budget={500} totalSpent={100} onBudgetUpdate={onBudgetUpdate} />);

    await user.click(screen.getByRole('button', { name: /edit/i }));
    await user.click(screen.getByRole('button', { name: /cancel/i }));

    expect(onBudgetUpdate).not.toHaveBeenCalled();
    expect(screen.getByText('$500')).toBeInTheDocument();
  });

  it('prevents saving a negative budget', async () => {
    const user = userEvent.setup();
    const onBudgetUpdate = vi.fn();
    render(<BudgetCard budget={500} totalSpent={100} onBudgetUpdate={onBudgetUpdate} />);

    await user.click(screen.getByRole('button', { name: /edit/i }));
    const input = screen.getByPlaceholderText('Set budget');
    await user.clear(input);
    await user.type(input, '-100');
    await user.click(screen.getByRole('button', { name: /save/i }));

    expect(onBudgetUpdate).not.toHaveBeenCalled();
    expect(screen.getByText(/budget cannot be negative/i)).toBeInTheDocument();
  });
});
