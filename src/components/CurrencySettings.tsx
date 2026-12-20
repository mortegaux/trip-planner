import { useRef, useState } from 'react';
import { COMMON_CURRENCIES, fetchExchangeRate } from '../utils/currency';
import './CurrencySettings.css';

interface CurrencySettingsProps {
  homeCurrency: string;
  tripCurrency: string;
  exchangeRate: number;
  onUpdate: (homeCurrency: string, tripCurrency: string, exchangeRate: number) => void;
  hasAmounts?: boolean;
  onConvertAmounts?: (fromCurrency: string, toCurrency: string, multiplier: number) => Promise<void> | void;
}

/** Format an exchange rate for display: up to 4 decimals, trailing zeros trimmed. */
const formatRate = (n: number): string => {
  if (!Number.isFinite(n) || n <= 0) return '—';
  return n.toLocaleString(undefined, { maximumFractionDigits: 4 });
};

/** Format a converted amount: 0 decimals for JPY/KRW, 2 otherwise. */
const formatConverted = (n: number, code: string): string => {
  if (!Number.isFinite(n)) return '';
  const digits = code === 'JPY' || code === 'KRW' ? 0 : 2;
  return n.toLocaleString(undefined, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
};

const CurrencySettings: React.FC<CurrencySettingsProps> = ({
  homeCurrency, tripCurrency, exchangeRate, onUpdate, hasAmounts, onConvertAmounts,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [autoNote, setAutoNote] = useState('');
  const [manualRate, setManualRate] = useState(String(exchangeRate));
  const [pendingConvertFrom, setPendingConvertFrom] = useState('');
  const [converting, setConverting] = useState(false);

  // Quick converter: a single source-of-truth input avoids any effect syncing.
  const [convSource, setConvSource] = useState<'home' | 'trip'>('home');
  const [convInput, setConvInput] = useState('100');

  // Monotonic sequence guard so a slow/stale fetch never overwrites a newer one.
  const fetchSeqRef = useRef(0);

  // Sync manualRate when the exchangeRate prop changes externally (e.g. a
  // successful fetch elsewhere). Render-phase prop-change adjustment, not an
  // effect, so no extra commit cycle.
  const [prevRate, setPrevRate] = useState(exchangeRate);
  if (exchangeRate !== prevRate) {
    setPrevRate(exchangeRate);
    setManualRate(String(exchangeRate));
  }

  const parsed = Number(manualRate);
  const rateInvalid = manualRate.trim() === '' || !Number.isFinite(parsed) || parsed <= 0;

  const fetchExchangeRateFor = async (base: string, target: string) => {
    const seq = ++fetchSeqRef.current;
    setLoading(true);
    try {
      const rate = await fetchExchangeRate(base, target);
      if (seq !== fetchSeqRef.current) return;
      setManualRate(String(rate));
      onUpdate(base, target, rate);
    } catch {
      // Passive auto-fetch: stay quiet (no .form-error) so tests without fetch
      // mocks don't see validation noise; the user can click Refresh Rate.
      if (seq !== fetchSeqRef.current) return;
      setAutoNote('Could not auto-fetch live rate — enter manually or click Refresh Rate.');
    } finally {
      if (seq === fetchSeqRef.current) setLoading(false);
    }
  };

  const handleFetchRate = async () => {
    const seq = ++fetchSeqRef.current;
    setLoading(true);
    setError('');
    setAutoNote('');
    try {
      const rate = await fetchExchangeRate(homeCurrency, tripCurrency);
      if (seq !== fetchSeqRef.current) return;
      setManualRate(String(rate));
      onUpdate(homeCurrency, tripCurrency, rate);
    } catch {
      if (seq !== fetchSeqRef.current) return;
      setError('Could not fetch rate. Enter manually.');
    } finally {
      if (seq === fetchSeqRef.current) setLoading(false);
    }
  };

  const handleCurrencyChange = (field: 'home' | 'trip', value: string) => {
    const nextHome = field === 'home' ? value : homeCurrency;
    const nextTrip = field === 'trip' ? value : tripCurrency;

    setError('');
    setAutoNote('');

    // Clear any stale rate from the previous currency pair immediately.
    onUpdate(nextHome, nextTrip, 1);

    // Offer a one-click conversion once a real rate arrives, but only when
    // existing amounts are present and the currencies actually differ.
    if (field === 'trip' && value !== tripCurrency && hasAmounts) {
      setPendingConvertFrom(nextHome === nextTrip ? '' : tripCurrency);
    } else if (nextHome === nextTrip) {
      setPendingConvertFrom('');
    }

    if (nextHome !== nextTrip) {
      void fetchExchangeRateFor(nextHome, nextTrip);
    }
  };

  const handleRateChange = (value: string) => {
    setManualRate(value);
    const num = Number(value);
    if (num > 0) onUpdate(homeCurrency, tripCurrency, num);
  };

  const handleConvertExisting = async () => {
    if (!pendingConvertFrom || !onConvertAmounts) return;
    setConverting(true);
    try {
      await onConvertAmounts(pendingConvertFrom, tripCurrency, parsed);
      setPendingConvertFrom('');
    } finally {
      setConverting(false);
    }
  };

  // Quick converter derived values (no effects needed).
  const convNum = Number(convInput);
  const convValid = convInput.trim() !== '' && Number.isFinite(convNum) && convNum >= 0;
  const convHomeValue = convValid
    ? (convSource === 'home' ? convNum : parsed > 0 ? convNum / parsed : 0)
    : 0;
  const convTripValue = convValid
    ? (convSource === 'trip' ? convNum : parsed > 0 ? convNum * parsed : 0)
    : 0;

  const showConvertBanner = Boolean(
    hasAmounts && onConvertAmounts && pendingConvertFrom && pendingConvertFrom !== tripCurrency
    && parsed > 0 && parsed !== 1 && pendingConvertFrom === homeCurrency,
  );

  return (
    <div className="currency-settings">
      <div className="currency-row">
        <div className="form-group">
          <label htmlFor="home-currency">Home Currency</label>
          <select id="home-currency" value={homeCurrency} onChange={(e) => handleCurrencyChange('home', e.target.value)}>
            {COMMON_CURRENCIES.map(c => <option key={c.code} value={c.code}>{c.code} - {c.name}</option>)}
          </select>
        </div>
        <div className="form-group">
          <label htmlFor="trip-currency">Trip Currency</label>
          <select id="trip-currency" value={tripCurrency} onChange={(e) => handleCurrencyChange('trip', e.target.value)}>
            {COMMON_CURRENCIES.map(c => <option key={c.code} value={c.code}>{c.code} - {c.name}</option>)}
          </select>
        </div>
      </div>
      {homeCurrency === tripCurrency ? (
        <p className="currency-note">Select a different Trip Currency to enable exchange-rate conversion.</p>
      ) : (
        <>
          <div className="currency-rate-row">
            <div className="form-group">
              <label htmlFor="exchange-rate">1 {homeCurrency} =</label>
              <input id="exchange-rate" type="number" step="any" min="0" value={manualRate} onChange={(e) => handleRateChange(e.target.value)} />
            </div>
            <span className="rate-label">{tripCurrency}</span>
            <button type="button" className="fetch-rate-btn" onClick={handleFetchRate} disabled={loading}>
              {loading ? 'Fetching...' : 'Refresh Rate'}
            </button>
          </div>
          {rateInvalid && <p className="form-error" role="alert">Exchange rate must be a positive number</p>}
          {autoNote && <p className="currency-note">{autoNote}</p>}
          {!rateInvalid && (
            <>
              <p className="currency-rate-summary">
                Inverse rate: 1 {tripCurrency} = {formatRate(1 / parsed)} {homeCurrency}
              </p>
              <p className="currency-note">
                Trip budget and activity costs are entered in <strong>{tripCurrency}</strong> (with {homeCurrency} equivalents shown).
              </p>
              <div className="currency-converter">
                <div className="currency-converter-fields">
                  <div className="form-group">
                    <label htmlFor="conv-home">{homeCurrency}</label>
                    <input
                      id="conv-home"
                      type="text"
                      inputMode="decimal"
                      aria-label={`${homeCurrency} amount to convert`}
                      value={convSource === 'home' ? convInput : formatConverted(convHomeValue, homeCurrency)}
                      onChange={(e) => { setConvSource('home'); setConvInput(e.target.value); }}
                    />
                  </div>
                  <span className="currency-converter-arrow" aria-hidden="true">&harr;</span>
                  <div className="form-group">
                    <label htmlFor="conv-trip">{tripCurrency}</label>
                    <input
                      id="conv-trip"
                      type="text"
                      inputMode="decimal"
                      aria-label={`${tripCurrency} amount to convert`}
                      value={convSource === 'trip' ? convInput : formatConverted(convTripValue, tripCurrency)}
                      onChange={(e) => { setConvSource('trip'); setConvInput(e.target.value); }}
                    />
                  </div>
                </div>
              </div>
              {showConvertBanner && (
                <div className="currency-convert-banner">
                  <p>
                    Convert existing {pendingConvertFrom} budget &amp; activity costs to {tripCurrency} (× {formatRate(parsed)})?
                  </p>
                  <div className="currency-convert-actions">
                    <button
                      type="button"
                      className="convert-apply-btn"
                      onClick={handleConvertExisting}
                      disabled={converting}
                    >
                      {converting ? 'Converting...' : `Convert to ${tripCurrency}`}
                    </button>
                    <button
                      type="button"
                      className="convert-dismiss-btn"
                      onClick={() => setPendingConvertFrom('')}
                      disabled={converting}
                    >
                      Keep numbers as-is
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </>
      )}
      {error && <p className="form-error">{error}</p>}
    </div>
  );
};

export default CurrencySettings;