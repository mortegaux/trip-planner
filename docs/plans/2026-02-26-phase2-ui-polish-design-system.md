# Phase 2: UI Polish & Design System — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Full visual redesign with a comprehensive design token system, manual light/dark/system theme toggle, component restyling, animations/micro-interactions, and responsive refinement.

**Architecture:** Replace the current 6-variable CSS custom property system with a full design token layer (`src/tokens.css`) covering colors, spacing, typography, shadows, radii, and transitions. Add a `ThemeProvider` React context that manages light/dark/system preference with localStorage persistence, applying a `data-theme` attribute to `<html>`. Restyle every component against the new tokens. Add CSS animations for dialogs, lists, cards, and the budget bar. Remove all inline styles and hardcoded color values.

**Tech Stack:** Pure CSS custom properties (no CSS-in-JS, no Tailwind). React context for theme state. CSS `@keyframes` and `transition` for animations. No new npm dependencies.

---

### Task 1: Clean Up Boilerplate & Remove Inline Styles Inventory

**Files:**
- Modify: `src/App.css`
- Modify: `src/index.css`

**Step 1: Remove Vite boilerplate from App.css**

Replace the entire contents of `src/App.css` with:

```css
.App {
  min-height: 100vh;
}
```

The current file contains unused `.logo`, `.logo-spin`, `.card`, and `.read-the-docs` classes from the Vite template.

**Step 2: Verify the build still works**

Run: `npm run build`
Expected: Clean build, no errors.

**Step 3: Commit**

```bash
git add src/App.css
git commit -m "chore: remove Vite boilerplate from App.css"
```

---

### Task 2: Design Tokens — Comprehensive CSS Custom Properties

**Files:**
- Create: `src/tokens.css`
- Modify: `src/index.css`
- Modify: `src/main.tsx`

**Step 1: Create `src/tokens.css`**

This file defines the full design token system. Light mode is the default; dark mode tokens are defined under `[data-theme="dark"]` and also under `@media (prefers-color-scheme: dark)` for the system-default case.

