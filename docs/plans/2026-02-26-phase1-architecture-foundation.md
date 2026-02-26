# Phase 1: Architecture & Foundation — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Decompose the TripDetails monolith into focused components, add missing CRUD operations, fix bugs, establish testing, and add mobile responsiveness.

**Architecture:** Extract five sub-components from TripDetails.tsx (BudgetCard, ActivityForm, ItineraryList, DocumentPanel, ConfirmDialog) into `src/components/`. Each component gets its own CSS file. TripDetails becomes a thin orchestrator. All new code is TDD with Vitest + React Testing Library.

**Tech Stack:** Vitest, @testing-library/react, @testing-library/jest-dom, @testing-library/user-event, jsdom

---

### Task 1: Testing Infrastructure

**Files:**
- Modify: `package.json`
- Create: `vitest.config.ts`
- Create: `src/test-setup.ts`
- Create: `src/__tests__/smoke.test.tsx`

**Step 1: Install test dependencies**

Run:
```bash
npm install -D vitest @testing-library/react @testing-library/jest-dom @testing-library/user-event jsdom
```

**Step 2: Create Vitest config**

Create `vitest.config.ts`:
```ts
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    globals: true,
  },
});
```

**Step 3: Create test setup file**

Create `src/test-setup.ts`:
```ts
import '@testing-library/jest-dom/vitest';
```

**Step 4: Add test script to package.json**

Add to `scripts` in `package.json`:
```json
"test": "vitest run",
"test:watch": "vitest"
```

**Step 5: Write smoke test**

Create `src/__tests__/smoke.test.tsx`:
```tsx
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';

describe('App', () => {
  it('renders the dashboard heading', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    );
    expect(screen.getByText('My Adventures')).toBeInTheDocument();
  });
});
```

Note: `App` currently uses `BrowserRouter` internally. We need to refactor App to accept an optional router, OR we render `TripDashboard` directly. The simpler approach: modify `App.tsx` to export a `AppRoutes` component that takes no router wrapper, and have the default export wrap it in BrowserRouter.

