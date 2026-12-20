import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import CurrencySettings from '../components/CurrencySettings';

describe('CurrencySettings', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('renders both Home Currency and Trip Currency selects even when they are equal', () => {
    render(
      <CurrencySettings
        homeCurrency="USD"
        tripCurrency="USD"
        exchangeRate={1}
        onUpdate={vi.fn()}
      />
    );
    expect(screen.getByLabelText(/Home Currency/i)).toBeTruthy();
    expect(screen.getByLabelText(/Trip Currency/i)).toBeTruthy();
    expect(
      screen.getByText(/Select a different Trip Currency/)
    ).toBeTruthy();
  });

  it('selecting JPY on Trip Currency calls onUpdate with new currencies and rate 1', () => {
    const onUpdate = vi.fn();
    render(
      <CurrencySettings
        homeCurrency="USD"
        tripCurrency="USD"
        exchangeRate={1}
        onUpdate={onUpdate}
      />
    );
    const tripSelect = screen.getByLabelText(/Trip Currency/i);
    fireEvent.change(tripSelect, { target: { value: 'JPY' } });
    expect(onUpdate).toHaveBeenCalledWith('USD', 'JPY', 1);
  });

  it('shows exchange rate input and Refresh Rate button when currencies differ', () => {
    render(
      <CurrencySettings
        homeCurrency="USD"
        tripCurrency="JPY"
        exchangeRate={155}
        onUpdate={vi.fn()}
      />
    );
    expect(screen.getByText(/1 USD =/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /refresh rate/i })).toBeTruthy();
  });

  it('shows a validation alert for a non-positive rate and does not call onUpdate', () => {
    const onUpdate = vi.fn();
    render(
      <CurrencySettings
        homeCurrency="USD"
        tripCurrency="JPY"
        exchangeRate={155}
        onUpdate={onUpdate}
      />
    );
    const rateInput = screen.getByRole('spinbutton');
    fireEvent.change(rateInput, { target: { value: '' } });
    fireEvent.change(rateInput, { target: { value: '0' } });
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(
      screen.getByText(/Exchange rate must be a positive number/i)
    ).toBeTruthy();
    expect(onUpdate).not.toHaveBeenCalled();
  });
});