```css
/*
 * Design Tokens
 * All visual properties flow from these tokens.
 * Components should ONLY reference var(--token-name), never raw values.
 */

:root {
  /* ---- Color Palette (Light) ---- */
  --color-bg:            #f8fafc;
  --color-bg-elevated:   #ffffff;
  --color-surface:       #ffffff;
  --color-surface-hover: #f1f5f9;
  --color-border:        #e2e8f0;
  --color-border-strong: #cbd5e1;

  --color-text:          #0f172a;
  --color-text-secondary:#475569;
  --color-text-muted:    #94a3b8;

  --color-primary:       #3b82f6;
  --color-primary-hover: #2563eb;
  --color-primary-light: #dbeafe;
  --color-primary-text:  #ffffff;

  --color-success:       #10b981;
  --color-success-light: #d1fae5;
  --color-warning:       #f59e0b;
  --color-warning-light: #fef3c7;
  --color-danger:        #ef4444;
  --color-danger-hover:  #dc2626;
  --color-danger-light:  #fee2e2;

  --color-overlay:       rgba(0, 0, 0, 0.4);

  /* ---- Typography ---- */
  --font-family:         'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  --font-mono:           'SF Mono', SFMono-Regular, Consolas, 'Liberation Mono', Menlo, monospace;

  --text-xs:   0.75rem;    /* 12px */
  --text-sm:   0.875rem;   /* 14px */
  --text-base: 1rem;       /* 16px */
  --text-lg:   1.125rem;   /* 18px */
  --text-xl:   1.25rem;    /* 20px */
  --text-2xl:  1.5rem;     /* 24px */
  --text-3xl:  1.875rem;   /* 30px */

  --leading-tight:  1.25;
  --leading-normal: 1.5;
  --leading-relaxed:1.625;

  --font-normal:    400;
  --font-medium:    500;
  --font-semibold:  600;
  --font-bold:      700;

  /* ---- Spacing (4px base grid) ---- */
  --space-1:  0.25rem;   /* 4px  */
  --space-2:  0.5rem;    /* 8px  */
  --space-3:  0.75rem;   /* 12px */
  --space-4:  1rem;      /* 16px */
  --space-5:  1.25rem;   /* 20px */
  --space-6:  1.5rem;    /* 24px */
  --space-8:  2rem;      /* 32px */
  --space-10: 2.5rem;    /* 40px */
  --space-12: 3rem;      /* 48px */
  --space-16: 4rem;      /* 64px */

  /* ---- Border Radius ---- */
  --radius-sm:   6px;
  --radius-md:   8px;
  --radius-lg:   12px;
  --radius-xl:   16px;
  --radius-full: 9999px;

  /* ---- Shadows ---- */
  --shadow-sm:   0 1px 2px rgba(0, 0, 0, 0.05);
  --shadow-md:   0 4px 6px -1px rgba(0, 0, 0, 0.07), 0 2px 4px -2px rgba(0, 0, 0, 0.05);
  --shadow-lg:   0 10px 15px -3px rgba(0, 0, 0, 0.08), 0 4px 6px -4px rgba(0, 0, 0, 0.04);
  --shadow-xl:   0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.04);

  /* ---- Transitions ---- */
  --transition-fast:   150ms ease;
  --transition-normal: 200ms ease;
  --transition-slow:   300ms ease;

  /* ---- Layout ---- */
  --max-width:       1024px;
  --header-height:   auto;
}

/* ---- Dark Theme ---- */
[data-theme="dark"] {
  --color-bg:            #0c0f1a;
  --color-bg-elevated:   #141827;
  --color-surface:       #1a1f35;
  --color-surface-hover: #242a45;
  --color-border:        #2a3050;
  --color-border-strong: #3b4268;

  --color-text:          #e8ecf4;
  --color-text-secondary:#9ba3b8;
  --color-text-muted:    #636d84;

  --color-primary:       #60a5fa;
  --color-primary-hover: #93c5fd;
  --color-primary-light: #1e3a5f;
  --color-primary-text:  #0c0f1a;

  --color-success:       #34d399;
  --color-success-light: #064e3b;
  --color-warning:       #fbbf24;
  --color-warning-light: #78350f;
  --color-danger:        #f87171;
  --color-danger-hover:  #fca5a5;
  --color-danger-light:  #7f1d1d;

  --color-overlay:       rgba(0, 0, 0, 0.6);

  --shadow-sm:   0 1px 2px rgba(0, 0, 0, 0.2);
  --shadow-md:   0 4px 6px -1px rgba(0, 0, 0, 0.3), 0 2px 4px -2px rgba(0, 0, 0, 0.2);
  --shadow-lg:   0 10px 15px -3px rgba(0, 0, 0, 0.3), 0 4px 6px -4px rgba(0, 0, 0, 0.2);
  --shadow-xl:   0 20px 25px -5px rgba(0, 0, 0, 0.4), 0 8px 10px -6px rgba(0, 0, 0, 0.3);
}

/* System preference fallback (when data-theme="system" or not set) */
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]):not([data-theme="dark"]) {
    --color-bg:            #0c0f1a;
    --color-bg-elevated:   #141827;
    --color-surface:       #1a1f35;
    --color-surface-hover: #242a45;
    --color-border:        #2a3050;
    --color-border-strong: #3b4268;

    --color-text:          #e8ecf4;
    --color-text-secondary:#9ba3b8;
    --color-text-muted:    #636d84;

    --color-primary:       #60a5fa;
    --color-primary-hover: #93c5fd;
    --color-primary-light: #1e3a5f;
    --color-primary-text:  #0c0f1a;

    --color-success:       #34d399;
    --color-success-light: #064e3b;
    --color-warning:       #fbbf24;
    --color-warning-light: #78350f;
    --color-danger:        #f87171;
    --color-danger-hover:  #fca5a5;
    --color-danger-light:  #7f1d1d;

    --color-overlay:       rgba(0, 0, 0, 0.6);

    --shadow-sm:   0 1px 2px rgba(0, 0, 0, 0.2);
    --shadow-md:   0 4px 6px -1px rgba(0, 0, 0, 0.3), 0 2px 4px -2px rgba(0, 0, 0, 0.2);
    --shadow-lg:   0 10px 15px -3px rgba(0, 0, 0, 0.3), 0 4px 6px -4px rgba(0, 0, 0, 0.2);
    --shadow-xl:   0 20px 25px -5px rgba(0, 0, 0, 0.4), 0 8px 10px -6px rgba(0, 0, 0, 0.3);
  }
}
```

**Step 2: Rewrite `src/index.css` to use the new tokens**

Replace the entire contents of `src/index.css`:

```css
@import './tokens.css';

*,
*::before,
*::after {
  box-sizing: border-box;
}

:root {
  font-family: var(--font-family);
  line-height: var(--leading-normal);
  font-weight: var(--font-normal);
  color: var(--color-text);
  background-color: var(--color-bg);

  font-synthesis: none;
  text-rendering: optimizeLegibility;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}

body {
  margin: 0;
  min-width: 320px;
  min-height: 100vh;
}

#root {
  width: 100%;
}

h1, h2, h3, h4 {
  margin-top: 0;
  line-height: var(--leading-tight);
}

h1 { font-size: var(--text-3xl); font-weight: var(--font-bold); }
h2 { font-size: var(--text-xl);  font-weight: var(--font-semibold); }
h3 { font-size: var(--text-lg);  font-weight: var(--font-semibold); }

a {
  color: var(--color-primary);
  text-decoration: none;
}

/* ---- Base Button Styles ---- */
button {
  border-radius: var(--radius-md);
  border: 1px solid transparent;
  padding: var(--space-2) var(--space-4);
  font-size: var(--text-sm);
  font-weight: var(--font-semibold);
  font-family: inherit;
  background-color: var(--color-primary);
  color: var(--color-primary-text);
  cursor: pointer;
  transition: background-color var(--transition-fast),
              box-shadow var(--transition-fast),
              transform var(--transition-fast);
  line-height: var(--leading-normal);
}

button:hover {
  background-color: var(--color-primary-hover);
}

button:active {
  transform: scale(0.97);
}

button:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}

/* ---- Base Input/Select Styles ---- */
input, select, textarea {
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border);
  padding: var(--space-2) var(--space-3);
  font-size: var(--text-sm);
  font-family: inherit;
  background-color: var(--color-surface);
  color: var(--color-text);
  transition: border-color var(--transition-fast),
              box-shadow var(--transition-fast);
  line-height: var(--leading-normal);
}

input:focus, select:focus, textarea:focus {
  outline: none;
  border-color: var(--color-primary);
  box-shadow: 0 0 0 3px var(--color-primary-light);
}

/* ---- Utility Classes ---- */
.text-muted { color: var(--color-text-muted); }
.text-secondary { color: var(--color-text-secondary); }
.text-danger { color: var(--color-danger); }
.text-success { color: var(--color-success); }
```

