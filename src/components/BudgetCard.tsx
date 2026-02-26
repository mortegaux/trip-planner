import { useState } from 'react';
import './BudgetCard.css';

interface BudgetCardProps {
  budget: number;
  totalSpent: number;
  onBudgetUpdate: (newBudget: number) => void;
}

const BudgetCard: React.FC<BudgetCardProps> = ({ budget, totalSpent, onBudgetUpdate }) => {
  const [editing, setEditing] = useState(false);
  const [tempBudget, setTempBudget] = useState('');
  const [error, setError] = useState('');
  const remaining = budget - totalSpent;

  const handleSave = () => {
    const value = Number(tempBudget);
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
              />
              <button onClick={handleSave}>Save</button>
              <button className="cancel-btn" onClick={() => setEditing(false)}>Cancel</button>
            </div>
            {error && <p style={{ color: '#ef4444', margin: '0.25rem 0 0', fontSize: '0.8rem' }}>{error}</p>}
          </>
        ) : (
          <h2 className="budget-value budget-value--primary">
            ${budget}
            <button
              className="budget-edit-btn"
              onClick={() => { setTempBudget(String(budget || '')); setEditing(true); }}
            >
              Edit
            </button>
          </h2>
        )}
      </div>
      <div className="budget-section budget-section--center">
        <span className="budget-label">Total Spent</span>
        <h2 className="budget-value">${totalSpent}</h2>
      </div>
      <div className="budget-section budget-section--right">
        <span className="budget-label">Remaining</span>
        <h2 className={`budget-value ${remaining < 0 ? 'budget-value--negative' : 'budget-value--positive'}`}>
          ${remaining}
        </h2>
      </div>
    </div>
  );
};

export default BudgetCard;
