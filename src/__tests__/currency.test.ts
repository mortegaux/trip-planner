import { describe, it, expect, afterEach, vi } from 'vitest';
import { formatCurrency, convertCurrency, COMMON_CURRENCIES, fetchExchangeRate } from '../utils/currency';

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

describe('formatCurrency edge cases', () => {
  it('does not throw for an invalid currency code and contains the amount', () => {
    expect(() => formatCurrency(12.5, 'NOT_A_CODE')).not.toThrow();
    expect(formatCurrency(12.5, 'NOT_A_CODE')).toContain('12.50');
  });
});

describe('convertCurrency edge cases', () => {
  it('returns 0 for NaN amount', () => {
    expect(convertCurrency(NaN, 2)).toBe(0);
  });
});

describe('fetchExchangeRate', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('resolves with the rate on a successful response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ result: 'success', rates: { EUR: 0.92 } }),
      }),
    );
    await expect(fetchExchangeRate('USD', 'EUR')).resolves.toBe(0.92);
  });

  it('rejects on HTTP 500', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        json: async () => ({}),
      }),
    );
    await expect(fetchExchangeRate('USD', 'EUR')).rejects.toThrow();
  });

  it('rejects when result is not success', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ result: 'error', rates: { EUR: 0.92 } }),
      }),
    );
    await expect(fetchExchangeRate('USD', 'EUR')).rejects.toThrow();
  });

  it('rejects when the rate is missing or non-finite', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ result: 'success', rates: { EUR: 'not-a-number' } }),
      }),
    );
    await expect(fetchExchangeRate('USD', 'EUR')).rejects.toThrow();

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ result: 'success', rates: {} }),
      }),
    );
    await expect(fetchExchangeRate('USD', 'EUR')).rejects.toThrow();
  });
});