**Step 3: Update `src/main.tsx` — import order**

No change needed. `main.tsx` already imports `./index.css` which now imports `tokens.css`.

**Step 4: Verify the build works**

Run: `npm run build`
Expected: Clean build. The app will look broken at this point because component CSS still references old variable names (e.g. `--bg-color`, `--card-bg`). That's expected — components will be restyled in Tasks 5–10.

**Step 5: Commit**

```bash
git add src/tokens.css src/index.css
git commit -m "feat: add comprehensive design token system"
```

---

### Task 3: Theme Provider & Toggle Component

**Files:**
- Create: `src/context/ThemeContext.tsx`
- Create: `src/components/ThemeToggle.tsx`
- Create: `src/components/ThemeToggle.css`
- Modify: `src/main.tsx`
- Modify: `src/App.tsx`
- Create: `src/__tests__/ThemeToggle.test.tsx`

**Step 1: Write the failing test for ThemeProvider and ThemeToggle**

Create `src/__tests__/ThemeToggle.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '../context/ThemeContext';
import ThemeToggle from '../components/ThemeToggle';

function renderToggle() {
  return render(
    <ThemeProvider>
      <ThemeToggle />
    </ThemeProvider>
  );
}

describe('ThemeToggle', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
  });

  it('renders three theme options', () => {
    renderToggle();
    expect(screen.getByRole('button', { name: /light/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /dark/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /system/i })).toBeInTheDocument();
  });

  it('defaults to system theme', () => {
    renderToggle();
    expect(screen.getByRole('button', { name: /system/i })).toHaveClass('active');
  });

  it('switches to dark theme on click', async () => {
    renderToggle();
    await userEvent.click(screen.getByRole('button', { name: /dark/i }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(screen.getByRole('button', { name: /dark/i })).toHaveClass('active');
  });

  it('switches to light theme on click', async () => {
    renderToggle();
    await userEvent.click(screen.getByRole('button', { name: /light/i }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });

  it('persists theme to localStorage', async () => {
    renderToggle();
    await userEvent.click(screen.getByRole('button', { name: /dark/i }));
    expect(localStorage.getItem('theme')).toBe('dark');
  });

  it('reads persisted theme on mount', () => {
    localStorage.setItem('theme', 'light');
    renderToggle();
    expect(screen.getByRole('button', { name: /light/i })).toHaveClass('active');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });
});
```

**Step 2: Run the test to verify it fails**

Run: `npx vitest run src/__tests__/ThemeToggle.test.tsx`
Expected: FAIL — modules don't exist yet.

**Step 3: Create `src/context/ThemeContext.tsx`**

```tsx
import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';

type Theme = 'light' | 'dark' | 'system';

interface ThemeContextValue {
  theme: Theme;
  setTheme: (theme: Theme) => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(() => {
    const stored = localStorage.getItem('theme');
    return (stored === 'light' || stored === 'dark' || stored === 'system') ? stored : 'system';
  });

  const setTheme = (newTheme: Theme) => {
    setThemeState(newTheme);
    localStorage.setItem('theme', newTheme);
  };

  useEffect(() => {
    if (theme === 'system') {
      document.documentElement.removeAttribute('data-theme');
    } else {
      document.documentElement.setAttribute('data-theme', theme);
    }
  }, [theme]);

  return (
    <ThemeContext.Provider value={{ theme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used within ThemeProvider');
  return context;
}
```

**Step 4: Create `src/components/ThemeToggle.tsx`**

