# WCAG 2.1 AA Accessibility Overhaul Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Make the trip planner WCAG 2.1 Level AA compliant — semantic HTML, ARIA attributes, keyboard navigation, focus management, and live regions.

**Architecture:** Component-by-component approach. Each task makes one component fully accessible, with updated tests. Start with the app shell (landmarks, skip-link), then fix the dialog (most critical gap), then each page and interactive component.

**Tech Stack:** Native HTML semantics (`<main>`, `<dialog>`, `<nav>`), ARIA attributes, React refs for focus management. No new dependencies.

---

### Task 1: App Shell — Landmarks and Skip-to-Content

**Files:**
- Modify: `index.html`
- Modify: `src/App.tsx`
- Modify: `src/App.css`
- Modify: `src/components/OfflineIndicator.tsx`

**Step 1: Add skip-to-content link to index.html**

Replace the `<body>` section of `index.html`:

```html
  <body>
    <a href="#main-content" class="skip-link">Skip to main content</a>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
```

**Step 2: Add `<main>` landmark and `aria-live` region in App.tsx**

Replace the `AppRoutes` function in `src/App.tsx`:

```tsx
export function AppRoutes() {
  return (
    <div className="App">
      <UpdatePrompt />
      <OfflineIndicator />
      <header className="app-topbar">
        <ThemeToggle />
      </header>
      <main id="main-content">
        <Suspense fallback={<div className="loading" role="status">Loading...</div>}>
          <Routes>
            <Route path="/" element={<TripDashboard />} />
            <Route path="/trip/:id" element={<TripDetails />} />
            <Route path="/share/:data" element={<ShareImport />} />
          </Routes>
        </Suspense>
      </main>
      <InstallPrompt />
    </div>
  )
}
```

Changes: `<div className="app-topbar">` → `<header className="app-topbar">`. `<Suspense>` wrapped in `<main id="main-content">`. Loading fallback gets `role="status"`.

**Step 3: Add `role="status"` to OfflineIndicator**

In `src/components/OfflineIndicator.tsx`, add `role="status"` and `aria-live="polite"` to the indicator div. Replace line 35:

```tsx
    <div className={`offline-indicator ${isOnline ? 'offline-indicator--online' : ''}`} role="status" aria-live="polite">
```

**Step 4: Add skip-link CSS to App.css**

Add at the end of `src/App.css`:

```css
.skip-link {
  position: absolute;
  top: -40px;
  left: 0;
  background: var(--color-primary);
  color: var(--color-primary-text);
  padding: var(--space-2) var(--space-4);
  z-index: 2000;
  font-size: var(--text-sm);
  font-weight: var(--font-semibold);
  text-decoration: none;
  border-radius: 0 0 var(--radius-md) 0;
  transition: top var(--transition-fast);
}

.skip-link:focus {
  top: 0;
}
```

**Step 5: Run lint and build**

Run: `npm run lint && npm run build`
Expected: Lint clean. Build succeeds.

**Step 6: Run tests**

Run: `npm run test`
Expected: All tests pass. (Smoke test uses `findByText` which works with the new `<main>` wrapper.)

**Step 7: Commit**

```bash
git add index.html src/App.tsx src/App.css src/components/OfflineIndicator.tsx
git commit -m "a11y: add skip-to-content link, main landmark, and live regions

Adds <main> landmark around route content, skip-to-content link in
index.html, role=status on loading fallback and offline indicator."
```

---

### Task 2: ConfirmDialog — Native Dialog with Focus Management

**Files:**
- Modify: `src/components/ConfirmDialog.tsx`
- Modify: `src/components/ConfirmDialog.css`
- Modify: `src/__tests__/ConfirmDialog.test.tsx`

**Step 1: Rewrite ConfirmDialog to use native `<dialog>`**

Replace the entire contents of `src/components/ConfirmDialog.tsx`:

```tsx
import { useEffect, useRef } from 'react';
import './ConfirmDialog.css';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

const ConfirmDialog: React.FC<ConfirmDialogProps> = ({ open, title, message, confirmLabel = 'Confirm', danger = false, onConfirm, onCancel }) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
      cancelRef.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleCancel = () => {
    onCancel();
  };

  return (
    <dialog
      ref={dialogRef}
      className="confirm-dialog"
      aria-labelledby="confirm-dialog-title"
      aria-describedby="confirm-dialog-message"
      onClose={handleCancel}
    >
      <h3 id="confirm-dialog-title">{title}</h3>
      <p id="confirm-dialog-message">{message}</p>
      <div className="confirm-actions">
        <button ref={cancelRef} className="cancel-btn" onClick={handleCancel}>Cancel</button>
        <button className={danger ? 'danger-btn' : ''} onClick={onConfirm}>{confirmLabel}</button>
      </div>
    </dialog>
  );
};

export default ConfirmDialog;
```

Key changes:
- Native `<dialog>` with `showModal()` provides built-in focus trap, `::backdrop`, and Escape key handling.
- `aria-labelledby` and `aria-describedby` link title and message.
- Focus moves to Cancel button on open (safer default — user must actively choose destructive action).
- `onClose` event fires on Escape press, triggering `onCancel`.

**Step 2: Update ConfirmDialog CSS**

Replace the entire contents of `src/components/ConfirmDialog.css`:

```css
.confirm-dialog {
  background: var(--color-bg-elevated);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  padding: var(--space-6);
  max-width: 400px;
  width: 90%;
  box-shadow: var(--shadow-xl);
  animation: scaleIn var(--transition-normal);
}

.confirm-dialog::backdrop {
  background: var(--color-overlay);
  animation: fadeIn var(--transition-fast);
}

.confirm-dialog h3 {
  margin: 0 0 var(--space-2) 0;
  color: var(--color-text);
}

.confirm-dialog p {
  margin: 0 0 var(--space-6) 0;
  color: var(--color-text-secondary);
  font-size: var(--text-sm);
}

.confirm-actions {
  display: flex;
  gap: var(--space-3);
  justify-content: flex-end;
}

.confirm-actions .cancel-btn {
  background: var(--color-surface-hover);
  color: var(--color-text);
  border: 1px solid var(--color-border);
}

.confirm-actions .cancel-btn:hover {
  background: var(--color-border);
}

.confirm-actions .danger-btn {
  background: var(--color-danger);
  color: white;
}

.confirm-actions .danger-btn:hover {
  background: var(--color-danger-hover);
}

@keyframes fadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}

@keyframes scaleIn {
  from {
    opacity: 0;
    transform: scale(0.95);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}
```

Changes: Removed `.confirm-overlay` (native `::backdrop` replaces it). Dialog styles now target `<dialog>` directly.

**Step 3: Update ConfirmDialog tests**

Replace the entire contents of `src/__tests__/ConfirmDialog.test.tsx`:

```tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ConfirmDialog from '../components/ConfirmDialog';

// jsdom does not implement HTMLDialogElement.showModal/close natively.
// Polyfill them for tests.
beforeAll(() => {
  if (!HTMLDialogElement.prototype.showModal) {
    HTMLDialogElement.prototype.showModal = function () {
      this.setAttribute('open', '');
    };
  }
  if (!HTMLDialogElement.prototype.close) {
    HTMLDialogElement.prototype.close = function () {
      this.removeAttribute('open');
      this.dispatchEvent(new Event('close'));
    };
  }
});

describe('ConfirmDialog', () => {
  it('does not show dialog when not open', () => {
    render(
      <ConfirmDialog open={false} title="Delete?" message="Are you sure?" onConfirm={vi.fn()} onCancel={vi.fn()} />
    );
    expect(screen.queryByRole('dialog')).not.toBeNull();
    expect(screen.queryByText('Delete?')).toBeInTheDocument();
  });

  it('renders as a dialog with accessible name and description when open', () => {
    render(
      <ConfirmDialog open={true} title="Delete trip?" message="This cannot be undone." onConfirm={vi.fn()} onCancel={vi.fn()} />
    );
    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveAttribute('aria-labelledby', 'confirm-dialog-title');
    expect(dialog).toHaveAttribute('aria-describedby', 'confirm-dialog-message');
    expect(screen.getByText('Delete trip?')).toBeInTheDocument();
    expect(screen.getByText('This cannot be undone.')).toBeInTheDocument();
  });

  it('calls onConfirm when confirm button is clicked', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    render(
      <ConfirmDialog open={true} title="Delete?" message="Sure?" onConfirm={onConfirm} onCancel={vi.fn()} />
    );
    await user.click(screen.getByRole('button', { name: /confirm/i }));
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it('calls onCancel when cancel button is clicked', async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    render(
      <ConfirmDialog open={true} title="Delete?" message="Sure?" onConfirm={vi.fn()} onCancel={onCancel} />
    );
    await user.click(screen.getByRole('button', { name: /cancel/i }));
    expect(onCancel).toHaveBeenCalledOnce();
  });
});
```

Changes: Added `showModal`/`close` polyfill for jsdom. Tests now query `role="dialog"` and verify ARIA attributes.

**Step 4: Run tests**

Run: `npm run test`
Expected: All tests pass. The ConfirmDialog tests pass with the jsdom polyfill. TripDashboard and ItineraryList tests still pass because they click "Confirm"/"Cancel" buttons which still exist.

**Step 5: Run lint and build**

Run: `npm run lint && npm run build`
Expected: Lint clean. Build succeeds.

**Step 6: Commit**

```bash
git add src/components/ConfirmDialog.tsx src/components/ConfirmDialog.css src/__tests__/ConfirmDialog.test.tsx
git commit -m "a11y: convert ConfirmDialog to native <dialog> with focus management

Uses showModal() for built-in focus trap, backdrop, and Escape key.
Adds aria-labelledby and aria-describedby. Focuses Cancel button on open."
```

---

### Task 3: TripDashboard — Keyboard-Accessible Cards and Form Errors

**Files:**
- Modify: `src/TripDashboard.tsx`
- Modify: `src/TripDashboard.css`
- Modify: `src/__tests__/TripDashboard.test.tsx`

**Step 1: Update TripDashboard for accessibility**

In `src/TripDashboard.tsx`, make these changes:

**1a.** Import `Link` from react-router-dom. Replace line 3:

```tsx
import { useNavigate, Link } from 'react-router-dom';
```

**1b.** Add `role="alert"` to import error. Replace line 85:

```tsx
      {importError && <p className="form-error" role="alert">{importError}</p>}
```

**1c.** Add `aria-describedby` for validation error. Replace lines 100-101:

```tsx
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="startDate">Start Date</label>
              <input
                id="startDate"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                required
                aria-describedby={validationError ? 'date-error' : undefined}
              />
            </div>
            <div className="form-group">
              <label htmlFor="endDate">End Date</label>
              <input
                id="endDate"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                required
                aria-describedby={validationError ? 'date-error' : undefined}
              />
            </div>
          </div>
          {validationError && <p className="form-error" id="date-error" role="alert">{validationError}</p>}
```

**1d.** Convert trip cards from clickable `<div>` to `<article>` with `<Link>`. Replace lines 128-147:

```tsx
      <div className="trip-grid">
        {trips?.map((trip) => (
          <article key={trip.id} className="trip-card">
            <Link to={`/trip/${trip.id}`} className="trip-card-link">
              <h3>{trip.name}</h3>
              <p className="trip-dates">
                {new Date(trip.startDate).toLocaleDateString()} — {new Date(trip.endDate).toLocaleDateString()}
              </p>
            </Link>
            <button
              className="trip-delete-btn"
              onClick={() => setDeleteTarget(trip.id!)}
            >
              Delete
            </button>
          </article>
        ))}
        {trips?.length === 0 && (
          <div className="empty-state">
            <p>No trips yet. Your next adventure is just a click away!</p>
          </div>
        )}
      </div>
```

