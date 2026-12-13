import React, { useState } from 'react';
import { Sparkles, Loader2, Check, X } from 'lucide-react';
import { refineItineraryAI, applyRefineSuggestions } from '../utils/aiBridge';
import type { RefineResult } from '../utils/aiBridge';
import type { Trip, Activity } from '../db';

interface RefineModalProps {
  tripId: string;
  trip: Trip;
  activities: Activity[];
  onClose: () => void;
  onComplete: () => void;
}

/**
 * Refine an existing itinerary with AI (ai-intelligence T3). Non-destructive:
 * suggestions land as new 'suggested' activities the user reviews before they
 * count. Mirrors the Magic Wand modal's visual language.
 */
export const RefineModal: React.FC<RefineModalProps> = ({
  tripId,
  trip,
  activities,
  onClose,
  onComplete,
}) => {
  const [step, setStep] = useState<'goal' | 'thinking' | 'review'>('goal');
  const [goal, setGoal] = useState('');
  const [result, setResult] = useState<RefineResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleRefine = async () => {
    setStep('thinking');
    setError(null);
    try {
      const res = await refineItineraryAI({
        trip,
        activities,
        goal: goal.trim() || undefined,
      });
      setResult(res);
      setStep('review');
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'Something went wrong while refining.';
      setError(message);
      setStep('goal');
    }
  };

  const handleApply = async () => {
    if (!result) return;
    try {
      const added = await applyRefineSuggestions(tripId, result, trip.startDate);
      if (added.length === 0) {
        setError('No suggestions to add.');
        return;
      }
      onComplete();
      onClose();
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'Unknown error';
      setError('Failed to add suggestions: ' + message);
    }
  };

  const suggestions = result?.activities ?? [];
  const changes = result?.changes ?? [];

  return (
    <div className="refine-overlay">
      <div
        className="refine-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="refine-title"
      >
        <button className="refine-close" onClick={onClose} aria-label="Close">
          <X size={20} />
        </button>

        {step === 'goal' && (
          <div className="rm-step">
            <div className="rm-header">
              <div className="rm-icon-container">
                <Sparkles size={32} className="rm-sparkle" />
              </div>
              <h2 id="refine-title">Refine itinerary</h2>
              <p>
                I will look at what you have and suggest additions to improve
                pacing, fill gaps, and round out the trip. Nothing is removed.
              </p>
            </div>

            <div className="rm-form">
              <div className="rm-field">
                <label htmlFor="refine-goal">What should I focus on? (optional)</label>
                <input
                  id="refine-goal"
                  type="text"
                  placeholder="e.g. better pacing, more local food, rainy-day options"
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                />
              </div>

              {error && <div className="rm-error" role="alert">{error}</div>}

              <button className="rm-primary-btn" onClick={handleRefine}>
                <Sparkles size={20} />
                Refine my itinerary
              </button>
            </div>
          </div>
        )}

        {step === 'thinking' && (
          <div className="rm-step rm-thinking">
            <div className="rm-loader">
              <Loader2 size={48} className="rm-spin" />
            </div>
            <h2>Reviewing your itinerary...</h2>
            <p>Checking pacing, spacing, and what might be missing.</p>
          </div>
        )}

        {step === 'review' && result && (
          <div className="rm-step">
            <div className="rm-header">
              <h2 id="refine-title">Suggested improvements</h2>
              {result.reasoning && <p>{result.reasoning}</p>}
            </div>

            {suggestions.length === 0 ? (
              <div className="rm-empty">
                Your itinerary already looks solid - no additions suggested.
              </div>
            ) : (
              <>
                {changes.length > 0 && (
                  <ul className="rm-changes">
                    {changes.map((c, i) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ul>
                )}
                <div className="rm-suggestions-list">
                  {suggestions.map((act, i) => (
                    <div key={i} className="rm-suggestion-card">
                      <div className="rm-sug-header">
                        <span className="rm-sug-date">{act.date}</span>
                        {act.category && <span className="rm-sug-cat">{act.category}</span>}
                      </div>
                      <div className="rm-sug-body">
                        <strong>{act.title}</strong>
                        {(act.location || act.time) && (
                          <p>{[act.location, act.time].filter(Boolean).join(' - ')}</p>
                        )}
                        {act.notes && <p className="rm-sug-notes">{act.notes}</p>}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}

            <div className="rm-actions">
              <button className="rm-secondary-btn" onClick={() => setStep('goal')}>
                Start Over
              </button>
              {suggestions.length > 0 && (
                <button className="rm-primary-btn" onClick={handleApply}>
                  <Check size={20} />
                  Add to Trip
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <style>{`
        .refine-overlay {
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
        .refine-modal {
          background: var(--color-bg-elevated);
          color: var(--color-text);
          width: 100%;
          max-width: 500px;
          border-radius: var(--radius-xl);
          position: relative;
          box-shadow: var(--shadow-xl);
          overflow: hidden;
          border: 1px solid var(--color-border);
        }
        .refine-close {
          position: absolute;
          top: var(--space-4);
          right: var(--space-4);
          background: transparent;
          border: none;
          color: var(--color-text-muted);
          cursor: pointer;
          z-index: 10;
        }
        .rm-step {
          padding: var(--space-8);
          display: flex;
          flex-direction: column;
          gap: var(--space-6);
        }
        .rm-header {
          text-align: center;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: var(--space-2);
        }
        .rm-header h2 { margin: 0; }
        .rm-header p {
          color: var(--color-text-secondary);
          margin: 0;
          font-size: var(--text-sm);
        }
        .rm-icon-container {
          width: 64px;
          height: 64px;
          background: var(--color-primary-light);
          border-radius: var(--radius-full);
          display: flex;
          align-items: center;
          justify-content: center;
          color: var(--color-primary);
          margin-bottom: var(--space-2);
        }
        .rm-sparkle { animation: rm-sparkle 2s infinite; }
        @keyframes rm-sparkle {
          0%, 100% { transform: scale(1); opacity: 1; }
          50% { transform: scale(1.2); opacity: 0.7; }
        }
        .rm-form {
          display: flex;
          flex-direction: column;
          gap: var(--space-4);
        }
        .rm-field {
          display: flex;
          flex-direction: column;
          gap: var(--space-2);
        }
        .rm-field label {
          font-size: var(--text-sm);
          font-weight: var(--font-semibold);
          color: var(--color-text-secondary);
        }
        .rm-primary-btn {
          margin-top: var(--space-2);
          padding: var(--space-4);
          background: var(--color-primary);
          color: var(--color-primary-text);
          font-size: var(--text-base);
          display: flex;
          align-items: center;
          justify-content: center;
          gap: var(--space-2);
          border-radius: var(--radius-md);
        }
        .rm-secondary-btn {
          padding: var(--space-3) var(--space-4);
          background: transparent;
          color: var(--color-text-secondary);
          border: 1px solid var(--color-border);
          border-radius: var(--radius-md);
        }
        .rm-error {
          color: var(--color-danger);
          font-size: var(--text-sm);
          text-align: center;
        }
        .rm-thinking {
          text-align: center;
          padding: var(--space-16) var(--space-8);
        }
        .rm-loader {
          display: flex;
          justify-content: center;
          margin-bottom: var(--space-6);
          color: var(--color-primary);
        }
        .rm-spin { animation: rm-rotate 2s linear infinite; }
        @keyframes rm-rotate { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        .rm-empty {
          text-align: center;
          color: var(--color-text-secondary);
          font-size: var(--text-sm);
          padding: var(--space-6);
          background: var(--color-bg);
          border-radius: var(--radius-md);
          border: 1px solid var(--color-border);
        }
        .rm-changes {
          margin: 0;
          padding-left: var(--space-5);
          display: flex;
          flex-direction: column;
          gap: var(--space-1);
          font-size: var(--text-sm);
          color: var(--color-text-secondary);
        }
        .rm-suggestions-list {
          max-height: 300px;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: var(--space-3);
          padding: var(--space-2);
          background: var(--color-bg);
          border-radius: var(--radius-md);
          border: 1px solid var(--color-border);
        }
        .rm-suggestion-card {
          background: var(--color-surface);
          padding: var(--space-3);
          border-radius: var(--radius-sm);
          border: 1px solid var(--color-border);
        }
        .rm-sug-header {
          display: flex;
          justify-content: space-between;
          font-size: var(--text-xs);
          color: var(--color-text-muted);
          margin-bottom: var(--space-1);
        }
        .rm-sug-cat { color: var(--color-primary); font-weight: var(--font-bold); }
        .rm-sug-body strong {
          display: block;
          font-size: var(--text-sm);
          margin-bottom: var(--space-1);
        }
        .rm-sug-body p {
          font-size: var(--text-xs);
          margin: 0;
          color: var(--color-text-secondary);
        }
        .rm-sug-notes { margin-top: var(--space-2) !important; font-style: italic; }
        .rm-actions {
          display: flex;
          justify-content: flex-end;
          gap: var(--space-3);
          margin-top: var(--space-2);
        }
      `}</style>
    </div>
  );
};