```tsx
import { useTheme } from '../context/ThemeContext';
import './ThemeToggle.css';

const ThemeToggle: React.FC = () => {
  const { theme, setTheme } = useTheme();

  return (
    <div className="theme-toggle" role="group" aria-label="Theme selector">
      <button
        className={`theme-toggle-btn ${theme === 'light' ? 'active' : ''}`}
        onClick={() => setTheme('light')}
        aria-label="Light theme"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="5" />
          <line x1="12" y1="1" x2="12" y2="3" />
          <line x1="12" y1="21" x2="12" y2="23" />
          <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
          <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
          <line x1="1" y1="12" x2="3" y2="12" />
          <line x1="21" y1="12" x2="23" y2="12" />
          <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
          <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
        </svg>
        Light
      </button>
      <button
        className={`theme-toggle-btn ${theme === 'dark' ? 'active' : ''}`}
        onClick={() => setTheme('dark')}
        aria-label="Dark theme"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
        </svg>
        Dark
      </button>
      <button
        className={`theme-toggle-btn ${theme === 'system' ? 'active' : ''}`}
        onClick={() => setTheme('system')}
        aria-label="System theme"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
          <line x1="8" y1="21" x2="16" y2="21" />
          <line x1="12" y1="17" x2="12" y2="21" />
        </svg>
        System
      </button>
    </div>
  );
};

export default ThemeToggle;
```

**Step 5: Create `src/components/ThemeToggle.css`**

```css
.theme-toggle {
  display: flex;
  gap: var(--space-1);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  padding: var(--space-1);
}

.theme-toggle-btn {
  display: flex;
  align-items: center;
  gap: var(--space-1);
  padding: var(--space-1) var(--space-3);
  font-size: var(--text-xs);
  font-weight: var(--font-medium);
  background: transparent;
  color: var(--color-text-muted);
  border: none;
  border-radius: var(--radius-md);
  transition: background-color var(--transition-fast),
              color var(--transition-fast);
  cursor: pointer;
}

.theme-toggle-btn:hover {
  color: var(--color-text);
  background: var(--color-surface-hover);
}

.theme-toggle-btn.active {
  background: var(--color-primary);
  color: var(--color-primary-text);
}

.theme-toggle-btn:active {
  transform: none;
}
```

**Step 6: Wire ThemeProvider into `src/main.tsx`**

Update `src/main.tsx`:

```tsx
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ThemeProvider } from './context/ThemeContext'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <App />
    </ThemeProvider>
  </StrictMode>,
)
```

**Step 7: Add ThemeToggle to `src/App.tsx`**

Update `src/App.tsx`:

```tsx
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import TripDashboard from './TripDashboard'
import TripDetails from './TripDetails'
import ThemeToggle from './components/ThemeToggle'
import './App.css'

export function AppRoutes() {
  return (
    <div className="App">
      <div className="app-topbar">
        <ThemeToggle />
      </div>
      <Routes>
        <Route path="/" element={<TripDashboard />} />
        <Route path="/trip/:id" element={<TripDetails />} />
      </Routes>
    </div>
  )
}

function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  )
}

export default App
```

**Step 8: Add topbar styles to `src/App.css`**

Replace `src/App.css`:

```css
.App {
  min-height: 100vh;
}

.app-topbar {
  display: flex;
  justify-content: flex-end;
  padding: var(--space-3) var(--space-6);
}
```

**Step 9: Run tests**

Run: `npx vitest run src/__tests__/ThemeToggle.test.tsx`
Expected: All 6 tests pass.

**Step 10: Run full test suite and build**

Run: `npm run test && npm run build`
Expected: All tests pass. Build succeeds.

**Step 11: Commit**

```bash
git add src/context/ThemeContext.tsx src/components/ThemeToggle.tsx src/components/ThemeToggle.css src/__tests__/ThemeToggle.test.tsx src/main.tsx src/App.tsx src/App.css
git commit -m "feat: add theme toggle with light/dark/system modes and localStorage persistence"
```

---

### Task 4: Restyle TripDashboard — Header, Cards, Form, Empty State

**Files:**
- Modify: `src/TripDashboard.tsx`
- Modify: `src/TripDashboard.css`

**Step 1: Rewrite `src/TripDashboard.css` against new tokens**

