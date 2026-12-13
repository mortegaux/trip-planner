import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ClipboardList, Sparkles, Loader2, X } from 'lucide-react';
import { db } from '../db';
import type { Trip, Activity, PackingItem } from '../db';
import { generatePackingListAI, applyPackingList } from '../utils/aiBridge';

interface PackingModalProps {
  tripId: string;
  trip: Trip;
  activities: Activity[];
  onClose: () => void;
}

/** Group items by category, preserving first-seen category order. */
function groupByCategory(items: PackingItem[]): Array<{ category: string; items: PackingItem[] }> {
  const order: string[] = [];
  const map = new Map<string, PackingItem[]>();
  for (const item of items) {
    const cat = item.category || 'Other';
    if (!map.has(cat)) {
      map.set(cat, []);
      order.push(cat);
    }
    map.get(cat)!.push(item);
  }
  return order.map((category) => ({ category, items: map.get(category)! }));
}

/**
 * AI packing list (ai-intelligence T5). Shows the trip's packing checklist with
 * persisted check-off, and can (re)generate the list from the trip + plan.
 * Generation replaces the current list (fresh-start); check-off is local and
 * survives reloads via the packingItems table.
 */
export const PackingModal: React.FC<PackingModalProps> = ({
  tripId,
  trip,
  activities,
  onClose,
}) => {
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const items =
    useLiveQuery(() => db.packingItems.where('tripId').equals(tripId).toArray(), [tripId]) ?? [];

  const grouped = groupByCategory(items);
  const packedCount = items.filter((i) => i.checked).length;

  const handleToggle = async (item: PackingItem) => {
    await db.packingItems.update(item.id, { checked: !item.checked });
  };

  const handleGenerate = async () => {
    setGenerating(true);
    setError(null);
    try {
      const result = await generatePackingListAI({ trip, activities });
      await applyPackingList(tripId, result);
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'Something went wrong while generating.';
      setError(message);
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="packing-overlay">
      <div
        className="packing-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="packing-title"
      >
        <button className="pm-close" onClick={onClose} aria-label="Close">
          <X size={20} />
        </button>

        <div className="pm-header">
          <div className="pm-icon-container">
            <ClipboardList size={32} aria-hidden="true" />
          </div>
          <h2 id="packing-title">Packing list</h2>
          {items.length > 0 && (
            <p className="pm-progress" role="status">
              {packedCount} of {items.length} packed
            </p>
          )}
        </div>

        {error && (
          <div className="pm-error" role="alert">
            {error}
          </div>
        )}

        {generating ? (
          <div className="pm-thinking">
            <Loader2 size={40} className="pm-spin" aria-hidden="true" />
            <p>Building your packing list...</p>
          </div>
        ) : items.length === 0 ? (
          <div className="pm-empty">
            <p>No packing list yet. Generate one from this trip's destination and plan.</p>
            <button className="pm-primary-btn" onClick={handleGenerate}>
              <Sparkles size={20} aria-hidden="true" />
              Generate packing list
            </button>
          </div>
        ) : (
          <>
            <div className="pm-list">
              {grouped.map((group) => (
                <div key={group.category} className="pm-group">
                  <h3 className="pm-group-title">{group.category}</h3>
                  <ul className="pm-items">
                    {group.items.map((item) => (
                      <li key={item.id} className={`pm-item ${item.checked ? 'pm-item--checked' : ''}`}>
                        <label>
                          <input
                            type="checkbox"
                            checked={item.checked}
                            onChange={() => handleToggle(item)}
                          />
                          <span className="pm-item-name">
                            {item.name}
                            {item.quantity && item.quantity > 1 ? ` (x${item.quantity})` : ''}
                          </span>
                        </label>
                        {item.reason && <span className="pm-item-reason">{item.reason}</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <div className="pm-actions">
              <button className="pm-secondary-btn" onClick={handleGenerate} disabled={generating}>
                <Sparkles size={16} aria-hidden="true" />
                Regenerate
              </button>
            </div>
          </>
        )}
      </div>

      <style>{`
        .packing-overlay {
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
        .packing-modal {
          background: var(--color-bg-elevated);
          color: var(--color-text);
          width: 100%;
          max-width: 500px;
          max-height: 85vh;
          border-radius: var(--radius-xl);
          position: relative;
          box-shadow: var(--shadow-xl);
          overflow: hidden;
          border: 1px solid var(--color-border);
          display: flex;
          flex-direction: column;
        }
        .pm-close {
          position: absolute;
          top: var(--space-4);
          right: var(--space-4);
          background: transparent;
          border: none;
          color: var(--color-text-muted);
          cursor: pointer;
          z-index: 10;
        }
        .pm-header {
          text-align: center;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: var(--space-2);
          padding: var(--space-8) var(--space-8) var(--space-4);
        }
        .pm-header h2 { margin: 0; }
        .pm-progress {
          margin: 0;
          color: var(--color-text-secondary);
          font-size: var(--text-sm);
        }
        .pm-icon-container {
          width: 64px;
          height: 64px;
          background: var(--color-primary-light);
          border-radius: var(--radius-full);
          display: flex;
          align-items: center;
          justify-content: center;
          color: var(--color-primary);
        }
        .pm-error {
          margin: 0 var(--space-8) var(--space-4);
          color: var(--color-danger);
          font-size: var(--text-sm);
          padding: var(--space-3);
          background: var(--color-bg);
          border: 1px solid var(--color-border);
          border-radius: var(--radius-md);
        }
        .pm-thinking {
          text-align: center;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: var(--space-4);
          padding: var(--space-12) var(--space-8);
          color: var(--color-text-secondary);
        }
        .pm-spin { animation: pm-rotate 2s linear infinite; color: var(--color-primary); }
        @keyframes pm-rotate { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        .pm-empty {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: var(--space-4);
          padding: var(--space-8);
          text-align: center;
          color: var(--color-text-secondary);
          font-size: var(--text-sm);
        }
        .pm-list {
          overflow-y: auto;
          padding: 0 var(--space-8) var(--space-4);
          display: flex;
          flex-direction: column;
          gap: var(--space-5);
        }
        .pm-group-title {
          margin: 0 0 var(--space-2);
          font-size: var(--text-xs);
          text-transform: uppercase;
          letter-spacing: 0.05em;
          color: var(--color-text-muted);
        }
        .pm-items {
          list-style: none;
          margin: 0;
          padding: 0;
          display: flex;
          flex-direction: column;
          gap: var(--space-2);
        }
        .pm-item label {
          display: flex;
          align-items: center;
          gap: var(--space-3);
          cursor: pointer;
        }
        .pm-item input[type='checkbox'] {
          width: 18px;
          height: 18px;
          accent-color: var(--color-primary);
          cursor: pointer;
          flex-shrink: 0;
        }
        .pm-item-name { font-size: var(--text-sm); color: var(--color-text); }
        .pm-item--checked .pm-item-name {
          text-decoration: line-through;
          color: var(--color-text-muted);
        }
        .pm-item-reason {
          display: block;
          margin-left: calc(18px + var(--space-3));
          font-size: var(--text-xs);
          color: var(--color-text-muted);
        }
        .pm-actions {
          display: flex;
          justify-content: flex-end;
          padding: var(--space-4) var(--space-8);
          border-top: 1px solid var(--color-border);
        }
        .pm-primary-btn {
          padding: var(--space-3) var(--space-5);
          background: var(--color-primary);
          color: var(--color-primary-text);
          display: flex;
          align-items: center;
          gap: var(--space-2);
          border-radius: var(--radius-md);
        }
        .pm-secondary-btn {
          padding: var(--space-2) var(--space-4);
          background: transparent;
          color: var(--color-text-secondary);
          border: 1px solid var(--color-border);
          border-radius: var(--radius-md);
          display: flex;
          align-items: center;
          gap: var(--space-2);
          font-size: var(--text-sm);
        }
        .pm-secondary-btn:hover {
          background: var(--color-surface-hover);
          color: var(--color-text);
        }
      `}</style>
    </div>
  );
};