import React, { useEffect, useRef, useState } from 'react';
import { Calculator, Loader2, Check, X, AlertTriangle } from 'lucide-react';
import { estimateBudgetAI, applyBudgetEstimates } from '../utils/aiBridge';
import type { BudgetResult } from '../utils/aiBridge';
import { formatCurrency } from '../utils/currency';
import type { Trip, Activity } from '../db';

interface BudgetEstimateModalProps {
  trip: Trip;
  activities: Activity[];
  onClose: () => void;
  onComplete: () => void;
}

/**
 * AI budget estimate (ai-intelligence T4). Shows realistic costs for un-costed
 * activities plus a read on whether the plan fits the trip budget. Apply fills
 * `cost` on activities that do not already have one; existing costs are never
 * overwritten. Auto-runs on open (no input needed).
 */
export const BudgetEstimateModal: React.FC<BudgetEstimateModalProps> = ({
  trip,
  activities,
  onClose,
  onComplete,
}) => {
  const [step, setStep] = useState<'thinking' | 'review'>('thinking');
  const [result, setResult] = useState<BudgetResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  const runEstimate = async () => {
    setStep('thinking');
    setError(null);
    try {
      const res = await estimateBudgetAI({ trip, activities });
      setResult(res);
      setStep('review');
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'Something went wrong while estimating.';
      setError(message);
      setStep('review');
    }
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    runEstimate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleApply = async () => {
    if (!result) return;
    try {
      const updated = await applyBudgetEstimates(result, activities);
      if (updated === 0) {
        setError('No new costs to add - every activity already has one.');
        return;
      }
      onComplete();
      onClose();
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'Unknown error';
      setError('Failed to apply estimates: ' + message);
    }
  };

  const estimates = result?.estimates ?? [];
  const read = result?.budgetRead;
  const currency = trip.currency || 'USD';
  const overBudget = read && read.delta < 0;

  return (
    <div className="budget-estimate-overlay">
      <div
        className="budget-estimate-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="budget-estimate-title"
      >
        <button className="be-close" onClick={onClose} aria-label="Close">
          <X size={20} />
        </button>

        <div className="be-step">
          <div className="be-header">
            <div className="be-icon-container">
              <Calculator size={32} aria-hidden="true" />
            </div>
            <h2 id="budget-estimate-title">Budget estimate</h2>
          </div>

          {step === 'thinking' && !error && (
            <div className="be-thinking">
              <Loader2 size={40} className="be-spin" aria-hidden="true" />
              <p>Pricing out your activities...</p>
            </div>
          )}

          {error && (
            <div className="be-error" role="alert">
              <AlertTriangle size={16} aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {step === 'review' && result && !error && (
            <>
              {read && (
                <div className={`be-read ${overBudget ? 'be-read--over' : 'be-read--ok'}`}>
                  <div className="be-read-row">
                    <span>Budget</span>
                    <strong>{formatCurrency(read.budget ?? 0, currency)}</strong>
                  </div>
                  <div className="be-read-row">
                    <span>Projected</span>
                    <strong>{formatCurrency(read.projected, currency)}</strong>
                  </div>
                  <div className="be-read-row">
                    <span>{overBudget ? 'Over budget' : 'Under budget'}</span>
                    <strong>{formatCurrency(Math.abs(read.delta), currency)}</strong>
                  </div>
                  {read.guidance && <p className="be-guidance">{read.guidance}</p>}
                </div>
              )}

              {estimates.length === 0 ? (
                <div className="be-empty">No un-costed activities to estimate.</div>
              ) : (
                <div className="be-estimates">
                  {estimates.map((est, i) => (
                    <div key={i} className="be-estimate-row">
                      <span className="be-est-title">{est.title}</span>
                      <span className="be-est-cost">
                        {formatCurrency(est.estimatedCost, est.currency || currency)}
                      </span>
                    </div>
                  ))}
                  <div className="be-estimate-row be-estimate-row--total">
                    <span>Estimated total</span>
                    <span className="be-est-cost">{formatCurrency(result.totalEstimate, currency)}</span>
                  </div>
                </div>
              )}

              <div className="be-actions">
                <button className="be-secondary-btn" onClick={runEstimate}>
                  Redo
                </button>
                {estimates.length > 0 && (
                  <button className="be-primary-btn" onClick={handleApply}>
                    <Check size={20} aria-hidden="true" />
                    Apply costs
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      <style>{`
        .budget-estimate-overlay {
          position: fixed;
          top: 0; left: 0; right: 0; bottom: 0;
          background: var(--color-overlay);
          backdrop-filter: blur(8px);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 1000;
          padding: var(--space-4);
        }
        .budget-estimate-modal {
          background: var(--color-bg-elevated);
          color: var(--color-text);
          width: 100%;
          max-width: 480px;
          border-radius: var(--radius-xl);
          position: relative;
          box-shadow: var(--shadow-xl);
          overflow: hidden;
          border: 1px solid var(--color-border);
        }
        .be-close {
          position: absolute;
          top: var(--space-4);
          right: var(--space-4);
          background: transparent;
          border: none;
          color: var(--color-text-muted);
          cursor: pointer;
          z-index: 10;
        }
        .be-step {
          padding: var(--space-8);
          display: flex;
          flex-direction: column;
          gap: var(--space-5);
        }
        .be-header {
          text-align: center;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: var(--space-2);
        }
        .be-header h2 { margin: 0; }
        .be-icon-container {
          width: 64px;
          height: 64px;
          background: var(--color-primary-light);
          border-radius: var(--radius-full);
          display: flex;
          align-items: center;
          justify-content: center;
          color: var(--color-primary);
        }
        .be-thinking {
          text-align: center;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: var(--space-4);
          padding: var(--space-8) 0;
          color: var(--color-text-secondary);
        }
        .be-spin { animation: be-rotate 2s linear infinite; color: var(--color-primary); }
        @keyframes be-rotate { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        .be-error {
          display: flex;
          align-items: center;
          gap: var(--space-2);
          color: var(--color-danger);
          font-size: var(--text-sm);
          padding: var(--space-3);
          background: var(--color-bg);
          border: 1px solid var(--color-border);
          border-radius: var(--radius-md);
        }
        .be-read {
          display: flex;
          flex-direction: column;
          gap: var(--space-1);
          padding: var(--space-4);
          border-radius: var(--radius-md);
          border: 1px solid var(--color-border);
          background: var(--color-bg);
          font-size: var(--text-sm);
        }
        .be-read-row {
          display: flex;
          justify-content: space-between;
          color: var(--color-text-secondary);
        }
        .be-read-row strong { color: var(--color-text); }
        .be-read--over { border-color: var(--color-danger); }
        .be-read--over .be-read-row:last-of-type strong { color: var(--color-danger); }
        .be-read--ok .be-read-row:last-of-type strong { color: var(--color-success); }
        .be-guidance {
          margin: var(--space-2) 0 0;
          color: var(--color-text-secondary);
          font-size: var(--text-xs);
        }
        .be-empty {
          text-align: center;
          color: var(--color-text-secondary);
          font-size: var(--text-sm);
          padding: var(--space-6);
          background: var(--color-bg);
          border-radius: var(--radius-md);
          border: 1px solid var(--color-border);
        }
        .be-estimates {
          display: flex;
          flex-direction: column;
          gap: var(--space-2);
          max-height: 260px;
          overflow-y: auto;
          padding: var(--space-3);
          background: var(--color-bg);
          border-radius: var(--radius-md);
          border: 1px solid var(--color-border);
        }
        .be-estimate-row {
          display: flex;
          justify-content: space-between;
          align-items: baseline;
          gap: var(--space-3);
          font-size: var(--text-sm);
        }
        .be-est-title { color: var(--color-text); }
        .be-est-cost { color: var(--color-text-secondary); white-space: nowrap; }
        .be-estimate-row--total {
          border-top: 1px solid var(--color-border);
          padding-top: var(--space-2);
          font-weight: var(--font-bold);
        }
        .be-estimate-row--total .be-est-cost { color: var(--color-text); }
        .be-actions {
          display: flex;
          justify-content: flex-end;
          gap: var(--space-3);
        }
        .be-primary-btn {
          padding: var(--space-3) var(--space-5);
          background: var(--color-primary);
          color: var(--color-primary-text);
          display: flex;
          align-items: center;
          gap: var(--space-2);
          border-radius: var(--radius-md);
        }
        .be-secondary-btn {
          padding: var(--space-3) var(--space-4);
          background: transparent;
          color: var(--color-text-secondary);
          border: 1px solid var(--color-border);
          border-radius: var(--radius-md);
        }
      `}</style>
    </div>
  );
};