```css
.dashboard-container {
  padding: var(--space-6) var(--space-8);
  max-width: var(--max-width);
  margin: 0 auto;
}

.dashboard-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: var(--space-8);
}

.dashboard-header h1 {
  font-size: var(--text-3xl);
  font-weight: var(--font-bold);
  color: var(--color-text);
  margin: 0;
}

/* ---- New Trip Form ---- */
.add-trip-form {
  background-color: var(--color-surface);
  padding: var(--space-6);
  border-radius: var(--radius-lg);
  border: 1px solid var(--color-border);
  margin-bottom: var(--space-8);
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  box-shadow: var(--shadow-sm);
}

.form-row {
  display: flex;
  gap: var(--space-4);
  flex-wrap: wrap;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  flex: 1;
  min-width: 200px;
}

.form-group label {
  font-size: var(--text-xs);
  font-weight: var(--font-semibold);
  color: var(--color-text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.form-error {
  color: var(--color-danger);
  font-size: var(--text-sm);
  margin: 0;
}

/* ---- Trip Grid ---- */
.trip-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: var(--space-4);
}

/* ---- Trip Card ---- */
.trip-card {
  background-color: var(--color-surface);
  padding: var(--space-5);
  border-radius: var(--radius-lg);
  border: 1px solid var(--color-border);
  transition: transform var(--transition-normal),
              box-shadow var(--transition-normal),
              border-color var(--transition-normal);
  cursor: pointer;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}

.trip-card:hover {
  transform: translateY(-3px);
  box-shadow: var(--shadow-lg);
  border-color: var(--color-primary);
}

.trip-card h3 {
  margin: 0 0 var(--space-1) 0;
  color: var(--color-text);
  font-size: var(--text-lg);
}

.trip-dates {
  font-size: var(--text-sm);
  color: var(--color-text-muted);
  margin: 0;
}

/* ---- Empty State ---- */
.empty-state {
  text-align: center;
  padding: var(--space-16) var(--space-8);
  background-color: var(--color-surface);
  border-radius: var(--radius-lg);
  border: 2px dashed var(--color-border);
  color: var(--color-text-muted);
  grid-column: 1 / -1;
}

.empty-state p {
  margin: 0;
  font-size: var(--text-lg);
}

/* ---- Delete Button (on trip card) ---- */
.trip-delete-btn {
  align-self: flex-end;
  padding: var(--space-1) var(--space-3);
  font-size: var(--text-xs);
  background: transparent;
  border: 1px solid var(--color-border);
  color: var(--color-text-muted);
  margin-top: var(--space-3);
  transition: background-color var(--transition-fast),
              color var(--transition-fast),
              border-color var(--transition-fast);
}

.trip-delete-btn:hover {
  background: var(--color-danger);
  color: white;
  border-color: var(--color-danger);
}

/* ---- Submit Button Variant ---- */
.btn-submit {
  width: fit-content;
}

@media (max-width: 600px) {
  .dashboard-container {
    padding: var(--space-4);
  }

  .dashboard-header {
    flex-direction: column;
    align-items: stretch;
    gap: var(--space-3);
  }

  .dashboard-header h1 {
    font-size: var(--text-2xl);
  }

  .trip-grid {
    grid-template-columns: 1fr;
  }
}
```

**Step 2: Update `src/TripDashboard.tsx` — remove inline styles, use CSS classes**

Replace the inline `style` attributes:
- Line 91: `style={{ color: '#ef4444', margin: 0 }}` → use `className="form-error"` instead
- Line 92: `style={{ width: 'fit-content' }}` → use `className="btn-submit"` instead

Updated JSX for the validation error (around line 91):
```tsx
{validationError && <p className="form-error">{validationError}</p>}
```

Updated JSX for the submit button (around line 92):
```tsx
<button type="submit" className="btn-submit">Create Trip</button>
```

**Step 3: Run full test suite and build**

Run: `npm run test && npm run build`
Expected: All tests pass. Build succeeds.

**Step 4: Commit**

```bash
git add src/TripDashboard.tsx src/TripDashboard.css
git commit -m "style: restyle TripDashboard with design tokens"
```

---

### Task 5: Restyle BudgetCard

**Files:**
- Modify: `src/components/BudgetCard.tsx`
- Modify: `src/components/BudgetCard.css`

**Step 1: Rewrite `src/components/BudgetCard.css`**

```css
.budget-card {
  display: flex;
  flex-direction: row;
  justify-content: space-between;
  align-items: center;
  margin-bottom: var(--space-6);
  cursor: default;
  box-shadow: var(--shadow-sm);
}

.budget-card:hover {
  transform: none;
  box-shadow: var(--shadow-sm);
  border-color: var(--color-border);
}

.budget-section {
  flex: 1;
}

.budget-section--center {
  text-align: center;
  border-left: 1px solid var(--color-border);
  border-right: 1px solid var(--color-border);
  padding: 0 var(--space-4);
}

.budget-section--right {
  text-align: right;
}

.budget-label {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
  text-transform: uppercase;
  font-weight: var(--font-bold);
  letter-spacing: 0.05em;
}

.budget-value {
  margin: var(--space-1) 0;
  font-size: var(--text-2xl);
}

.budget-value--primary {
  color: var(--color-primary);
}

.budget-value--positive {
  color: var(--color-success);
}

.budget-value--negative {
  color: var(--color-danger);
}

.budget-edit-row {
  display: flex;
  gap: var(--space-2);
  margin-top: var(--space-2);
}

.budget-edit-row input {
  max-width: 120px;
}

.budget-edit-btn {
  margin-left: var(--space-3);
  padding: var(--space-1) var(--space-2);
  font-size: var(--text-xs);
  background: transparent;
  border: 1px solid var(--color-border);
  color: var(--color-text-secondary);
}

.budget-edit-btn:hover {
  background: var(--color-surface-hover);
  border-color: var(--color-border-strong);
}

.cancel-btn {
  background: var(--color-surface-hover);
  color: var(--color-text);
  border: 1px solid var(--color-border);
}

.cancel-btn:hover {
  background: var(--color-border);
}

.budget-error {
  color: var(--color-danger);
  margin: var(--space-1) 0 0;
  font-size: var(--text-xs);
}

.budget-bar {
  width: 100%;
  height: 6px;
  background: var(--color-border);
  border-radius: var(--radius-full);
  margin-top: var(--space-3);
  overflow: hidden;
}

.budget-bar-fill {
  height: 100%;
  border-radius: var(--radius-full);
  transition: width var(--transition-slow);
}

.budget-bar-fill--ok {
  background: var(--color-success);
}

.budget-bar-fill--warn {
  background: var(--color-warning);
}

.budget-bar-fill--over {
  background: var(--color-danger);
}

@media (max-width: 600px) {
  .budget-card {
    flex-direction: column;
    gap: var(--space-4);
  }

  .budget-section--center {
    border-left: none;
    border-right: none;
    border-top: 1px solid var(--color-border);
    border-bottom: 1px solid var(--color-border);
    padding: var(--space-3) 0;
    text-align: left;
  }

  .budget-section--right {
    text-align: left;
  }
}
```

