export interface CurrencyInfo {
  code: string;
  name: string;
  symbol: string;
}

export const COMMON_CURRENCIES: CurrencyInfo[] = [
  { code: 'USD', name: 'US Dollar', symbol: '$' },
  { code: 'EUR', name: 'Euro', symbol: '€' },
  { code: 'GBP', name: 'British Pound', symbol: '£' },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥' },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$' },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'C$' },
  { code: 'CHF', name: 'Swiss Franc', symbol: 'CHF' },
  { code: 'CNY', name: 'Chinese Yuan', symbol: '¥' },
  { code: 'KRW', name: 'South Korean Won', symbol: '₩' },
  { code: 'THB', name: 'Thai Baht', symbol: '฿' },
  { code: 'MXN', name: 'Mexican Peso', symbol: '$' },
  { code: 'BRL', name: 'Brazilian Real', symbol: 'R$' },
  { code: 'INR', name: 'Indian Rupee', symbol: '₹' },
];

export function formatCurrency(amount: number, currencyCode: string): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const code = (currencyCode || 'USD').trim().toUpperCase();
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: code,
      minimumFractionDigits: code === 'JPY' || code === 'KRW' ? 0 : 2,
      maximumFractionDigits: code === 'JPY' || code === 'KRW' ? 0 : 2,
    }).format(safe);
  } catch {
    return `${safe.toFixed(2)} ${code}`;
  }
}

export function convertCurrency(amount: number, exchangeRate: number): number {
  return Number.isFinite(amount) && Number.isFinite(exchangeRate) ? amount * exchangeRate : 0;
}

export async function fetchExchangeRate(baseCurrency: string, targetCurrency: string): Promise<number> {
  if (!/^[A-Z]{3}$/i.test(baseCurrency) || !/^[A-Z]{3}$/i.test(targetCurrency)) {
    throw new Error('Invalid currency code: must be a 3-letter ISO code');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  try {
    const response = await fetch(
      `https://open.er-api.com/v6/latest/${baseCurrency.toUpperCase()}`,
      { signal: controller.signal },
    );
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (data?.result !== 'success') {
      throw new Error('Exchange rate API returned a non-success result');
    }
    const rate = data?.rates?.[targetCurrency.toUpperCase()];
    if (typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0) {
      throw new Error(`Invalid exchange rate for ${targetCurrency.toUpperCase()}`);
    }
    return rate;
  } finally {
    clearTimeout(timer);
  }
}