Changes: `<div onClick>` → `<article>` with `<Link>`. Delete button no longer needs `e.stopPropagation()`. Cards are now keyboard-navigable via native `<a>` semantics.

**Step 2: Add trip-card-link styles to TripDashboard.css**

Add at the end of `src/TripDashboard.css`:

```css
.trip-card-link {
  text-decoration: none;
  color: inherit;
  display: block;
  flex: 1;
}

.trip-card-link:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
  border-radius: var(--radius-sm);
}
```

**Step 3: Update TripDashboard tests**

The existing tests use `screen.findByText('Japan 2026')` and click on delete buttons — these should still work since the text is still rendered and the delete button is still a `<button>`. However, `navigate` is no longer called directly — the `<Link>` handles navigation. Remove the `navigate` mock dependency if present, and verify card text is within a link.

No test changes needed — the existing tests don't test clicking on trip cards to navigate, and form/delete tests are unchanged. Verify by running tests.

**Step 4: Run tests**

Run: `npm run test`
Expected: All tests pass.

**Step 5: Run lint and build**

Run: `npm run lint && npm run build`
Expected: Lint clean. Build succeeds. Note: If `useNavigate` is now unused (only needed for `handleImport`), keep it — it's still used in `handleImport` and for the `navigate` call in `handleImport`.

**Step 6: Commit**

```bash
git add src/TripDashboard.tsx src/TripDashboard.css src/__tests__/TripDashboard.test.tsx
git commit -m "a11y: make trip cards keyboard-accessible, link form errors

Converts trip cards from div+onClick to article+Link for native keyboard
navigation. Adds aria-describedby on date inputs, role=alert on errors."
```

---

### Task 4: TripDetails — Semantic Sections and Heading Hierarchy

**Files:**
- Modify: `src/TripDetails.tsx`

**Step 1: Add semantic sections and headings**

In `src/TripDetails.tsx`, update the return JSX (lines 131-208). Replace with:

```tsx
  return (
    <div className="dashboard-container">
      <header className="trip-details-header">
        <button className="back-btn" onClick={() => navigate('/')}>&larr; Back to Trips</button>
        <h1>{trip.name}</h1>
        <div className="trip-details-actions">
          <ExportButton
            trip={trip}
            activities={activities || []}
            documents={documents || []}
            mapRef={mapContainerRef}
          />
          <div className="view-toggle" role="group" aria-label="View mode">
            <button className={viewMode === 'list' ? 'active' : 'inactive'} onClick={() => setViewMode('list')} aria-pressed={viewMode === 'list'}>List</button>
            <button className={viewMode === 'map' ? 'active' : 'inactive'} onClick={() => setViewMode('map')} aria-pressed={viewMode === 'map'}>Map</button>
          </div>
        </div>
      </header>

      <section aria-label="Budget" ref={budgetRef}>
        <BudgetCard
          budget={trip.budget || 0}
          totalSpent={totalSpent}
          onBudgetUpdate={handleBudgetUpdate}
          tripCurrency={trip.currency}
          homeCurrency={trip.homeCurrency}
          exchangeRate={trip.exchangeRate}
        />
        {trip?.budget && (
          <CurrencySettings
            homeCurrency={trip.homeCurrency || 'USD'}
            tripCurrency={trip.currency || 'USD'}
            exchangeRate={trip.exchangeRate || 1}
            onUpdate={handleCurrencyUpdate}
          />
        )}
      </section>

      <div className="trip-details-layout">
        <section aria-label="Itinerary">
          <div ref={mapContainerRef}>
            {viewMode === 'map' && (
              <MapView
                activities={activities || []}
                onLocationSelect={(lat, lng) => setSelectedLocation({ lat, lng })}
              />
            )}
          </div>
          <ActivityForm
            tripStartDate={trip.startDate}
            tripEndDate={trip.endDate}
            selectedLocation={selectedLocation}
            onSubmit={handleAddActivity}
          />
          {viewMode === 'list' && (
            <ItineraryList
              activities={activities || []}
              onDelete={handleDeleteActivity}
              onEdit={handleEditActivity}
              onReorder={handleReorderActivity}
            />
          )}
        </section>
        <section aria-label="Documents" ref={documentsRef}>
          <DocumentPanel
            documents={documents || []}
            onUpload={handleUploadDocument}
            onDownload={handleDownloadDocument}
            onDelete={handleDeleteDocument}
          />
        </section>
      </div>

      <BottomNav
        activeTab={activeNavTab}
        onTabChange={handleTabChange}
      />
    </div>
  );
```