Modify `src/App.tsx`:
```tsx
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import TripDashboard from './TripDashboard'
import TripDetails from './TripDetails'
import './App.css'

export function AppRoutes() {
  return (
    <div className="App">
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

Then the smoke test uses:
```tsx
import { AppRoutes } from '../App';
// ...
render(
  <MemoryRouter initialEntries={['/']}>
    <AppRoutes />
  </MemoryRouter>
);
```

**Step 6: Run test to verify it passes**

Run: `npm test`
Expected: 1 test passing

**Step 7: Commit**

```bash
git add -A && git commit -m "feat: add vitest testing infrastructure with smoke test"
```

---

### Task 2: Nginx SPA Fix & Package Cleanup

**Files:**
- Create: `nginx.conf`
- Modify: `Dockerfile`
- Modify: `package.json`

**Step 1: Create nginx config for SPA routing**

Create `nginx.conf` in project root:
```nginx
server {
    listen 80;
    server_name localhost;
    root /usr/share/nginx/html;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

**Step 2: Update Dockerfile to use nginx config**

Modify `Dockerfile` production stage — add the COPY line before EXPOSE:
```dockerfile
# Production stage
FROM nginx:stable-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
```

**Step 3: Move @types/leaflet to devDependencies**

In `package.json`, move `"@types/leaflet": "^1.9.21"` from `dependencies` to `devDependencies`.

**Step 4: Verify build still works**

Run: `npm run build`
Expected: Clean build with no errors

**Step 5: Commit**

```bash
git add nginx.conf Dockerfile package.json && git commit -m "fix: add nginx SPA routing and move @types/leaflet to devDependencies"
```

---

### Task 3: ConfirmDialog Component

**Files:**
- Create: `src/components/ConfirmDialog.tsx`
- Create: `src/components/ConfirmDialog.css`
- Create: `src/__tests__/ConfirmDialog.test.tsx`

**Step 1: Write failing tests**

Create `src/__tests__/ConfirmDialog.test.tsx`:
```tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ConfirmDialog from '../components/ConfirmDialog';

describe('ConfirmDialog', () => {
  it('renders nothing when not open', () => {
    const { container } = render(
      <ConfirmDialog open={false} title="Delete?" message="Are you sure?" onConfirm={vi.fn()} onCancel={vi.fn()} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders title and message when open', () => {
    render(
      <ConfirmDialog open={true} title="Delete trip?" message="This cannot be undone." onConfirm={vi.fn()} onCancel={vi.fn()} />
    );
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

**Step 2: Run tests to verify they fail**

Run: `npm test`
Expected: FAIL — module not found

**Step 3: Implement ConfirmDialog**

Create `src/components/ConfirmDialog.css`:
```css
.confirm-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.confirm-dialog {
  background: var(--card-bg);
  border: 1px solid var(--border-color);
  border-radius: 12px;
  padding: 2rem;
  max-width: 400px;
  width: 90%;
}

.confirm-dialog h3 {
  margin: 0 0 0.5rem 0;
}

.confirm-dialog p {
  margin: 0 0 1.5rem 0;
  opacity: 0.8;
}

.confirm-actions {
  display: flex;
  gap: 0.75rem;
  justify-content: flex-end;
}

.confirm-actions .cancel-btn {
  background: var(--border-color);
  color: var(--text-color);
}

.confirm-actions .danger-btn {
  background: #ef4444;
}

.confirm-actions .danger-btn:hover {
  background: #dc2626;
}
```

Create `src/components/ConfirmDialog.tsx`:
```tsx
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
  if (!open) return null;

  return (
    <div className="confirm-overlay" onClick={onCancel}>
      <div className="confirm-dialog" onClick={(e) => e.stopPropagation()}>
        <h3>{title}</h3>
        <p>{message}</p>
        <div className="confirm-actions">
          <button className="cancel-btn" onClick={onCancel}>Cancel</button>
          <button className={danger ? 'danger-btn' : ''} onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
};

export default ConfirmDialog;
```

**Step 4: Run tests to verify they pass**

Run: `npm test`
Expected: All 4 ConfirmDialog tests pass

**Step 5: Commit**

```bash
git add src/components/ConfirmDialog.tsx src/components/ConfirmDialog.css src/__tests__/ConfirmDialog.test.tsx && git commit -m "feat: add ConfirmDialog component with tests"
```

---

### Task 4: BudgetCard Component

**Files:**
- Create: `src/components/BudgetCard.tsx`
- Create: `src/components/BudgetCard.css`
- Create: `src/__tests__/BudgetCard.test.tsx`

**Step 1: Write failing tests**

Create `src/__tests__/BudgetCard.test.tsx`:
```tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import BudgetCard from '../components/BudgetCard';

describe('BudgetCard', () => {
  it('displays budget, spent, and remaining', () => {
    render(<BudgetCard budget={1000} totalSpent={350} onBudgetUpdate={vi.fn()} />);
    expect(screen.getByText('$1000')).toBeInTheDocument();
    expect(screen.getByText('$350')).toBeInTheDocument();
    expect(screen.getByText('$650')).toBeInTheDocument();
  });

  it('shows negative remaining in red', () => {
    render(<BudgetCard budget={100} totalSpent={200} onBudgetUpdate={vi.fn()} />);
    const remaining = screen.getByText('$-100');
    expect(remaining).toBeInTheDocument();
  });

  it('enters edit mode and saves budget', async () => {
    const user = userEvent.setup();
    const onBudgetUpdate = vi.fn();
    render(<BudgetCard budget={500} totalSpent={100} onBudgetUpdate={onBudgetUpdate} />);

    await user.click(screen.getByRole('button', { name: /edit/i }));
    const input = screen.getByPlaceholderText('Set budget');
    await user.clear(input);
    await user.type(input, '2000');
    await user.click(screen.getByRole('button', { name: /save/i }));

    expect(onBudgetUpdate).toHaveBeenCalledWith(2000);
  });

  it('cancels editing without saving', async () => {
    const user = userEvent.setup();
    const onBudgetUpdate = vi.fn();
    render(<BudgetCard budget={500} totalSpent={100} onBudgetUpdate={onBudgetUpdate} />);

    await user.click(screen.getByRole('button', { name: /edit/i }));
    await user.click(screen.getByRole('button', { name: /cancel/i }));

    expect(onBudgetUpdate).not.toHaveBeenCalled();
    expect(screen.getByText('$500')).toBeInTheDocument();
  });
});
```

**Step 2: Run tests to verify they fail**

Run: `npm test`
Expected: FAIL — module not found

**Step 3: Implement BudgetCard**

Create `src/components/BudgetCard.css`:
```css
.budget-card {
  display: flex;
  flex-direction: row;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 2rem;
  cursor: default;
}

.budget-section {
  flex: 1;
}

.budget-section--center {
  text-align: center;
  border-left: 1px solid var(--border-color);
  border-right: 1px solid var(--border-color);
}

.budget-section--right {
  text-align: right;
}

.budget-label {
  font-size: 0.8rem;
  opacity: 0.7;
  text-transform: uppercase;
  font-weight: bold;
}

.budget-value {
  margin: 0.2rem 0;
}

.budget-value--primary {
  color: var(--primary-color);
}

.budget-value--positive {
  color: #10b981;
}

.budget-value--negative {
  color: #ef4444;
}

.budget-edit-row {
  display: flex;
  gap: 0.5rem;
  margin-top: 0.5rem;
}

.budget-edit-btn {
  margin-left: 1rem;
  padding: 0.2rem 0.5rem;
  font-size: 0.8rem;
  background: none;
  border: 1px solid var(--border-color);
  color: var(--text-color);
}

@media (max-width: 600px) {
  .budget-card {
    flex-direction: column;
    gap: 1rem;
  }

  .budget-section--center {
    border-left: none;
    border-right: none;
    border-top: 1px solid var(--border-color);
    border-bottom: 1px solid var(--border-color);
    padding: 0.75rem 0;
    text-align: left;
  }

  .budget-section--right {
    text-align: left;
  }
}
```

Create `src/components/BudgetCard.tsx`:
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
  const remaining = budget - totalSpent;

  const handleSave = () => {
    onBudgetUpdate(Number(tempBudget));
    setEditing(false);
  };

  return (
    <div className="trip-card budget-card">
      <div className="budget-section">
        <span className="budget-label">Trip Budget</span>
        {editing ? (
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
```

**Step 4: Run tests to verify they pass**

Run: `npm test`
Expected: All BudgetCard tests pass

**Step 5: Commit**

```bash
git add src/components/BudgetCard.tsx src/components/BudgetCard.css src/__tests__/BudgetCard.test.tsx && git commit -m "feat: extract BudgetCard component with tests"
```

---

### Task 5: ActivityForm Component

**Files:**
- Create: `src/components/ActivityForm.tsx`
- Create: `src/components/ActivityForm.css`
- Create: `src/__tests__/ActivityForm.test.tsx`

**Step 1: Write failing tests**

Create `src/__tests__/ActivityForm.test.tsx`:
```tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ActivityForm from '../components/ActivityForm';

describe('ActivityForm', () => {
  const defaultProps = {
    tripStartDate: '2026-03-01',
    tripEndDate: '2026-03-10',
    selectedLocation: undefined as { lat: number; lng: number } | undefined,
    onSubmit: vi.fn(),
  };

  it('renders all form fields', () => {
    render(<ActivityForm {...defaultProps} />);
    expect(screen.getByLabelText('Title')).toBeInTheDocument();
    expect(screen.getByLabelText('Date')).toBeInTheDocument();
    expect(screen.getByLabelText('Time')).toBeInTheDocument();
    expect(screen.getByLabelText('Cost ($)')).toBeInTheDocument();
  });

  it('submits activity data', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<ActivityForm {...defaultProps} onSubmit={onSubmit} />);

    await user.type(screen.getByLabelText('Title'), 'Visit Temple');
    await user.type(screen.getByLabelText('Date'), '2026-03-05');
    await user.type(screen.getByLabelText('Time'), '09:00');
    await user.type(screen.getByLabelText('Cost ($)'), '25');
    await user.click(screen.getByRole('button', { name: /add to itinerary/i }));

    expect(onSubmit).toHaveBeenCalledWith({
      title: 'Visit Temple',
      date: '2026-03-05',
      time: '09:00',
      cost: 25,
      lat: undefined,
      lng: undefined,
    });
  });

  it('clears form after submission', async () => {
    const user = userEvent.setup();
    render(<ActivityForm {...defaultProps} onSubmit={vi.fn()} />);

    await user.type(screen.getByLabelText('Title'), 'Visit Temple');
    await user.type(screen.getByLabelText('Date'), '2026-03-05');
    await user.click(screen.getByRole('button', { name: /add to itinerary/i }));

    expect(screen.getByLabelText('Title')).toHaveValue('');
  });

  it('displays selected location when provided', () => {
    render(<ActivityForm {...defaultProps} selectedLocation={{ lat: 35.6762, lng: 139.6503 }} />);
    expect(screen.getByText(/35\.6762/)).toBeInTheDocument();
  });

  it('enforces date range with min/max', () => {
    render(<ActivityForm {...defaultProps} />);
    const dateInput = screen.getByLabelText('Date');
    expect(dateInput).toHaveAttribute('min', '2026-03-01');
    expect(dateInput).toHaveAttribute('max', '2026-03-10');
  });
});
```

**Step 2: Run tests to verify they fail**

Run: `npm test`
Expected: FAIL — module not found

**Step 3: Implement ActivityForm**

Create `src/components/ActivityForm.css`:
```css
.activity-form {
  padding: 1.5rem;
}

.location-indicator {
  font-size: 0.8rem;
  color: var(--primary-color);
  margin: 0;
}
```

Create `src/components/ActivityForm.tsx`:
```tsx
import { useState } from 'react';
import './ActivityForm.css';

interface ActivityFormData {
  title: string;
  date: string;
  time: string;
  cost: number;
  lat: number | undefined;
  lng: number | undefined;
}

interface ActivityFormProps {
  tripStartDate: string;
  tripEndDate: string;
  selectedLocation?: { lat: number; lng: number };
  onSubmit: (data: ActivityFormData) => void;
}

const ActivityForm: React.FC<ActivityFormProps> = ({ tripStartDate, tripEndDate, selectedLocation, onSubmit }) => {
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [cost, setCost] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !date) return;
    onSubmit({
      title,
      date,
      time,
      cost: Number(cost) || 0,
      lat: selectedLocation?.lat,
      lng: selectedLocation?.lng,
    });
    setTitle('');
    setDate('');
    setTime('');
    setCost('');
  };

  return (
    <section>
      <h2>Add Activity</h2>
      <form onSubmit={handleSubmit} className="add-trip-form activity-form">
        <div className="form-group">
          <label htmlFor="activity-title">Title</label>
          <input id="activity-title" type="text" value={title} onChange={(e) => setTitle(e.target.value)} required />
        </div>
        <div className="form-row">
          <div className="form-group">
            <label htmlFor="activity-date">Date</label>
            <input id="activity-date" type="date" min={tripStartDate} max={tripEndDate} value={date} onChange={(e) => setDate(e.target.value)} required />
          </div>
          <div className="form-group">
            <label htmlFor="activity-time">Time</label>
            <input id="activity-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </div>
          <div className="form-group">
            <label htmlFor="activity-cost">Cost ($)</label>
            <input id="activity-cost" type="number" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="0" />
          </div>
        </div>
        {selectedLocation && (
          <p className="location-indicator">
            Location set: {selectedLocation.lat.toFixed(4)}, {selectedLocation.lng.toFixed(4)}
          </p>
        )}
        <button type="submit" style={{ width: 'fit-content' }}>Add to Itinerary</button>
      </form>
    </section>
  );
};

export default ActivityForm;
```

**Step 4: Run tests to verify they pass**

Run: `npm test`
Expected: All ActivityForm tests pass

**Step 5: Commit**

```bash
git add src/components/ActivityForm.tsx src/components/ActivityForm.css src/__tests__/ActivityForm.test.tsx && git commit -m "feat: extract ActivityForm component with tests"
```

---

### Task 6: ItineraryList Component with Edit/Delete

**Files:**
- Create: `src/components/ItineraryList.tsx`
- Create: `src/components/ItineraryList.css`
- Create: `src/__tests__/ItineraryList.test.tsx`

**Step 1: Write failing tests**

Create `src/__tests__/ItineraryList.test.tsx`:
```tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ItineraryList from '../components/ItineraryList';
import type { Activity } from '../db';

const mockActivities: Activity[] = [
  { id: 1, tripId: 1, title: 'Visit Temple', date: '2026-03-01', time: '09:00', cost: 25, lat: 35.67, lng: 139.65 },
  { id: 2, tripId: 1, title: 'Lunch at Sushi Bar', date: '2026-03-01', time: '12:00', cost: 40 },
  { id: 3, tripId: 1, title: 'Mount Fuji Hike', date: '2026-03-02', time: '07:00', cost: 0 },
];

describe('ItineraryList', () => {
  it('groups activities by date', () => {
    render(<ItineraryList activities={mockActivities} onDelete={vi.fn()} onEdit={vi.fn()} />);
    // Both dates should be rendered as headings
    expect(screen.getByText('Visit Temple')).toBeInTheDocument();
    expect(screen.getByText('Mount Fuji Hike')).toBeInTheDocument();
  });

  it('sorts activities by time within a day', () => {
    render(<ItineraryList activities={mockActivities} onDelete={vi.fn()} onEdit={vi.fn()} />);
    const items = screen.getAllByTestId('activity-item');
    expect(items[0]).toHaveTextContent('Visit Temple');
    expect(items[1]).toHaveTextContent('Lunch at Sushi Bar');
  });

  it('shows empty state when no activities', () => {
    render(<ItineraryList activities={[]} onDelete={vi.fn()} onEdit={vi.fn()} />);
    expect(screen.getByText(/no activities planned/i)).toBeInTheDocument();
  });

  it('calls onDelete with activity id when delete is confirmed', async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    render(<ItineraryList activities={mockActivities} onDelete={onDelete} onEdit={vi.fn()} />);

    const deleteButtons = screen.getAllByRole('button', { name: /delete/i });
    await user.click(deleteButtons[0]);
    // Confirm in the dialog
    await user.click(screen.getByRole('button', { name: /confirm/i }));

    expect(onDelete).toHaveBeenCalledWith(1);
  });

  it('shows location indicator for activities with coordinates', () => {
    render(<ItineraryList activities={mockActivities} onDelete={vi.fn()} onEdit={vi.fn()} />);
    expect(screen.getByText(/location set/i)).toBeInTheDocument();
  });
});
```

**Step 2: Run tests to verify they fail**

Run: `npm test`
Expected: FAIL — module not found

**Step 3: Implement ItineraryList**

Create `src/components/ItineraryList.css`:
```css
.itinerary-day {
  margin-bottom: 1.5rem;
}

.itinerary-day-header {
  border-bottom: 2px solid var(--primary-color);
  padding-bottom: 0.5rem;
}

.activity-item {
  padding: 0.75rem;
  margin-bottom: 0.5rem;
  cursor: default;
}

.activity-item-content {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.activity-item-info {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.activity-cost {
  font-weight: 600;
}

.activity-time {
  opacity: 0.7;
}

.activity-location {
  font-size: 0.7rem;
  display: block;
  opacity: 0.6;
}

.activity-actions {
  display: flex;
  gap: 0.25rem;
}

.activity-actions button {
  padding: 0.2rem 0.5rem;
  font-size: 0.75rem;
  background: none;
  border: 1px solid var(--border-color);
  color: var(--text-color);
}

.activity-actions button:hover {
  background: var(--border-color);
}

.activity-actions .delete-btn:hover {
  background: #ef4444;
  color: white;
  border-color: #ef4444;
}
```

Create `src/components/ItineraryList.tsx`:
```tsx
import { useState } from 'react';
import type { Activity } from '../db';
import ConfirmDialog from './ConfirmDialog';
import './ItineraryList.css';

interface ItineraryListProps {
  activities: Activity[];
  onDelete: (id: number) => void;
  onEdit: (activity: Activity) => void;
}

const ItineraryList: React.FC<ItineraryListProps> = ({ activities, onDelete, onEdit }) => {
  const [deleteTarget, setDeleteTarget] = useState<number | null>(null);

  if (!activities.length) {
    return <p style={{ opacity: 0.6 }}>No activities planned yet.</p>;
  }

  const grouped = activities.reduce((acc, curr) => {
    if (!acc[curr.date]) acc[curr.date] = [];
    acc[curr.date].push(curr);
    return acc;
  }, {} as Record<string, Activity[]>);

  return (
    <section>
      <h2>Itinerary</h2>
      {Object.entries(grouped).sort(([a], [b]) => a.localeCompare(b)).map(([date, dayActivities]) => (
        <div key={date} className="itinerary-day">
          <h3 className="itinerary-day-header">
            {new Date(date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
          </h3>
          {dayActivities.sort((a, b) => (a.time || '').localeCompare(b.time || '')).map((activity) => (
            <div key={activity.id} className="trip-card activity-item" data-testid="activity-item">
              <div className="activity-item-content">
                <div>
                  <strong>{activity.title}</strong>
                  {activity.lat && <span className="activity-location">📍 Location set</span>}
                </div>
                <div className="activity-item-info">
                  {activity.cost ? <span className="activity-cost">${activity.cost}</span> : null}
                  <span className="activity-time">{activity.time}</span>
                  <div className="activity-actions">
                    <button onClick={() => onEdit(activity)}>Edit</button>
                    <button className="delete-btn" onClick={() => setDeleteTarget(activity.id!)}>Delete</button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      ))}
      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete activity?"
        message="This activity will be permanently removed."
        confirmLabel="Confirm"
        danger
        onConfirm={() => { if (deleteTarget) onDelete(deleteTarget); setDeleteTarget(null); }}
        onCancel={() => setDeleteTarget(null)}
      />
    </section>
  );
};

export default ItineraryList;
```

**Step 4: Run tests to verify they pass**

Run: `npm test`
Expected: All ItineraryList tests pass

**Step 5: Commit**

```bash
git add src/components/ItineraryList.tsx src/components/ItineraryList.css src/__tests__/ItineraryList.test.tsx && git commit -m "feat: extract ItineraryList component with edit/delete and tests"
```

---

### Task 7: DocumentPanel Component with Delete

**Files:**
- Create: `src/components/DocumentPanel.tsx`
- Create: `src/components/DocumentPanel.css`
- Create: `src/__tests__/DocumentPanel.test.tsx`

**Step 1: Write failing tests**

Create `src/__tests__/DocumentPanel.test.tsx`:
```tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import DocumentPanel from '../components/DocumentPanel';
import type { Document } from '../db';

const mockDocuments: Document[] = [
  { id: 1, tripId: 1, name: 'boarding-pass.pdf', type: 'application/pdf', data: new Blob(), category: 'Flight' },
  { id: 2, tripId: 1, name: 'hotel-booking.pdf', type: 'application/pdf', data: new Blob(), category: 'Hotel' },
];

describe('DocumentPanel', () => {
  it('renders document list with categories', () => {
    render(<DocumentPanel documents={mockDocuments} onUpload={vi.fn()} onDownload={vi.fn()} onDelete={vi.fn()} />);
    expect(screen.getByText('boarding-pass.pdf')).toBeInTheDocument();
    expect(screen.getByText('Flight')).toBeInTheDocument();
    expect(screen.getByText('hotel-booking.pdf')).toBeInTheDocument();
    expect(screen.getByText('Hotel')).toBeInTheDocument();
  });

  it('shows empty state when no documents', () => {
    render(<DocumentPanel documents={[]} onUpload={vi.fn()} onDownload={vi.fn()} onDelete={vi.fn()} />);
    expect(screen.getByText(/no documents yet/i)).toBeInTheDocument();
  });

  it('calls onDownload when view button is clicked', async () => {
    const user = userEvent.setup();
    const onDownload = vi.fn();
    render(<DocumentPanel documents={mockDocuments} onUpload={vi.fn()} onDownload={onDownload} onDelete={vi.fn()} />);

    const viewButtons = screen.getAllByRole('button', { name: /view/i });
    await user.click(viewButtons[0]);
    expect(onDownload).toHaveBeenCalledWith(mockDocuments[0]);
  });

  it('calls onDelete with doc id after confirmation', async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    render(<DocumentPanel documents={mockDocuments} onUpload={vi.fn()} onDownload={vi.fn()} onDelete={onDelete} />);

    const deleteButtons = screen.getAllByRole('button', { name: /delete/i });
    await user.click(deleteButtons[0]);
    await user.click(screen.getByRole('button', { name: /confirm/i }));
    expect(onDelete).toHaveBeenCalledWith(1);
  });

  it('renders upload form with category select', () => {
    render(<DocumentPanel documents={[]} onUpload={vi.fn()} onDownload={vi.fn()} onDelete={vi.fn()} />);
    expect(screen.getByLabelText(/upload file/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/category/i)).toBeInTheDocument();
  });
});
```

**Step 2: Run tests to verify they fail**

Run: `npm test`
Expected: FAIL — module not found

**Step 3: Implement DocumentPanel**

Create `src/components/DocumentPanel.css`:
```css
.document-list {
  margin-top: 1.5rem;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.document-item {
  padding: 1rem;
  display: flex;
  justify-content: space-between;
  align-items: center;
  cursor: default;
}

.document-category {
  font-size: 0.7rem;
  text-transform: uppercase;
  font-weight: bold;
  display: block;
  color: var(--primary-color);
}

.document-name {
  font-size: 0.9rem;
}

.document-actions {
  display: flex;
  gap: 0.5rem;
}

.document-actions button {
  padding: 0.4rem 0.8rem;
  font-size: 0.8rem;
}

.document-actions .delete-btn {
  background: none;
  border: 1px solid var(--border-color);
  color: var(--text-color);
}

.document-actions .delete-btn:hover {
  background: #ef4444;
  color: white;
  border-color: #ef4444;
}

.upload-form {
  padding: 1.5rem;
}

.upload-form select {
  border-radius: 8px;
  padding: 0.6em;
  background: var(--card-bg);
  color: var(--text-color);
  border: 1px solid var(--border-color);
}
```

Create `src/components/DocumentPanel.tsx`:
```tsx
import { useState } from 'react';
import type { Document } from '../db';
import ConfirmDialog from './ConfirmDialog';
import './DocumentPanel.css';

interface DocumentPanelProps {
  documents: Document[];
  onUpload: (file: File, category: Document['category']) => void;
  onDownload: (doc: Document) => void;
  onDelete: (id: number) => void;
}

const DocumentPanel: React.FC<DocumentPanelProps> = ({ documents, onUpload, onDownload, onDelete }) => {
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docCategory, setDocCategory] = useState<Document['category']>('Other');
  const [deleteTarget, setDeleteTarget] = useState<number | null>(null);

  const handleUpload = (e: React.FormEvent) => {
    e.preventDefault();
    if (!docFile) return;
    onUpload(docFile, docCategory);
    setDocFile(null);
    setDocCategory('Other');
  };

  return (
    <section>
      <h2>Documents</h2>
      <form onSubmit={handleUpload} className="add-trip-form upload-form">
        <div className="form-group">
          <label htmlFor="doc-upload">Upload File</label>
          <input id="doc-upload" type="file" onChange={(e) => setDocFile(e.target.files?.[0] || null)} required />
        </div>
        <div className="form-group">
          <label htmlFor="doc-category">Category</label>
          <select id="doc-category" value={docCategory} onChange={(e) => setDocCategory(e.target.value as Document['category'])}>
            <option value="Flight">Flight</option>
            <option value="Hotel">Hotel</option>
            <option value="Activity">Activity</option>
            <option value="Other">Other</option>
          </select>
        </div>
        <button type="submit" style={{ width: 'fit-content' }}>Upload</button>
      </form>

      <div className="document-list">
        {documents.map((doc) => (
          <div key={doc.id} className="trip-card document-item">
            <div>
              <span className="document-category">{doc.category}</span>
              <span className="document-name">{doc.name}</span>
            </div>
            <div className="document-actions">
              <button onClick={() => onDownload(doc)}>View</button>
              <button className="delete-btn" onClick={() => setDeleteTarget(doc.id!)}>Delete</button>
            </div>
          </div>
        ))}
        {!documents.length && <p style={{ opacity: 0.6 }}>No documents yet.</p>}
      </div>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete document?"
        message="This document will be permanently removed."
        confirmLabel="Confirm"
        danger
        onConfirm={() => { if (deleteTarget) onDelete(deleteTarget); setDeleteTarget(null); }}
        onCancel={() => setDeleteTarget(null)}
      />
    </section>
  );
};

export default DocumentPanel;
```

**Step 4: Run tests to verify they pass**

Run: `npm test`
Expected: All DocumentPanel tests pass

**Step 5: Commit**

```bash
git add src/components/DocumentPanel.tsx src/components/DocumentPanel.css src/__tests__/DocumentPanel.test.tsx && git commit -m "feat: extract DocumentPanel component with delete and tests"
```

---

### Task 8: Recompose TripDetails as Orchestrator

**Files:**
- Modify: `src/TripDetails.tsx` (full rewrite)
- Create: `src/TripDetails.css`
- Modify: `src/__tests__/smoke.test.tsx` (add TripDetails route test)

**Step 1: Write a test for the composed TripDetails**

Add to `src/__tests__/smoke.test.tsx`:
```tsx
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from '../App';

// ... existing test ...

describe('TripDetails', () => {
  it('shows trip not found for invalid id', () => {
    render(
      <MemoryRouter initialEntries={['/trip/99999']}>
        <AppRoutes />
      </MemoryRouter>
    );
    expect(screen.getByText('Trip not found')).toBeInTheDocument();
  });
});
```

**Step 2: Run tests to verify existing tests still pass**

Run: `npm test`
Expected: All tests pass (trip not found is existing behavior)

**Step 3: Create TripDetails.css**

Create `src/TripDetails.css`:
```css
.trip-details-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 2rem;
  flex-wrap: wrap;
  gap: 1rem;
}

.view-toggle {
  display: flex;
  gap: 0.5rem;
}

.view-toggle button {
  transition: background-color 0.2s, color 0.2s;
}

.view-toggle .active {
  background: var(--primary-color);
  color: white;
}

.view-toggle .inactive {
  background: var(--card-bg);
  color: var(--text-color);
}

.trip-details-layout {
  display: grid;
  grid-template-columns: 1.5fr 1fr;
  gap: 2rem;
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

**Step 4: Rewrite TripDetails as thin orchestrator**

Replace `src/TripDetails.tsx` entirely:
```tsx
import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import type { Activity, Document } from './db';
import BudgetCard from './components/BudgetCard';
import ActivityForm from './components/ActivityForm';
import ItineraryList from './components/ItineraryList';
import DocumentPanel from './components/DocumentPanel';
import MapView from './MapView';
import './TripDetails.css';

const TripDetails: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const tripId = Number(id);

  const trip = useLiveQuery(() => db.trips.get(tripId), [tripId]);
  const activities = useLiveQuery(() => db.activities.where({ tripId }).toArray(), [tripId]);
  const documents = useLiveQuery(() => db.documents.where({ tripId }).toArray(), [tripId]);

  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [selectedLocation, setSelectedLocation] = useState<{ lat: number; lng: number } | undefined>();

  const totalSpent = activities?.reduce((sum, act) => sum + (Number(act.cost) || 0), 0) || 0;

  if (!trip) {
    return (
      <div className="dashboard-container">
        <h1>Trip not found</h1>
        <button onClick={() => navigate('/')}>Back</button>
      </div>
    );
  }

  const handleAddActivity = async (data: { title: string; date: string; time: string; cost: number; lat?: number; lng?: number }) => {
    await db.activities.add({ tripId, ...data });
    setSelectedLocation(undefined);
  };

  const handleEditActivity = async (activity: Activity) => {
    // For now, a simple prompt-based edit. Task 10 adds inline editing.
    const newTitle = window.prompt('Edit title:', activity.title);
    if (newTitle !== null && newTitle.trim()) {
      await db.activities.update(activity.id!, { title: newTitle.trim() });
    }
  };

  const handleDeleteActivity = async (activityId: number) => {
    await db.activities.delete(activityId);
  };

  const handleBudgetUpdate = async (newBudget: number) => {
    await db.trips.update(tripId, { budget: newBudget });
  };

  const handleUploadDocument = async (file: File, category: Document['category']) => {
    await db.documents.add({ tripId, name: file.name, type: file.type, data: file, category });
  };

  const handleDownloadDocument = (doc: Document) => {
    const url = URL.createObjectURL(doc.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = doc.name;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDeleteDocument = async (docId: number) => {
    await db.documents.delete(docId);
  };

  return (
    <div className="dashboard-container">
      <header className="trip-details-header">
        <button onClick={() => navigate('/')}>&larr; Back to Trips</button>
        <h1>{trip.name}</h1>
        <div className="view-toggle">
          <button className={viewMode === 'list' ? 'active' : 'inactive'} onClick={() => setViewMode('list')}>List</button>
          <button className={viewMode === 'map' ? 'active' : 'inactive'} onClick={() => setViewMode('map')}>Map</button>
        </div>
      </header>

      <BudgetCard budget={trip.budget || 0} totalSpent={totalSpent} onBudgetUpdate={handleBudgetUpdate} />

      <div className="trip-details-layout">
        <div>
          {viewMode === 'map' && (
            <MapView
              activities={activities || []}
              onLocationSelect={(lat, lng) => setSelectedLocation({ lat, lng })}
            />
          )}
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
            />
          )}
        </div>
        <div>
          <DocumentPanel
            documents={documents || []}
            onUpload={handleUploadDocument}
            onDownload={handleDownloadDocument}
            onDelete={handleDeleteDocument}
          />
        </div>
      </div>
    </div>
  );
};

