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

  if (homeCurrency === tripCurrency) return null;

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
      <div className="currency-rate-row">
        <div className="form-group">
          <label htmlFor="exchange-rate">1 {homeCurrency} =</label>
          <input id="exchange-rate" type="number" step="any" min="0" value={manualRate} onChange={(e) => handleRateChange(e.target.value)} />
        </div>
        <span className="rate-label">{tripCurrency}</span>
        <button className="fetch-rate-btn" onClick={handleFetchRate} disabled={loading}>
          {loading ? 'Fetching...' : 'Refresh Rate'}
        </button>
      </div>
      {error && <p className="form-error">{error}</p>}
    </div>
  );
};

export default CurrencySettings;