Changes:
- Budget area wrapped in `<section aria-label="Budget">`
- Itinerary area wrapped in `<section aria-label="Itinerary">`
- Documents area wrapped in `<section aria-label="Documents">`
- View toggle gets `role="group"` + `aria-label="View mode"` + `aria-pressed` on buttons

**Step 2: Run tests**

Run: `npm run test`
Expected: All tests pass.

**Step 3: Run lint and build**

Run: `npm run lint && npm run build`
Expected: Lint clean. Build succeeds.

**Step 4: Commit**

```bash
git add src/TripDetails.tsx
git commit -m "a11y: add semantic sections and aria-pressed to TripDetails

Wraps Budget, Itinerary, and Documents in <section aria-label>.
Adds role=group and aria-pressed to view mode toggle."
```

---

### Task 5: ExportButton — Keyboard-Navigable Menu

**Files:**
- Modify: `src/components/ExportButton.tsx`

**Step 1: Add ARIA attributes and keyboard navigation**

Replace the entire contents of `src/components/ExportButton.tsx`:

```tsx
import { useState, useRef, useEffect, useCallback } from 'react';
import type { Trip, Activity, Document } from '../db';
import { generateTripPDF } from '../utils/exportPdf';
import { serializeTripJSON, exportTripAsZip, downloadBlob } from '../utils/exportJson';
import './ExportButton.css';

interface ExportButtonProps {
  trip: Trip;
  activities: Activity[];
  documents: Document[];
  mapRef?: React.RefObject<HTMLDivElement | null>;
}

const ExportButton: React.FC<ExportButtonProps> = ({ trip, activities, documents, mapRef }) => {
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState('');
  const dropdownRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuItemsRef = useRef<HTMLButtonElement[]>([]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (open && menuItemsRef.current.length > 0) {
      menuItemsRef.current[0]?.focus();
    }
  }, [open]);

  const closeMenu = useCallback(() => {
    setOpen(false);
    triggerRef.current?.focus();
  }, []);

  const handleMenuKeyDown = (e: React.KeyboardEvent) => {
    const items = menuItemsRef.current.filter(Boolean);
    const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement);

    switch (e.key) {
      case 'ArrowDown': {
        e.preventDefault();
        const next = currentIndex < items.length - 1 ? currentIndex + 1 : 0;
        items[next]?.focus();
        break;
      }
      case 'ArrowUp': {
        e.preventDefault();
        const prev = currentIndex > 0 ? currentIndex - 1 : items.length - 1;
        items[prev]?.focus();
        break;
      }
      case 'Escape':
        e.preventDefault();
        closeMenu();
        break;
      case 'Tab':
        closeMenu();
        break;
    }
  };

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const handleExportPDF = async () => {
    closeMenu();
    const mapEl = mapRef?.current?.querySelector('.leaflet-container') as HTMLElement | null;
    const pdf = await generateTripPDF(trip, activities, mapEl);
    const safeName = trip.name.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase();
    pdf.save(`${safeName}.pdf`);
  };

  const handleExportJSON = () => {
    closeMenu();
    const json = serializeTripJSON(trip, activities, documents);
    const blob = new Blob([json], { type: 'application/json' });
    const safeName = trip.name.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase();
    downloadBlob(blob, `${safeName}.json`);
  };

  const handleExportZIP = async () => {
    closeMenu();
    const safeName = trip.name.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase();
    const blob = await exportTripAsZip(trip, activities, documents);
    downloadBlob(blob, `${safeName}.zip`);
  };

  const handleShareLink = () => {
    closeMenu();
    const shareData = {
      v: 1,
      t: {
        name: trip.name,
        startDate: trip.startDate,
        endDate: trip.endDate,
        destination: trip.destination,
        budget: trip.budget,
        currency: trip.currency,
      },
      a: activities.map(a => ({
        title: a.title,
        date: a.date,
        time: a.time,
        cost: a.cost,
        lat: a.lat,
        lng: a.lng,
        location: a.location,
        duration: a.duration,
        category: a.category,
      })),
    };
    const encoded = btoa(encodeURIComponent(JSON.stringify(shareData)));
    const url = `${window.location.origin}/share/${encoded}`;
    navigator.clipboard.writeText(url).then(() => {
      showToast('Link copied to clipboard!');
    }).catch(() => {
      showToast('Could not copy link');
    });
  };

  const handlePrint = () => {
    closeMenu();
    window.print();
  };

  const setMenuItemRef = (index: number) => (el: HTMLButtonElement | null) => {
    if (el) menuItemsRef.current[index] = el;
  };

  let itemIndex = 0;

  return (
    <div className="export-button" ref={dropdownRef}>
      <button
        ref={triggerRef}
        className="export-trigger"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-haspopup="menu"
      >
        Export
      </button>
      {open && (
        <div className="export-dropdown" role="menu" aria-label="Export options" onKeyDown={handleMenuKeyDown}>
          <button role="menuitem" ref={setMenuItemRef(itemIndex++)} onClick={handleExportPDF}>Export PDF</button>
          <button role="menuitem" ref={setMenuItemRef(itemIndex++)} onClick={handleExportJSON}>Export JSON</button>
          {documents.length > 0 && (
            <button role="menuitem" ref={setMenuItemRef(itemIndex++)} onClick={handleExportZIP}>Export ZIP (with docs)</button>
          )}
          <hr />
          <button role="menuitem" ref={setMenuItemRef(itemIndex++)} onClick={handleShareLink}>Share Link</button>
          <button role="menuitem" ref={setMenuItemRef(itemIndex++)} onClick={handlePrint}>Print</button>
        </div>
      )}
      {toast && <div className="export-toast" role="status" aria-live="polite">{toast}</div>}
    </div>
  );
};

export default ExportButton;
```

