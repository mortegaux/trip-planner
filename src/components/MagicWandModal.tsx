import React, { useState } from 'react';
import { Wand2, Loader2, Check, X, Sparkles } from 'lucide-react';
import { generateItineraryAI, importAISuggestions } from '../utils/aiBridge';
import type { AIPlanningResponse } from '../utils/aiBridge';


interface MagicWandModalProps {
  tripId: string;
  onClose: () => void;
  onComplete: () => void;
}

export const MagicWandModal: React.FC<MagicWandModalProps> = ({ tripId, onClose, onComplete }) => {
  const [step, setStep] = useState<'prompt' | 'thinking' | 'review'>('prompt');
  const [prompt, setPrompt] = useState({
    destination: '',
    duration: 3,
    vibe: 'Balanced',
    mustSee: '',
  });
  const [aiResult, setAiResult] = useState<AIPlanningResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const vibes = ['Luxury', 'Budget', 'Adventure', 'Foodie', 'Balanced', 'Romantic'];

  const handleGenerate = async () => {
    if (!prompt.destination) {
      setError('Please enter a destination.');
      return;
    }

    setStep('thinking');
    setError(null);

    try {
      const aiResponse = await generateItineraryAI({
        destination: prompt.destination,
        duration: prompt.duration,
        vibe: prompt.vibe,
        mustSee: prompt.mustSee.split(',').map(s => s.trim()).filter(s => s !== ''),
      });

      setAiResult(aiResponse);
      setStep('review');
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'An error occurred while generating the itinerary.';
      setError(message);
      setStep('prompt');
    }
  };

  const handleApply = async () => {
    if (!aiResult) return;
    
    try {
      await importAISuggestions(tripId, aiResult);
      onComplete();
      onClose();
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'Unknown error';
      setError('Failed to import suggestions: ' + message);
    }
  };

  return (
    <div className="magic-wand-overlay">
      <div className="magic-wand-modal">
        <button className="close-btn" onClick={onClose}><X size={20} /></button>
        
        {step === 'prompt' && (
          <div className="mw-step">
            <div className="mw-header">
              <div className="mw-icon-container"><Sparkles size={32} className="sparkle-icon" /></div>
              <h2>AI Trip Architect</h2>
              <p>Describe your perfect trip, and I'll handle the logistics.</p>
            </div>

            <div className="mw-form">
              <div className="mw-field">
                <label>Where to?</label>
                <input 
                  type="text" 
                  placeholder="e.g. Tokyo, Japan" 
                  value={prompt.destination}
                  onChange={e => setPrompt({ ...prompt, destination: e.target.value })}
                />
              </div>

              <div className="mw-row">
                <div className="mw-field">
                  <label>How many days?</label>
                  <input 
                    type="number" 
                    min="1" 
                    value={prompt.duration}
                    onChange={e => setPrompt({ ...prompt, duration: parseInt(e.target.value) || 1 })}
                  />
                </div>
                <div className="mw-field">
                  <label>Vibe</label>
                  <select 
                    value={prompt.vibe} 
                    onChange={e => setPrompt({ ...prompt, vibe: e.target.value })}
                  >
                    {vibes.map(v => <option key={v} value={v}>{v}</option>)}
                  </select>
                </div>
              </div>

              <div className="mw-field">
                <label>Must-see spots (comma separated)</label>
                <textarea 
                  placeholder="e.g. Shibuya Crossing, Ghibli Museum" 
                  value={prompt.mustSee}
                  onChange={e => setPrompt({ ...prompt, mustSee: e.target.value })}
                />
              </div>

              {error && <div className="mw-error">{error}</div>}

              <button className="mw-generate-btn" onClick={handleGenerate}>
                <Wand2 size={20} />
                Generate Magic
              </button>
            </div>
          </div>
        )}

        {step === 'thinking' && (
          <div className="mw-step thinking">
            <div className="mw-loader">
              <Loader2 size={48} className="spin" />
            </div>
            <h2>Consulting the Travel Oracles...</h2>
            <p>Analyzing local gems, optimizing routes, and checking weather trends.</p>
          </div>
        )}

        {step === 'review' && aiResult && (
          <div className="mw-step review">
            <div className="mw-header">
              <h2>Proposed Itinerary</h2>
              <p>{aiResult.reasoning}</p>
            </div>

            <div className="mw-suggestions-list">
              {aiResult.activities.map((act, i) => (
                <div key={i} className="mw-suggestion-card">
                  <div className="mw-sug-header">
                    <span className="mw-sug-date">{act.date}</span>
                    <span className="mw-sug-cat">{act.category}</span>
                  </div>
                  <div className="mw-sug-body">
                    <strong>{act.title}</strong>
                    <p>{act.location} • {act.time}</p>
                    <p className="mw-sug-notes">{act.notes}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="mw-actions">
              <button className="btn-secondary" onClick={() => setStep('prompt')}>Start Over</button>
              <button className="btn-primary" onClick={handleApply}>
                <Check size={20} />
                Apply to Trip
              </button>
            </div>
          </div>
        )}
      </div>
      <style>{`
        .magic-wand-overlay {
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
        .magic-wand-modal {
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
        .close-btn {
          position: absolute;
          top: var(--space-4);
          right: var(--space-4);
          background: transparent;
          border: none;
          color: var(--color-text-muted);
          cursor: pointer;
          z-index: 10;
        }
        .mw-step {
          padding: var(--space-8);
          display: flex;
          flex-direction: column;
          gap: var(--space-6);
        }
        .mw-header {
          text-align: center;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: var(--space-2);
        }
        .mw-header h2 { margin: 0; }
        .mw-header p { 
          color: var(--color-text-secondary); 
          margin: 0;
          font-size: var(--text-sm);
        }
        .mw-icon-container {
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
        .sparkle-icon {
          animation: sparkle 2s infinite;
        }
        @keyframes sparkle {
          0%, 100% { transform: scale(1); opacity: 1; }
          50% { transform: scale(1.2); opacity: 0.7; }
        }
        .mw-form {
          display: flex;
          flex-direction: column;
          gap: var(--space-4);
        }
        .mw-field {
          display: flex;
          flex-direction: column;
          gap: var(--space-2);
        }
        .mw-field label {
          font-size: var(--text-sm);
          font-weight: var(--font-semibold);
          color: var(--color-text-secondary);
        }
        .mw-row {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: var(--space-4);
        }
        .mw-generate-btn {
          margin-top: var(--space-4);
          padding: var(--space-4);
          background: var(--color-primary);
          color: var(--color-primary-text);
          font-size: var(--text-base);
          display: flex;
          align-items: center;
          justify-content: center;
          gap: var(--space-2);
          border-radius: var(--radius-md);
          box-shadow: 0 4px 14px var(--color-primary-light);
        }
        .mw-error {
          color: var(--color-danger);
          font-size: var(--text-sm);
          text-align: center;
        }
        .thinking {
          text-align: center;
          padding: var(--space-16) var(--space-8);
        }
        .mw-loader {
          display: flex;
          justify-content: center;
          margin-bottom: var(--space-6);
          color: var(--color-primary);
        }
        .spin {
          animation: rotate 2s linear infinite;
        }
        @keyframes rotate {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .mw-suggestions-list {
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
        .mw-suggestion-card {
          background: var(--color-surface);
          padding: var(--space-3);
          border-radius: var(--radius-sm);
          border: 1px solid var(--color-border);
        }
        .mw-sug-header {
          display: flex;
          justify-content: space-between;
          font-size: var(--text-xs);
          color: var(--color-text-muted);
          margin-bottom: var(--space-1);
        }
        .mw-sug-cat {
          color: var(--color-primary);
          font-weight: var(--font-bold);
        }
        .mw-sug-body strong {
          display: block;
          font-size: var(--text-sm);
          margin-bottom: var(--space-1);
        }
        .mw-sug-body p {
          font-size: var(--text-xs);
          margin: 0;
          color: var(--color-text-secondary);
        }
        .mw-sug-notes {
          margin-top: var(--space-2) !important;
          font-style: italic;
        }
        .mw-actions {
          display: flex;
          justify-content: flex-end;
          gap: var(--space-3);
          margin-top: var(--space-6);
        }
      `}</style>
    </div>
  );
};
