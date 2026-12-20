import { useState } from 'react';
import { Pencil, Calculator } from 'lucide-react';
import { formatCurrency, convertCurrency } from '../utils/currency';
import './BudgetCard.css';

interface BudgetCardProps {
  budget: number;
  totalSpent: number;
  onBudgetUpdate: (newBudget: number) => void;
  tripCurrency?: string;
  homeCurrency?: string;
  exchangeRate?: number;
  /** View-only mode: hides the budget edit control (shared-trips viewers). */
  readOnly?: boolean;
  /** Optional AI budget-estimate action (ai-intelligence T4); hidden when readOnly. */
  onEstimate?: () => void;
}

const BudgetCard: React.FC<BudgetCardProps> = ({ budget, totalSpent, onBudgetUpdate, tripCurrency, homeCurrency, exchangeRate, readOnly = false, onEstimate }) => {
  const [editing, setEditing] = useState(false);
  const [tempBudget, setTempBudget] = useState('');
  const [error, setError] = useState('');
  const remaining = budget - totalSpent;
  const pct = budget > 0 ? Math.min((totalSpent / budget) * 100, 100) : 0;
  const barClass = pct >= 100 ? 'budget-bar-fill--over' : pct >= 75 ? 'budget-bar-fill--warn' : 'budget-bar-fill--ok';

  const hasDualCurrency = tripCurrency && homeCurrency && tripCurrency !== homeCurrency && exchangeRate && exchangeRate > 0;

  const displayAmount = (amount: number) => {
    if (hasDualCurrency) {
      const homeAmount = convertCurrency(amount, 1 / exchangeRate);
      return (
        <>
          {formatCurrency(amount, tripCurrency)}{' '}
          <span className="budget-home-equivalent">({formatCurrency(homeAmount, homeCurrency)})</span>
        </>
      );
    }
    if (tripCurrency && tripCurrency !== 'USD') {
      return formatCurrency(amount, tripCurrency);
    }
    return `$${amount}`;
  };

  const handleSave = () => {
    const value = Number(tempBudget);
    if (tempBudget.trim() === '' || !Number.isFinite(value)) {
      setError('Please enter a valid budget amount');
      return;
    }
    if (value < 0) {
      setError('Budget cannot be negative');
      return;
    }
    setError('');
    onBudgetUpdate(value);
    setEditing(false);
  };

  return (
    <div className="trip-card budget-card">
      <div className="budget-section">
        <span className="budget-label">Trip Budget</span>
        {editing ? (
          <>
            <div className="budget-edit-row">
              <input
                type="number"
                value={tempBudget}
                onChange={(e) => setTempBudget(e.target.value)}
                placeholder="Set budget"
                autoFocus
                aria-label="Trip budget amount"
                aria-describedby={error ? 'budget-error' : undefined}
              />
              <button type="button" onClick={handleSave}>Save</button>
              <button type="button" className="cancel-btn" onClick={() => { setError(''); setEditing(false); }}>Cancel</button>
            </div>
            {error && <p className="budget-error" id="budget-error" role="alert">{error}</p>}
          </>
        ) : (
          <h2 className="budget-value budget-value--primary">
            {displayAmount(budget)}
            {!readOnly && (
              <button
                type="button"
                className="budget-edit-btn"
                onClick={() => { setTempBudget(String(budget || '')); setEditing(true); }}
                aria-label="Edit budget"
                title="Edit budget"
              >
                <Pencil size={14} aria-hidden="true" />
              </button>
            )}
          </h2>
        )}
      </div>
      <div className="budget-section budget-section--center">
        <span className="budget-label">Total Spent</span>
        <h2 className="budget-value">{displayAmount(totalSpent)}</h2>
      </div>
      <div className="budget-section budget-section--right">
        <span className="budget-label">Remaining</span>
        <h2 className={`budget-value ${remaining < 0 ? 'budget-value--negative' : 'budget-value--positive'}`}>
          {displayAmount(remaining)}
        </h2>
      </div>
      {budget > 0 && (
        <div className="budget-bar" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label="Budget usage">
          <div className={`budget-bar-fill ${barClass}`} style={{ width: `${pct}%` }} />
        </div>
      )}
      {onEstimate && !readOnly && (
        <div className="budget-actions">
          <button
            type="button"
            className="budget-estimate-btn"
            onClick={onEstimate}
            title="Estimate costs with AI"
            aria-label="Estimate costs with AI"
          >
            <Calculator size={14} aria-hidden="true" />
            Estimate costs
          </button>
        </div>
      )}
    </div>
  );
};

export default BudgetCard;