export default TripDetails;
```

**Step 5: Run all tests and verify build**

Run: `npm test && npm run build`
Expected: All tests pass, build succeeds

**Step 6: Commit**

```bash
git add src/TripDetails.tsx src/TripDetails.css src/__tests__/smoke.test.tsx && git commit -m "refactor: recompose TripDetails as thin orchestrator using extracted components"
```

---

### Task 9: Trip Edit and Delete

**Files:**
- Modify: `src/TripDashboard.tsx`
- Create: `src/__tests__/TripDashboard.test.tsx`
- Modify: `src/TripDetails.tsx` (add trip edit in header)

**Step 1: Write failing tests for trip delete**

Create `src/__tests__/TripDashboard.test.tsx`:
```tsx
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { db } from '../db';
import TripDashboard from '../TripDashboard';

describe('TripDashboard', () => {
  beforeEach(async () => {
    await db.trips.clear();
    await db.activities.clear();
    await db.documents.clear();
  });

  it('renders empty state when no trips exist', async () => {
    render(<MemoryRouter><TripDashboard /></MemoryRouter>);
    expect(await screen.findByText(/no trips yet/i)).toBeInTheDocument();
  });

  it('renders trip cards for existing trips', async () => {
    await db.trips.add({ name: 'Japan 2026', startDate: '2026-03-01', endDate: '2026-03-15' });
    render(<MemoryRouter><TripDashboard /></MemoryRouter>);
    expect(await screen.findByText('Japan 2026')).toBeInTheDocument();
  });

  it('creates a new trip via the form', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><TripDashboard /></MemoryRouter>);

    await user.click(screen.getByText('New Trip'));
    await user.type(screen.getByLabelText(/where are you going/i), 'Paris Trip');
    await user.type(screen.getByLabelText(/start date/i), '2026-06-01');
    await user.type(screen.getByLabelText(/end date/i), '2026-06-10');
    await user.click(screen.getByText('Create Trip'));

    expect(await screen.findByText('Paris Trip')).toBeInTheDocument();
  });

  it('deletes a trip with confirmation', async () => {
    await db.trips.add({ name: 'Delete Me', startDate: '2026-01-01', endDate: '2026-01-05' });
    const user = userEvent.setup();
    render(<MemoryRouter><TripDashboard /></MemoryRouter>);

    expect(await screen.findByText('Delete Me')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /delete/i }));
    await user.click(screen.getByRole('button', { name: /confirm/i }));

    expect(screen.queryByText('Delete Me')).not.toBeInTheDocument();
  });
});
```

**Step 2: Run tests to verify new tests fail**

Run: `npm test`
Expected: Delete test fails (no delete button exists yet)

**Step 3: Add delete button to TripDashboard**

Modify `src/TripDashboard.tsx` to add a delete button on each trip card and import ConfirmDialog. The trip card should have a small delete button that stops propagation (so clicking it doesn't navigate). Add cascading delete of activities and documents.

Updated `src/TripDashboard.tsx`:
```tsx
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import { db } from './db';
import ConfirmDialog from './components/ConfirmDialog';
import './TripDashboard.css';