**Step 2: Update `src/components/BudgetCard.tsx` — remove inline styles, add budget progress bar**

Replace the entire component:

```tsx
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
  const pct = budget > 0 ? Math.min((totalSpent / budget) * 100, 100) : 0;
  const barClass = pct >= 100 ? 'budget-bar-fill--over' : pct >= 75 ? 'budget-bar-fill--warn' : 'budget-bar-fill--ok';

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
            {error && <p className="budget-error">{error}</p>}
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
      {budget > 0 && (
        <div className="budget-bar">
          <div className={`budget-bar-fill ${barClass}`} style={{ width: `${pct}%` }} />
        </div>
      )}
    </div>
  );
};

export default BudgetCard;
```

Note: The budget bar uses a single inline `style={{ width }}` because the percentage is dynamic. This is the one acceptable inline style.

**Step 3: Run tests and build**

Run: `npm run test && npm run build`
Expected: All tests pass. Build succeeds.

**Step 4: Commit**

```bash
git add src/components/BudgetCard.tsx src/components/BudgetCard.css
git commit -m "style: restyle BudgetCard with design tokens and animated progress bar"
```

---

### Task 6: Restyle ActivityForm, ItineraryList, DocumentPanel

**Files:**
- Modify: `src/components/ActivityForm.tsx`
- Modify: `src/components/ActivityForm.css`
- Modify: `src/components/ItineraryList.tsx`
- Modify: `src/components/ItineraryList.css`
- Modify: `src/components/DocumentPanel.tsx`
- Modify: `src/components/DocumentPanel.css`

**Step 1: Rewrite `src/components/ActivityForm.css`**

```css
.activity-form {
  padding: var(--space-5);
}

.location-indicator {
  font-size: var(--text-xs);
  color: var(--color-primary);
  margin: 0;
  font-weight: var(--font-medium);
}

.btn-submit {
  width: fit-content;
}
```

**Step 2: Update `src/components/ActivityForm.tsx` — remove inline style**

Change the submit button (line 70) from:
```tsx
<button type="submit" style={{ width: 'fit-content' }}>Add to Itinerary</button>
```
to:
```tsx
<button type="submit" className="btn-submit">Add to Itinerary</button>
```

**Step 3: Rewrite `src/components/ItineraryList.css`**

```css
.itinerary-day {
  margin-bottom: var(--space-6);
}

.itinerary-day-header {
  border-bottom: 2px solid var(--color-primary);
  padding-bottom: var(--space-2);
  color: var(--color-text);
  font-size: var(--text-base);
}

.activity-item {
  padding: var(--space-3) var(--space-4);
  margin-bottom: var(--space-2);
  cursor: default;
  animation: slideIn var(--transition-normal);
}

.activity-item:hover {
  transform: none;
  box-shadow: var(--shadow-sm);
}

.activity-item-content {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--space-3);
}

.activity-item-info {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}

.activity-cost {
  font-weight: var(--font-semibold);
  color: var(--color-text);
}

.activity-time {
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}

.activity-location {
  font-size: var(--text-xs);
  display: block;
  color: var(--color-text-muted);
}

.activity-actions {
  display: flex;
  gap: var(--space-1);
}

.activity-actions button {
  padding: var(--space-1) var(--space-2);
  font-size: var(--text-xs);
  background: transparent;
  border: 1px solid var(--color-border);
  color: var(--color-text-secondary);
}

.activity-actions button:hover {
  background: var(--color-surface-hover);
  border-color: var(--color-border-strong);
}

.activity-actions .delete-btn:hover {
  background: var(--color-danger);
  color: white;
  border-color: var(--color-danger);
}

.empty-activities {
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}

@keyframes slideIn {
  from {
    opacity: 0;
    transform: translateY(-8px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@media (max-width: 600px) {
  .activity-item-content {
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-2);
  }

  .activity-item-info {
    width: 100%;
    justify-content: space-between;
  }
}
```

**Step 4: Update `src/components/ItineraryList.tsx` — remove inline style**

Change the empty state (line 16) from:
```tsx
return <p style={{ opacity: 0.6 }}>No activities planned yet.</p>;
```
to:
```tsx
return <p className="empty-activities">No activities planned yet.</p>;
```

