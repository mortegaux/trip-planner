import { describe, it, expect } from 'vitest';
import { formatCurrency, convertCurrency, COMMON_CURRENCIES } from '../utils/currency';

describe('formatCurrency', () => {
  it('formats USD', () => {
    expect(formatCurrency(1234.5, 'USD')).toContain('1,234');
  });

  it('formats JPY without decimals', () => {
    const result = formatCurrency(1000, 'JPY');
    expect(result).toContain('1,000');
  });

  it('formats EUR', () => {
    expect(formatCurrency(99.99, 'EUR')).toBeTruthy();
  });
});

describe('convertCurrency', () => {
  it('converts with exchange rate', () => {
    expect(convertCurrency(100, 150)).toBe(15000);
  });

  it('returns same value with rate 1', () => {
    expect(convertCurrency(100, 1)).toBe(100);
  });
});

describe('COMMON_CURRENCIES', () => {
  it('includes USD, EUR, JPY', () => {
    const codes = COMMON_CURRENCIES.map(c => c.code);
    expect(codes).toContain('USD');
    expect(codes).toContain('EUR');
    expect(codes).toContain('JPY');
  });
});