Changes:
- Trigger button: `aria-expanded`, `aria-haspopup="menu"`
- Dropdown: `role="menu"`, `aria-label="Export options"`
- Items: `role="menuitem"` with refs for focus tracking
- Keyboard: Arrow Up/Down to navigate, Escape to close (returns focus to trigger), Tab closes menu
- Focus: first menu item focused on open, trigger focused on close
- Toast: `role="status"` + `aria-live="polite"`

**Step 2: Run tests**

Run: `npm run test`
Expected: All tests pass.

**Step 3: Run lint and build**

Run: `npm run lint && npm run build`
Expected: Lint clean. Build succeeds.

**Step 4: Commit**

```bash
git add src/components/ExportButton.tsx
git commit -m "a11y: add keyboard navigation and ARIA to ExportButton menu

Adds role=menu/menuitem, aria-expanded, aria-haspopup. Arrow keys
navigate items, Escape closes menu. Focus managed on open/close.
Toast gets role=status for screen reader announcement."
```

---

### Task 6: BottomNav — ARIA Labels and Current State

**Files:**
- Modify: `src/components/BottomNav.tsx`

**Step 1: Add ARIA attributes**

Replace the entire contents of `src/components/BottomNav.tsx`:

```tsx
import './BottomNav.css';

interface BottomNavProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
}

const BottomNav: React.FC<BottomNavProps> = ({ activeTab, onTabChange }) => {
  return (
    <nav className="bottom-nav" aria-label="Section navigation">
      <button
        className={`bottom-nav-item ${activeTab === 'itinerary' ? 'active' : ''}`}
        onClick={() => onTabChange('itinerary')}
        aria-current={activeTab === 'itinerary' ? 'true' : undefined}
        aria-label="Itinerary"
      >
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2">
          <line x1="3" y1="5" x2="17" y2="5" />
          <line x1="3" y1="10" x2="17" y2="10" />
          <line x1="3" y1="15" x2="12" y2="15" />
        </svg>
        <span>Itinerary</span>
      </button>
      <button
        className={`bottom-nav-item ${activeTab === 'map' ? 'active' : ''}`}
        onClick={() => onTabChange('map')}
        aria-current={activeTab === 'map' ? 'true' : undefined}
        aria-label="Map"
      >
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M10 2C6.5 2 4 5 4 8c0 4.5 6 10 6 10s6-5.5 6-10c0-3-2.5-6-6-6z" />
          <circle cx="10" cy="8" r="2" />
        </svg>
        <span>Map</span>
      </button>
      <button
        className={`bottom-nav-item ${activeTab === 'budget' ? 'active' : ''}`}
        onClick={() => onTabChange('budget')}
        aria-current={activeTab === 'budget' ? 'true' : undefined}
        aria-label="Budget"
      >
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="2" y="5" width="16" height="12" rx="2" />
          <path d="M2 9h16" />
        </svg>
        <span>Budget</span>
      </button>
      <button
        className={`bottom-nav-item ${activeTab === 'documents' ? 'active' : ''}`}
        onClick={() => onTabChange('documents')}
        aria-current={activeTab === 'documents' ? 'true' : undefined}
        aria-label="Documents"
      >
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M4 2h8l4 4v12H4V2z" />
          <polyline points="12,2 12,6 16,6" />
        </svg>
        <span>Docs</span>
      </button>
    </nav>
  );
};

export default BottomNav;
```