**Step 5: Rewrite `src/components/DocumentPanel.css`**

```css
.document-list {
  margin-top: var(--space-4);
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.document-item {
  padding: var(--space-3) var(--space-4);
  display: flex;
  justify-content: space-between;
  align-items: center;
  cursor: default;
  animation: slideIn var(--transition-normal);
}

.document-item:hover {
  transform: none;
  box-shadow: var(--shadow-sm);
}

.document-category {
  font-size: var(--text-xs);
  text-transform: uppercase;
  font-weight: var(--font-bold);
  display: block;
  color: var(--color-primary);
  letter-spacing: 0.05em;
}

.document-name {
  font-size: var(--text-sm);
  color: var(--color-text);
}

.document-actions {
  display: flex;
  gap: var(--space-2);
}

.document-actions button {
  padding: var(--space-1) var(--space-3);
  font-size: var(--text-xs);
}

.document-actions .delete-btn {
  background: transparent;
  border: 1px solid var(--color-border);
  color: var(--color-text-secondary);
}

.document-actions .delete-btn:hover {
  background: var(--color-danger);
  color: white;
  border-color: var(--color-danger);
}

.upload-form {
  padding: var(--space-5);
}

.upload-form select {
  border-radius: var(--radius-md);
  padding: var(--space-2) var(--space-3);
  background: var(--color-surface);
  color: var(--color-text);
  border: 1px solid var(--color-border);
}

.empty-documents {
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}

@media (max-width: 600px) {
  .document-item {
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-2);
  }

  .document-actions {
    width: 100%;
  }

  .document-actions button {
    flex: 1;
  }
}
```

**Step 6: Update `src/components/DocumentPanel.tsx` — remove inline style**

Change the empty state (line 59) from:
```tsx
{!documents.length && <p style={{ opacity: 0.6 }}>No documents yet.</p>}
```
to:
```tsx
{!documents.length && <p className="empty-documents">No documents yet.</p>}
```

Change the submit button (line 43) from:
```tsx
<button type="submit" style={{ width: 'fit-content' }}>Upload</button>
```
to:
```tsx
<button type="submit" className="btn-submit">Upload</button>
```

**Step 7: Run tests and build**

Run: `npm run test && npm run build`
Expected: All tests pass. Build succeeds.

**Step 8: Commit**

```bash
git add src/components/ActivityForm.tsx src/components/ActivityForm.css src/components/ItineraryList.tsx src/components/ItineraryList.css src/components/DocumentPanel.tsx src/components/DocumentPanel.css
git commit -m "style: restyle ActivityForm, ItineraryList, and DocumentPanel with design tokens"
```

---

### Task 7: Restyle ConfirmDialog & TripDetails

**Files:**
- Modify: `src/components/ConfirmDialog.css`
- Modify: `src/TripDetails.css`
- Modify: `src/TripDetails.tsx`
- Modify: `src/MapView.tsx`

**Step 1: Rewrite `src/components/ConfirmDialog.css`**

```css
.confirm-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: var(--color-overlay);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  animation: fadeIn var(--transition-fast);
}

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

**Step 2: Rewrite `src/TripDetails.css`**

```css
.trip-details-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: var(--space-6);
  flex-wrap: wrap;
  gap: var(--space-3);
}

.trip-details-header h1 {
  margin: 0;
}

.back-btn {
  background: transparent;
  border: 1px solid var(--color-border);
  color: var(--color-text-secondary);
  font-size: var(--text-sm);
}

.back-btn:hover {
  background: var(--color-surface-hover);
  border-color: var(--color-border-strong);
}

.view-toggle {
  display: flex;
  gap: var(--space-1);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  padding: var(--space-1);
}

.view-toggle button {
  padding: var(--space-1) var(--space-4);
  font-size: var(--text-sm);
  border: none;
  border-radius: var(--radius-md);
  transition: background-color var(--transition-fast),
              color var(--transition-fast);
}

.view-toggle .active {
  background: var(--color-primary);
  color: var(--color-primary-text);
}

.view-toggle .inactive {
  background: transparent;
  color: var(--color-text-secondary);
}

.view-toggle .inactive:hover {
  background: var(--color-surface-hover);
  color: var(--color-text);
}

.trip-details-layout {
  display: grid;
  grid-template-columns: 1.5fr 1fr;
  gap: var(--space-6);
}

.map-container {
  height: 400px;
  width: 100%;
  border-radius: var(--radius-lg);
  overflow: hidden;
  border: 1px solid var(--color-border);
  margin-bottom: var(--space-4);
}

.map-hint {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
  margin-top: var(--space-2);
}

