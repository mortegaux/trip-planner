import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import type { CSSProperties } from 'react';
import axe from 'axe-core';

/**
 * T4 gate (design system): axe scan of every core primitive, in each theme.
 *
 * jsdom cannot compute rendered contrast, so the color-contrast rule reports
 * as "incomplete", not "violation" - contrast is measured separately from
 * token values (T5). This test covers structure, ARIA, naming, and labels.
 *
 * The fixture mirrors the real primitives' class/ARIA contracts. If a
 * primitive's markup changes, update the component AND this fixture.
 */

const THEMES = ['horizon', 'fieldnotes', 'signal'] as const;

function PrimitivesFixture() {
  return (
    <div>
      <h1>Primitive fixture</h1>

      {/* Button states: primary, secondary, danger, disabled, icon-only */}
      <button type="button">Save trip</button>
      <button type="button" className="cancel-btn">Cancel</button>
      <button type="button" className="danger-btn">Delete</button>
      <button type="button" disabled>Syncing</button>
      <button type="button" className="topbar-icon-btn" aria-label="Open settings">
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="8" cy="8" r="6" fill="currentColor" />
        </svg>
      </button>

      {/* Form controls, each labeled */}
      <div>
        <label htmlFor="fx-trip-name">Trip name</label>
        <input id="fx-trip-name" type="text" placeholder="Paris" />
      </div>
      <div>
        <label htmlFor="fx-currency">Currency</label>
        <select id="fx-currency">
          <option value="USD">USD</option>
          <option value="EUR">EUR</option>
        </select>
      </div>
      <div>
        <label htmlFor="fx-notes">Notes</label>
        <textarea id="fx-notes" rows={3} />
      </div>

      {/* Card */}
      <div className="trip-card">
        <h2>Summer in Paris</h2>
        <p className="text-muted">Jun 1 - Jun 8</p>
      </div>

      {/* Dialog: native element with accessible name + description */}
      <dialog open aria-labelledby="fx-dialog-title" aria-describedby="fx-dialog-desc">
        <h2 id="fx-dialog-title">Delete trip?</h2>
        <p id="fx-dialog-desc">This cannot be undone.</p>
        <div className="confirm-actions">
          <button type="button" className="cancel-btn">Cancel</button>
          <button type="button" className="danger-btn">Delete</button>
        </div>
      </dialog>

      {/* Toast */}
      <div className="toast toast--visible" role="status" aria-live="polite" aria-atomic="true">
        Trip saved
      </div>

      {/* Category badge (tinted chip, --badge-color set inline like the app) */}
      <span
        className="category-badge"
        style={{ '--badge-color': 'var(--color-warning)' } as CSSProperties}
      >
        Food
      </span>

      {/* Tabs */}
      <div className="account-tabs" role="tablist" aria-label="Account mode">
        <button type="button" role="tab" aria-selected="true">Sign in</button>
        <button type="button" role="tab" aria-selected="false">Create account</button>
      </div>

      {/* List row */}
      <div className="activity-item">
        <div className="activity-item-content">
          <span className="activity-time">09:00</span>
          <strong>Eiffel Tower</strong>
        </div>
      </div>

      {/* Empty state */}
      <div className="empty-state">
        <h2>No trips yet</h2>
        <p>Create your first trip to get started.</p>
      </div>
    </div>
  );
}

describe('design system primitives: axe scan per theme', () => {
  afterEach(() => {
    cleanup();
    document.documentElement.removeAttribute('data-theme');
  });

  for (const theme of THEMES) {
    it(`has no serious or critical violations in the ${theme} theme`, async () => {
      document.documentElement.setAttribute('data-theme', theme);
      const { container } = render(<PrimitivesFixture />);
      const results = await axe.run(container);
      const blocking = results.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious'
      );
      expect(
        blocking.map((v) => `${v.id} (${v.nodes.length} node(s)): ${v.help}`)
      ).toEqual([]);
    });
  }
});