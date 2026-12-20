import { useState } from 'react';
import { Pencil, Calculator } from 'lucide-react';
import type { Activity, ActivityCategory } from '../db';
import { formatCurrency, convertCurrency } from '../utils/currency';
import './BudgetCard.css';

interface BudgetCardProps {
  budget: number;
  totalSpent: number;
  activities?: Activity[];
  tripDaysCount?: number;
  onBudgetUpdate: (newBudget: number) => void;
  tripCurrency?: string;
  homeCurrency?: string;
  exchangeRate?: number;
  /** View-only mode: hides the budget edit control (shared-trips viewers). */
  readOnly?: boolean;
  /** Optional AI budget-estimate action (ai-intelligence T4); hidden when readOnly. */
  onEstimate?: () => void;
}

const CATEGORY_ORDER: ActivityCategory[] = [
  'Food', 'Accommodation', 'Transport', 'Sightseeing', 'Shopping', 'Other',
];

const CATEGORY_TOKENS: Record<ActivityCategory, string> = {
  Food: 'var(--color-warning)',
  Accommodation: 'var(--color-accommodation)',
  Transport: 'var(--color-text-muted)',
  Sightseeing: 'var(--color-primary)',
  Shopping: 'var(--color-success)',
  Other: 'var(--color-border-strong)',
};

const BudgetCard: React.FC<BudgetCardProps> = ({
  budget,
  totalSpent,
  activities,
  tripDaysCount,
  onBudgetUpdate,
  tripCurrency,
  homeCurrency,
  exchangeRate,
  readOnly = false,
  onEstimate,
}) => {
  const [editing, setEditing] = useState(false);
  const [tempBudget, setTempBudget] = useState('');
  const [error, setError] = useState('');
  const remaining = budget - totalSpent;
  const pct = budget > 0 ? Math.min((totalSpent / budget) * 100, 100) : 0;
  const barClass = pct >= 100 ? 'budget-bar-fill--over' : pct >= 75 ? 'budget-bar-fill--warn' : 'budget-bar-fill--ok';

  const hasDualCurrency = tripCurrency && homeCurrency && tripCurrency !== homeCurrency && exchangeRate && exchangeRate > 0;

  const formatSingle = (amount: number) => {
    if (tripCurrency && tripCurrency !== 'USD') {
      return formatCurrency(amount, tripCurrency);
    }
    return `$${amount}`;
  };

  const primaryAmount = (amount: number) =>
    hasDualCurrency ? formatCurrency(amount, tripCurrency) : formatSingle(amount);

  const homeEquivalent = (amount: number) =>
    hasDualCurrency ? (
      <span className="budget-home-equivalent">
        ≈ {formatCurrency(convertCurrency(amount, 1 / exchangeRate), homeCurrency)}
      </span>
    ) : null;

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

  const categoryTotals = CATEGORY_ORDER.map((cat) => ({
    category: cat,
    total: (activities || [])
      .filter((a) => (a.category || 'Other') === cat)
      .reduce((sum, a) => sum + (Number(a.cost) || 0), 0),
  })).filter((c) => c.total > 0);

  const breakdownTotal = categoryTotals.reduce((sum, c) => sum + c.total, 0);
  const avgPerDay = tripDaysCount && tripDaysCount > 0 ? Math.round((totalSpent / tripDaysCount) * 100) / 100 : null;

  return (
    <div className="trip-card budget-card">
      <div className="budget-section">
        <span className="budget-label">
          Trip Budget
          {tripCurrency && tripCurrency !== 'USD' && (
            <span className="budget-currency-tag">{tripCurrency}</span>
          )}
        </span>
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
              <button type="button" className="cancel-btn" onClick={() => { setEditing(false); setError(''); }}>Cancel</button>
            </div>
            {error && <p className="budget-error" id="budget-error" role="alert">{error}</p>}
          </>
        ) : (
          <h2 className="budget-value budget-value--primary">
            <span className="budget-value-row">
              {primaryAmount(budget)}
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
            </span>
            {homeEquivalent(budget)}
          </h2>
        )}
      </div>
      <div className="budget-section budget-section--center">
        <span className="budget-label">Total Spent</span>
        <h2 className="budget-value">
          <span className="budget-value-row">{primaryAmount(totalSpent)}</span>
          {homeEquivalent(totalSpent)}
        </h2>
      </div>
      <div className="budget-section budget-section--right">
        <span className="budget-label">Remaining</span>
        <h2 className={`budget-value ${remaining < 0 ? 'budget-value--negative' : 'budget-value--positive'}`}>
          <span className="budget-value-row">{primaryAmount(remaining)}</span>
          {homeEquivalent(remaining)}
        </h2>
        {remaining < 0 && <span className="budget-over-badge">Over budget</span>}
      </div>
      {budget > 0 && (
        <div className="budget-bar" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label="Budget usage">
          <div className={`budget-bar-fill ${barClass}`} style={{ width: `${pct}%` }} />
        </div>
      )}
      {breakdownTotal > 0 && (
        <div className="budget-breakdown">
          <div className="budget-breakdown-bar" aria-hidden="true">
            {categoryTotals.map((c) => (
              <div
                key={c.category}
                className="budget-breakdown-segment"
                style={{ width: `${(c.total / breakdownTotal) * 100}%`, background: CATEGORY_TOKENS[c.category] }}
                title={`${c.category}: ${formatSingle(c.total)}`}
              />
            ))}
          </div>
          <ul className="budget-breakdown-list">
            {categoryTotals.map((c) => (
              <li key={c.category} className="budget-breakdown-item">
                <span className="budget-breakdown-dot" style={{ background: CATEGORY_TOKENS[c.category] }} aria-hidden="true" />
                <span className="budget-breakdown-name">{c.category}</span>
                <span className="budget-breakdown-amt">{formatSingle(c.total)}</span>
                <span className="budget-breakdown-pct">{Math.round((c.total / breakdownTotal) * 100)}%</span>
              </li>
            ))}
          </ul>
          {avgPerDay !== null && (
            <p className="budget-breakdown-avg">
              Average per day: {formatSingle(avgPerDay)}
              {hasDualCurrency && ` (≈ ${formatCurrency(convertCurrency(avgPerDay, 1 / exchangeRate), homeCurrency)})`}
            </p>
          )}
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