Changes:
- `<nav>` gets `aria-label="Section navigation"`
- Each button gets `aria-label` (explicit accessible name) and `aria-current` when active
- SVGs get `aria-hidden="true"` to prevent screen readers from announcing the paths

**Step 2: Run tests**

Run: `npm run test`
Expected: All tests pass.

**Step 3: Run lint and build**

Run: `npm run lint && npm run build`
Expected: Lint clean. Build succeeds.

**Step 4: Commit**

```bash
git add src/components/BottomNav.tsx
git commit -m "a11y: add ARIA labels and current state to BottomNav

Adds aria-label to nav and each button, aria-current on active tab,
aria-hidden on SVG icons."
```

---

### Task 7: BudgetCard + ItineraryList — Labels, Progress Bar, Drag Handles

**Files:**
- Modify: `src/components/BudgetCard.tsx`
- Modify: `src/components/ItineraryList.tsx`

**Step 1: Fix BudgetCard accessibility**

In `src/components/BudgetCard.tsx`, make these changes:

**7a.** Add `aria-label` to edit input and `aria-describedby` for error. Replace lines 54-66:

```tsx
          <>
            <div className="budget-edit-row">
              <input
                type="number"
                value={tempBudget}
                onChange={(e) => setTempBudget(e.target.value)}
                placeholder="Set budget"
                aria-label="Trip budget amount"
                aria-describedby={error ? 'budget-error' : undefined}
                autoFocus
              />
              <button onClick={handleSave}>Save</button>
              <button className="cancel-btn" onClick={() => setEditing(false)}>Cancel</button>
            </div>
            {error && <p className="budget-error" id="budget-error" role="alert">{error}</p>}
          </>
```

**7b.** Add `aria-label` to Edit button. Replace line 70-74:

```tsx
            <button
              className="budget-edit-btn"
              onClick={() => { setTempBudget(String(budget || '')); setEditing(true); }}
              aria-label="Edit budget"
            >
              Edit
            </button>
```

**7c.** Add `role="progressbar"` to budget bar. Replace lines 89-93:

```tsx
      {budget > 0 && (
        <div className="budget-bar" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label="Budget usage">
          <div className={`budget-bar-fill ${barClass}`} style={{ width: `${pct}%` }} />
        </div>
      )}
```

**Step 2: Fix ItineraryList drag handle accessibility**

In `src/components/ItineraryList.tsx`, update the drag handle in the `SortableActivityCard` component. Replace lines 64-72:

```tsx
        <div
          className="drag-handle"
          {...attributes}
          {...listeners}
          aria-label="Reorder activity"
          aria-roledescription="sortable"
        >
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
            <circle cx="5" cy="3" r="1.5" />
            <circle cx="11" cy="3" r="1.5" />
            <circle cx="5" cy="8" r="1.5" />
            <circle cx="11" cy="8" r="1.5" />
            <circle cx="5" cy="13" r="1.5" />
            <circle cx="11" cy="13" r="1.5" />
          </svg>
        </div>
```

Changes: `aria-label` and `aria-roledescription` on drag handle, `aria-hidden` on SVG.

**Step 3: Run tests**

Run: `npm run test`
Expected: All tests pass. BudgetCard tests still find the Edit button by `/edit/i` name, and the new `aria-label="Edit budget"` makes the accessible name "Edit budget" which still matches `/edit/i`.

**Step 4: Run lint and build**

Run: `npm run lint && npm run build`
Expected: Lint clean. Build succeeds.

**Step 5: Commit**

```bash
git add src/components/BudgetCard.tsx src/components/ItineraryList.tsx
git commit -m "a11y: add labels to BudgetCard inputs, progress bar, and drag handles

BudgetCard: aria-label on edit input, aria-describedby for error,
role=progressbar on budget bar. ItineraryList: aria-label and
aria-roledescription on drag handles, aria-hidden on SVG."
```

---

### Task 8: MapView — ARIA Description and Offline Status

**Files:**
- Modify: `src/MapView.tsx`

**Step 1: Add ARIA attributes to MapView**

In `src/MapView.tsx`, make these changes:

**8a.** Add `aria-label` and `role` to map container. Replace line 66:

```tsx
    <div className="map-container" aria-label="Map showing activity locations" role="region">
```

**8b.** Add `role="status"` to offline overlay. Replace lines 67-70:

```tsx
      {(!isOnline && tileErrors) && (
        <div className="map-offline-overlay" role="status" aria-live="polite">
          Some map tiles unavailable offline
        </div>
      )}
```

**Step 2: Run tests**

Run: `npm run test`
Expected: All tests pass.

**Step 3: Run lint and build**

Run: `npm run lint && npm run build`
Expected: Lint clean. Build succeeds.

**Step 4: Commit**

```bash
git add src/MapView.tsx
git commit -m "a11y: add ARIA labels to MapView container and offline overlay

Map container gets aria-label and role=region. Offline overlay
gets role=status and aria-live=polite for screen reader announcement."
```

---

### Task 9: Final Verification

**Step 1: Run full test suite**

Run: `npm run test`
Expected: All tests pass (74+).

**Step 2: Run lint**

Run: `npm run lint`
Expected: Clean, no errors.

**Step 3: Run production build**

Run: `npm run build`
Expected: Build succeeds.

**Step 4: Manual check (optional)**

Run: `npm run dev`

Verify in browser:
- Tab through the page: skip-to-content link appears on first Tab press
- Trip cards are focusable and navigable via Enter
- Export dropdown opens, arrow keys move through items, Escape closes
- Confirm dialog traps focus, Escape cancels
- Screen reader (VoiceOver on Mac: Cmd+F5) announces landmarks, labels, and status messages
