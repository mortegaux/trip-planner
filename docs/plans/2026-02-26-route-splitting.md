# Route-Level Code Splitting Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Split each route into its own chunk using React.lazy + Suspense so the main bundle drops below 500 KB.

**Architecture:** Replace static imports of TripDashboard, TripDetails, and ShareImport in App.tsx with `React.lazy(() => import(...))`. Wrap Routes in Suspense. Update smoke tests to handle async component loading.

**Tech Stack:** React.lazy, React.Suspense (built-in, no new deps)

---

### Task 1: Convert App.tsx to lazy routes

**Files:**
- Modify: `src/App.tsx`

**Step 1: Replace static imports with lazy imports**

Replace lines 1-4 of `src/App.tsx`:

```tsx
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import TripDashboard from './TripDashboard'
import TripDetails from './TripDetails'
import ShareImport from './components/ShareImport'
```

With:

```tsx
import { lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route } from 'react-router-dom'

const TripDashboard = lazy(() => import('./TripDashboard'))
const TripDetails = lazy(() => import('./TripDetails'))
const ShareImport = lazy(() => import('./components/ShareImport'))
```

**Step 2: Wrap Routes in Suspense**

In the `AppRoutes` function, wrap the `<Routes>` block with `<Suspense>`:

```tsx
<Suspense fallback={<div className="loading">Loading...</div>}>
  <Routes>
    <Route path="/" element={<TripDashboard />} />
    <Route path="/trip/:id" element={<TripDetails />} />
    <Route path="/share/:data" element={<ShareImport />} />
  </Routes>
</Suspense>
```

**Step 3: Add minimal loading CSS**

Add to `src/App.css` at the end:

```css
.loading {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 200px;
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}
```

**Step 4: Run lint and build**

Run: `npm run lint && npm run build`
Expected: Lint clean. Build succeeds. Build output should show multiple new chunks (TripDashboard, TripDetails, ShareImport separated out).

**Step 5: Commit**

```bash
git add src/App.tsx src/App.css
git commit -m "perf: add route-level code splitting with React.lazy + Suspense

Splits TripDashboard, TripDetails, and ShareImport into separate
chunks. Main bundle no longer includes Leaflet, dnd-kit, or export utils."
```

---

### Task 2: Fix smoke tests for async lazy loading

**Files:**
- Modify: `src/__tests__/smoke.test.tsx`

**Context:** `React.lazy` components load asynchronously. The existing smoke tests render `AppRoutes` and immediately query for text. With lazy loading, the component hasn't resolved yet at query time. Fix by using `waitFor` or `findByText` (which waits).

**Step 1: Update smoke tests**

Replace the entire file `src/__tests__/smoke.test.tsx` with:

```tsx
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '../context/ThemeContext';
import { AppRoutes } from '../App';

describe('App', () => {
  it('renders the dashboard heading', async () => {
    render(
      <ThemeProvider>
        <MemoryRouter initialEntries={['/']}>
          <AppRoutes />
        </MemoryRouter>
      </ThemeProvider>
    );
    expect(await screen.findByText('My Adventures')).toBeInTheDocument();
  });
});

describe('TripDetails', () => {
  it('shows trip not found for invalid id', async () => {
    render(
      <ThemeProvider>
        <MemoryRouter initialEntries={['/trip/99999']}>
          <AppRoutes />
        </MemoryRouter>
      </ThemeProvider>
    );
    expect(await screen.findByText('Trip not found')).toBeInTheDocument();
  });
});
```

Changes: both `it` callbacks are now `async`, and `getByText` is replaced with `await screen.findByText` which waits for the lazy component to load.

**Step 2: Run tests**

Run: `npm run test`
Expected: All 74 tests pass.

**Step 3: Run full verification**

Run: `npm run test && npm run lint && npm run build`
Expected: 74 tests pass. Lint clean. Build succeeds.

**Step 4: Commit**

```bash
git add src/__tests__/smoke.test.tsx
git commit -m "test: update smoke tests for React.lazy async loading

Use findByText (async) instead of getByText since route components
now load asynchronously via React.lazy."
```

---

### Task 3: Verify bundle size improvement

**Step 1: Run production build**

Run: `npm run build`

Check the output. Before route splitting:
```
dist/assets/index-*.js   566.92 kB │ gzip: 178.03 kB
```

After: The main chunk should be significantly smaller, with separate chunks for each route.

**Step 2: Run full verification**

Run: `npm run test && npm run lint && npm run build`
Expected: 74 tests pass. Lint clean. Build succeeds.