const TripDashboard: React.FC = () => {
  const navigate = useNavigate();
  const trips = useLiveQuery(() => db.trips.toArray());
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<number | null>(null);

  const addTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !startDate || !endDate) return;
    await db.trips.add({ name, startDate, endDate });
    setName('');
    setStartDate('');
    setEndDate('');
    setShowAddForm(false);
  };

  const deleteTrip = async (tripId: number) => {
    await db.activities.where({ tripId }).delete();
    await db.documents.where({ tripId }).delete();
    await db.trips.delete(tripId);
    setDeleteTarget(null);
  };

  return (
    <div className="dashboard-container">
      <header className="dashboard-header">
        <h1>My Adventures</h1>
        <button onClick={() => setShowAddForm(!showAddForm)}>
          {showAddForm ? 'Cancel' : 'New Trip'}
        </button>
      </header>

      {showAddForm && (
        <form className="add-trip-form" onSubmit={addTrip}>
          <div className="form-group">
            <label htmlFor="tripName">Where are you going?</label>
            <input id="tripName" type="text" placeholder="e.g. Summer in Japan" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="startDate">Start Date</label>
              <input id="startDate" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
            </div>
            <div className="form-group">
              <label htmlFor="endDate">End Date</label>
              <input id="endDate" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} required />
            </div>
          </div>
          <button type="submit" style={{ width: 'fit-content' }}>Create Trip</button>
        </form>
      )}

      <div className="trip-grid">
        {trips?.map((trip) => (
          <div key={trip.id} className="trip-card" onClick={() => navigate(`/trip/${trip.id}`)}>
            <div>
              <h3>{trip.name}</h3>
              <p className="trip-dates">
                {new Date(trip.startDate).toLocaleDateString()} — {new Date(trip.endDate).toLocaleDateString()}
              </p>
            </div>
            <button
              className="trip-delete-btn"
              onClick={(e) => { e.stopPropagation(); setDeleteTarget(trip.id!); }}
            >
              Delete
            </button>
          </div>
        ))}
        {trips?.length === 0 && (
          <div className="empty-state">
            <p>No trips yet. Your next adventure is just a click away!</p>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete trip?"
        message="This will permanently delete the trip and all its activities and documents."
        confirmLabel="Confirm"
        danger
        onConfirm={() => { if (deleteTarget) deleteTrip(deleteTarget); }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};

export default TripDashboard;
```

**Step 4: Add trip-delete-btn style to TripDashboard.css**

Append to `src/TripDashboard.css`:
```css
.trip-delete-btn {
  align-self: flex-end;
  padding: 0.3rem 0.6rem;
  font-size: 0.75rem;
  background: none;
  border: 1px solid var(--border-color);
  color: var(--text-color);
  margin-top: 0.5rem;
}

.trip-delete-btn:hover {
  background: #ef4444;
  color: white;
  border-color: #ef4444;
}
```

**Step 5: Run tests to verify they pass**

Run: `npm test`
Expected: All TripDashboard tests pass

**Step 6: Commit**

```bash
git add src/TripDashboard.tsx src/TripDashboard.css src/__tests__/TripDashboard.test.tsx && git commit -m "feat: add trip delete with cascading removal and confirmation dialog"
```

---

### Task 10: Form Validation

**Files:**
- Modify: `src/TripDashboard.tsx`
- Modify: `src/components/BudgetCard.tsx`
- Modify: `src/__tests__/TripDashboard.test.tsx`
- Modify: `src/__tests__/BudgetCard.test.tsx`

**Step 1: Write failing validation tests**

Add to `src/__tests__/TripDashboard.test.tsx`:
```tsx
it('prevents creating trip with end date before start date', async () => {
  const user = userEvent.setup();
  render(<MemoryRouter><TripDashboard /></MemoryRouter>);

  await user.click(screen.getByText('New Trip'));
  await user.type(screen.getByLabelText(/where are you going/i), 'Bad Trip');
  await user.type(screen.getByLabelText(/start date/i), '2026-06-10');
  await user.type(screen.getByLabelText(/end date/i), '2026-06-01');
  await user.click(screen.getByText('Create Trip'));

  expect(await screen.findByText(/end date must be after start date/i)).toBeInTheDocument();
});
```

Add to `src/__tests__/BudgetCard.test.tsx`:
```tsx
it('prevents saving a negative budget', async () => {
  const user = userEvent.setup();
  const onBudgetUpdate = vi.fn();
  render(<BudgetCard budget={500} totalSpent={100} onBudgetUpdate={onBudgetUpdate} />);

  await user.click(screen.getByRole('button', { name: /edit/i }));
  const input = screen.getByPlaceholderText('Set budget');
  await user.clear(input);
  await user.type(input, '-100');
  await user.click(screen.getByRole('button', { name: /save/i }));

  expect(onBudgetUpdate).not.toHaveBeenCalled();
  expect(screen.getByText(/budget cannot be negative/i)).toBeInTheDocument();
});
```

**Step 2: Run tests to verify they fail**

Run: `npm test`
Expected: Both new validation tests fail

**Step 3: Add date validation to TripDashboard**

In `src/TripDashboard.tsx`, add a `validationError` state and check in `addTrip`:
```tsx
const [validationError, setValidationError] = useState('');

const addTrip = async (e: React.FormEvent) => {
  e.preventDefault();
  if (!name || !startDate || !endDate) return;
  if (endDate < startDate) {
    setValidationError('End date must be after start date');
    return;
  }
  setValidationError('');
  // ... rest of addTrip
};
```

Render the error inside the form:
```tsx
{validationError && <p style={{ color: '#ef4444', margin: 0 }}>{validationError}</p>}
```

**Step 4: Add budget validation to BudgetCard**

In `src/components/BudgetCard.tsx`, add error state and validate in `handleSave`:
```tsx
const [error, setError] = useState('');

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
```

Render below input:
```tsx
{error && <p style={{ color: '#ef4444', margin: '0.25rem 0 0', fontSize: '0.8rem' }}>{error}</p>}
```

**Step 5: Run tests to verify they pass**

Run: `npm test`
Expected: All tests pass

**Step 6: Commit**

```bash
git add src/TripDashboard.tsx src/components/BudgetCard.tsx src/__tests__/TripDashboard.test.tsx src/__tests__/BudgetCard.test.tsx && git commit -m "feat: add form validation for dates and budget"
```

---

### Task 11: Final Verification and Lint

**Step 1: Run full test suite**

Run: `npm test`
Expected: All tests pass

**Step 2: Run linter**

Run: `npm run lint`
Expected: No errors. If there are errors, fix them.

**Step 3: Run production build**

Run: `npm run build`
Expected: Clean build

**Step 4: Manual smoke test**

Run: `npm run dev`
Verify in browser:
- Dashboard loads, can create a trip
- Trip details shows BudgetCard, ActivityForm, ItineraryList, DocumentPanel
- Can edit budget, add activity, delete activity
- Can delete a trip from dashboard
- Map view toggle works
- Date validation works (try end date before start)
- Responsive: resize to mobile width, layout stacks

**Step 5: Final commit if any lint fixes were needed**

```bash
git add -A && git commit -m "chore: lint fixes and final verification"
```