@media (max-width: 768px) {
  .trip-details-layout {
    grid-template-columns: 1fr;
  }

  .trip-details-header {
    flex-direction: column;
    align-items: flex-start;
  }
}
```

**Step 3: Update `src/TripDetails.tsx` — add back-btn class**

On line 76 (the Back button), add the `back-btn` class:

Change:
```tsx
<button onClick={() => navigate('/')}>&larr; Back to Trips</button>
```
to:
```tsx
<button className="back-btn" onClick={() => navigate('/')}>&larr; Back to Trips</button>
```

**Step 4: Update `src/MapView.tsx` — extract inline styles to CSS classes**

Change the outer div (line 54) from:
```tsx
<div style={{ height: '400px', width: '100%', borderRadius: '12px', overflow: 'hidden', border: '1px solid var(--border-color)', marginBottom: '1.5rem' }}>
```
to:
```tsx
<div className="map-container">
```

Change the hint paragraph (line 72) from:
```tsx
{onLocationSelect && <p style={{ fontSize: '0.8rem', opacity: 0.7, marginTop: '0.5rem' }}>Click on the map to set location for new activity</p>}
```
to:
```tsx
{onLocationSelect && <p className="map-hint">Click on the map to set location for new activity</p>}
```

**Step 5: Run tests and build**

Run: `npm run test && npm run build`
Expected: All tests pass. Build succeeds.

**Step 6: Commit**

```bash
git add src/components/ConfirmDialog.css src/TripDetails.css src/TripDetails.tsx src/MapView.tsx
git commit -m "style: restyle ConfirmDialog, TripDetails, and MapView with design tokens and animations"
```

---

### Task 8: Page Transition Animations

**Files:**
- Modify: `src/App.css`

**Step 1: Add route transition animation to `src/App.css`**

Append to the existing `src/App.css`:

```css
.App {
  min-height: 100vh;
}

.app-topbar {
  display: flex;
  justify-content: flex-end;
  padding: var(--space-3) var(--space-6);
}

/* Page content entry animation */
.dashboard-container {
  animation: pageEnter var(--transition-slow);
}

@keyframes pageEnter {
  from {
    opacity: 0;
    transform: translateY(12px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
```

Note: This piggybacks on `.dashboard-container` which is used by both TripDashboard and TripDetails. The animation fires on mount (route change).

**Step 2: Verify build**

Run: `npm run build`
Expected: Clean build.

**Step 3: Commit**

```bash
git add src/App.css
git commit -m "style: add page transition animations on route changes"
```

---

### Task 9: Visual QA — Run Dev Server & Verify

**Step 1: Run lint**

Run: `npm run lint`
Expected: No errors.

**Step 2: Run full test suite**

Run: `npm run test`
Expected: All tests pass.

**Step 3: Run the dev server and visually verify**

Run: `npm run dev`

Verify the following in the browser at http://localhost:5173:

- [ ] Theme toggle appears in top-right corner
- [ ] Clicking Light/Dark/System switches themes immediately
- [ ] Theme persists on page refresh (check localStorage key `theme`)
- [ ] Light mode: clean white backgrounds, blue accents, readable text
- [ ] Dark mode: deep navy backgrounds, lighter blue accents, no pure-white text
- [ ] System mode: follows OS preference
- [ ] Dashboard: trip cards have hover lift effect and blue border highlight
- [ ] Dashboard: empty state shows dashed border with muted text
- [ ] Dashboard: new trip form has consistent tokens
- [ ] Trip Details: back button is styled as ghost button
- [ ] Trip Details: view toggle looks like a pill/segmented control
- [ ] Budget card: progress bar animates and changes color (green/yellow/red)
- [ ] Itinerary: activities slide in on render
- [ ] Confirm dialog: fades in with scale animation
- [ ] Map container: rounded corners, proper border
- [ ] No hardcoded colors visible (inspect elements)
- [ ] No inline styles remain except the budget bar width
- [ ] Mobile: everything stacks properly at 600px and 768px breakpoints
- [ ] Page transitions: smooth fade-up when navigating between routes
- [ ] Focus states: all interactive elements show blue outline on keyboard focus

**Step 4: Fix any issues found during QA**

Make targeted fixes as needed. Each fix should be a separate small commit.

**Step 5: Final commit if any cleanup was needed**

```bash
git add -A
git commit -m "style: visual QA fixes for Phase 2 design system"
```

---

### Task 10: Update CLAUDE.md and PRD

**Files:**
- Modify: `CLAUDE.md`
- Modify: `PRD.md`

**Step 1: Update CLAUDE.md to document the design token system**

Add a section to CLAUDE.md under "### Styling" describing:
- Design tokens live in `src/tokens.css`
- All colors, spacing, typography must reference CSS custom properties — never hardcode values
- Theme system uses `data-theme` attribute on `<html>`, managed by `ThemeProvider` in `src/context/ThemeContext.tsx`
- `ThemeToggle` component in the app topbar
- Light/dark/system modes with localStorage persistence under key `theme`

**Step 2: Update PRD.md — check off Phase 2 items**

Mark all Phase 2 items as `[x]` in the roadmap section.

**Step 3: Run build one final time**

Run: `npm run build`
Expected: Clean build.

**Step 4: Commit**

```bash
git add CLAUDE.md PRD.md
git commit -m "docs: update CLAUDE.md and PRD for Phase 2 completion"
```
