import { useState } from 'react';
import { COMMON_CURRENCIES, fetchExchangeRate } from '../utils/currency';
import './CurrencySettings.css';

interface CurrencySettingsProps {
  homeCurrency: string;
  tripCurrency: string;
  exchangeRate: number;
  onUpdate: (homeCurrency: string, tripCurrency: string, exchangeRate: number) => void;
}

const CurrencySettings: React.FC<CurrencySettingsProps> = ({
  homeCurrency, tripCurrency, exchangeRate, onUpdate,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [manualRate, setManualRate] = useState(String(exchangeRate));

  // Sync manualRate when the exchangeRate prop changes externally (e.g. a
  // successful fetch elsewhere). Render-phase prop-change adjustment, not an
  // effect, so no extra commit cycle.
  const [prevRate, setPrevRate] = useState(exchangeRate);
  if (exchangeRate !== prevRate) {
    setPrevRate(exchangeRate);
    setManualRate(String(exchangeRate));
  }

  const handleFetchRate = async () => {
    setLoading(true);
    setError('');
    try {
      const rate = await fetchExchangeRate(homeCurrency, tripCurrency);
      setManualRate(String(rate));
      onUpdate(homeCurrency, tripCurrency, rate);
    } catch {
      setError('Could not fetch rate. Enter manually.');
    } finally {
      setLoading(false);
    }
  };

  const handleCurrencyChange = (field: 'home' | 'trip', value: string) => {
    if (field === 'home') {
      onUpdate(value, tripCurrency, exchangeRate);
    } else {
      onUpdate(homeCurrency, value, exchangeRate);
    }
  };

  const handleRateChange = (value: string) => {
    setManualRate(value);
    const num = Number(value);
    if (num > 0) onUpdate(homeCurrency, tripCurrency, num);
  };

  const parsed = Number(manualRate);
  const rateInvalid = manualRate.trim() === '' || !Number.isFinite(parsed) || parsed <= 0;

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
        </>
      )}
      {error && <p className="form-error">{error}</p>}
    </div>
  );
};

export default CurrencySettings;
