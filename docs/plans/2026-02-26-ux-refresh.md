# UX/Visual Refresh Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Fix the 6 worst UX pain points (edit modal, toasts, collapsible form, enriched cards, day groups, empty states) and apply visual polish (spacing, card hierarchy, animations, form labels) across the app.

**Architecture:** Component-by-component approach. First build shared infrastructure (Toast context, EditActivityDialog), then update existing components to use them. Visual polish applied alongside functional changes where they touch the same files.

**Tech Stack:** React 19, TypeScript, native `<dialog>`, React Context (for toasts), CSS custom properties. No new dependencies.

---

### Task 1: Toast Notification System

**Files:**
- Create: `src/context/ToastContext.tsx`
- Create: `src/components/Toast.tsx`
- Create: `src/components/Toast.css`
- Modify: `src/main.tsx`

**Step 1: Create ToastContext**

Create `src/context/ToastContext.tsx`:

```tsx
import { createContext, useContext, useState, useCallback } from 'react';
import Toast from '../components/Toast';

interface ToastContextType {
  showToast: (message: string) => void;
}

const ToastContext = createContext<ToastContextType | null>(null);

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [message, setMessage] = useState('');
  const [visible, setVisible] = useState(false);

  const showToast = useCallback((msg: string) => {
    setMessage(msg);
    setVisible(true);
    setTimeout(() => setVisible(false), 3000);
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <Toast message={message} visible={visible} />
    </ToastContext.Provider>
  );
}
```

**Step 2: Create Toast component**

Create `src/components/Toast.tsx`:

```tsx
import './Toast.css';

interface ToastProps {
  message: string;
  visible: boolean;
}

const Toast: React.FC<ToastProps> = ({ message, visible }) => {
  if (!visible) return null;

  return (
    <div className="toast" role="status" aria-live="polite">
      {message}
    </div>
  );
};

export default Toast;
```

**Step 3: Create Toast CSS**

Create `src/components/Toast.css`:

```css
.toast {
  position: fixed;
  bottom: 80px;
  left: 50%;
  transform: translateX(-50%);
  padding: var(--space-3) var(--space-6);
  background: var(--color-text);
  color: var(--color-bg);
  border-radius: var(--radius-full);
  font-size: var(--text-sm);
  font-weight: var(--font-semibold);
  z-index: 2000;
  animation: toastIn var(--transition-normal);
  box-shadow: var(--shadow-lg);
}

@keyframes toastIn {
  from {
    opacity: 0;
    transform: translateX(-50%) translateY(10px);
  }
  to {
    opacity: 1;
    transform: translateX(-50%) translateY(0);
  }
}
```

**Step 4: Wrap app in ToastProvider**

In `src/main.tsx`, import `ToastProvider` and wrap it around the existing tree. Add it inside `ThemeProvider` but outside `App`:

```tsx
import { ToastProvider } from './context/ToastContext'

// In the render:
<ThemeProvider>
  <ToastProvider>
    <App />
  </ToastProvider>
</ThemeProvider>
```

**Step 5: Run lint and build**

Run: `npm run lint && npm run build`
Expected: Lint clean. Build succeeds.

**Step 6: Run tests**

Run: `npm run test`
Expected: All tests pass.

**Step 7: Commit**

```bash
git add src/context/ToastContext.tsx src/components/Toast.tsx src/components/Toast.css src/main.tsx
git commit -m "feat: add toast notification system with context provider

ToastProvider + useToast hook for app-wide toast notifications.
Accessible with role=status and aria-live=polite."
```

---

### Task 2: Edit Activity Dialog

**Files:**
- Create: `src/components/EditActivityDialog.tsx`
- Create: `src/components/EditActivityDialog.css`
- Modify: `src/TripDetails.tsx`

**Step 1: Create EditActivityDialog component**

Create `src/components/EditActivityDialog.tsx`:

```tsx
import { useState, useEffect, useRef } from 'react';
import type { Activity, ActivityCategory } from '../db';
import { ACTIVITY_CATEGORIES } from '../db';
import './EditActivityDialog.css';

interface EditActivityDialogProps {
  activity: Activity | null;
  tripStartDate: string;
  tripEndDate: string;
  onSave: (id: number, updates: Partial<Activity>) => void;
  onClose: () => void;
}

const EditActivityDialog: React.FC<EditActivityDialogProps> = ({ activity, tripStartDate, tripEndDate, onSave, onClose }) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [cost, setCost] = useState('');
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [duration, setDuration] = useState('');
  const [category, setCategory] = useState<ActivityCategory>('Other');

  useEffect(() => {
    if (activity) {
      setTitle(activity.title);
      setDate(activity.date);
      setTime(activity.time || '');
      setCost(String(activity.cost || ''));
      setLocation(activity.location || '');
      setNotes(activity.notes || '');
      setDuration(String(activity.duration || 60));
      setCategory(activity.category || 'Other');
    }
  }, [activity]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (activity && !dialog.open) {
      dialog.showModal();
    } else if (!activity && dialog.open) {
      dialog.close();
    }
  }, [activity]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activity?.id || !title || !date) return;
    onSave(activity.id, {
      title,
      date,
      time,
      cost: Number(cost) || 0,
      location,
      notes,
      duration: Number(duration) || 60,
      category,
    });
  };

  const handleClose = () => {
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      className="edit-activity-dialog"
      aria-labelledby="edit-activity-title"
      onClose={handleClose}
    >
      <h2 id="edit-activity-title">Edit Activity</h2>
      <form onSubmit={handleSubmit} className="edit-activity-form">
        <div className="form-group">
          <label htmlFor="edit-title">Title</label>
          <input id="edit-title" type="text" value={title} onChange={(e) => setTitle(e.target.value)} required />
        </div>
        <div className="form-row">
          <div className="form-group">
            <label htmlFor="edit-date">Date</label>
            <input id="edit-date" type="date" min={tripStartDate} max={tripEndDate} value={date} onChange={(e) => setDate(e.target.value)} required />
          </div>
          <div className="form-group">
            <label htmlFor="edit-time">Time</label>
            <input id="edit-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </div>
          <div className="form-group">
            <label htmlFor="edit-cost">Cost ($)</label>
            <input id="edit-cost" type="number" value={cost} onChange={(e) => setCost(e.target.value)} />
          </div>
        </div>
        <div className="form-row">
          <div className="form-group">
            <label htmlFor="edit-location">Location</label>
            <input id="edit-location" type="text" value={location} onChange={(e) => setLocation(e.target.value)} />
          </div>
          <div className="form-group">
            <label htmlFor="edit-duration">Duration (min)</label>
            <input id="edit-duration" type="number" min="1" value={duration} onChange={(e) => setDuration(e.target.value)} />
          </div>
          <div className="form-group">
            <label htmlFor="edit-category">Category</label>
            <select id="edit-category" value={category} onChange={(e) => setCategory(e.target.value as ActivityCategory)}>
              {ACTIVITY_CATEGORIES.map(cat => <option key={cat} value={cat}>{cat}</option>)}
            </select>
          </div>
        </div>
        <div className="form-group">
          <label htmlFor="edit-notes">Notes</label>
          <textarea id="edit-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
        </div>
        <div className="edit-activity-actions">
          <button type="button" className="cancel-btn" onClick={() => dialogRef.current?.close()}>Cancel</button>
          <button type="submit">Save Changes</button>
        </div>
      </form>
    </dialog>
  );
};

export default EditActivityDialog;
```

**Step 2: Create EditActivityDialog CSS**

Create `src/components/EditActivityDialog.css`:

```css
.edit-activity-dialog {
  background: var(--color-bg-elevated);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  padding: var(--space-6);
  max-width: 560px;
  width: 90%;
  box-shadow: var(--shadow-xl);
  animation: scaleIn var(--transition-normal);
}

.edit-activity-dialog::backdrop {
  background: var(--color-overlay);
  animation: fadeIn var(--transition-fast);
}

.edit-activity-dialog h2 {
  margin: 0 0 var(--space-4) 0;
}

.edit-activity-form {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.edit-activity-actions {
  display: flex;
  gap: var(--space-3);
  justify-content: flex-end;
  margin-top: var(--space-2);
}

@keyframes scaleIn {
  from { opacity: 0; transform: scale(0.95); }
  to { opacity: 1; transform: scale(1); }
}

@keyframes fadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}
```

**Step 3: Wire up EditActivityDialog in TripDetails**

In `src/TripDetails.tsx`:

1. Add import: `import EditActivityDialog from './components/EditActivityDialog';`
2. Add state: `const [editingActivity, setEditingActivity] = useState<Activity | null>(null);`
3. Replace `handleEditActivity`:

```tsx
  const handleEditActivity = (activity: Activity) => {
    setEditingActivity(activity);
  };

  const handleSaveActivity = async (id: number, updates: Partial<Activity>) => {
    await db.activities.update(id, updates);
    setEditingActivity(null);
  };
```

4. Add the dialog before the closing `</div>` of `dashboard-container`, after `<BottomNav>`:

```tsx
      <EditActivityDialog
        activity={editingActivity}
        tripStartDate={trip.startDate}
        tripEndDate={trip.endDate}
        onSave={handleSaveActivity}
        onClose={() => setEditingActivity(null)}
      />
```

5. Remove the import of `Activity` type if it's already imported via the existing `import type { Activity, Document, ActivityCategory } from './db';` — keep it.

**Step 4: Run tests, lint, build**

Run: `npm run test && npm run lint && npm run build`
Expected: All tests pass. Lint clean. Build succeeds.

**Step 5: Commit**

```bash
git add src/components/EditActivityDialog.tsx src/components/EditActivityDialog.css src/TripDetails.tsx
git commit -m "feat: replace window.prompt with full edit activity dialog

Native <dialog> with all activity fields pre-filled. Accessible with
aria-labelledby, focus trap, and escape to close."
```

---

### Task 3: Collapsible Activity Form

**Files:**
- Modify: `src/components/ActivityForm.tsx`
- Modify: `src/components/ActivityForm.css`

**Step 1: Add collapse state to ActivityForm**

In `src/components/ActivityForm.tsx`, add a collapsed state and toggle:

1. Add state: `const [collapsed, setCollapsed] = useState(true);`
2. Modify `handleSubmit` to collapse after successful submission — add `setCollapsed(true);` after the field resets.
3. Wrap the form in a conditional and add a toggle button:

Replace the return JSX with:

```tsx
  return (
    <section className="activity-form-section">
      {collapsed ? (
        <button className="add-activity-toggle" onClick={() => setCollapsed(false)}>
          + Add Activity
        </button>
      ) : (
        <>
          <div className="activity-form-header">
            <h2>Add Activity</h2>
            <button className="cancel-btn activity-form-cancel" onClick={() => setCollapsed(true)}>Cancel</button>
          </div>
          <form onSubmit={handleSubmit} className="add-trip-form activity-form">
            {/* ... all existing form fields unchanged ... */}
          </form>
        </>
      )}
    </section>
  );
```

Keep ALL existing form fields exactly as they are inside the `<form>`. Only the wrapping structure changes.

**Step 2: Add CSS for collapsible form**

Add to `src/components/ActivityForm.css`:

```css
.activity-form-section {
  margin-bottom: var(--space-4);
}

.add-activity-toggle {
  width: 100%;
  padding: var(--space-3) var(--space-4);
  background: var(--color-surface);
  border: 2px dashed var(--color-border);
  color: var(--color-primary);
  font-size: var(--text-sm);
  font-weight: var(--font-semibold);
  border-radius: var(--radius-lg);
  cursor: pointer;
  transition: background-color var(--transition-fast),
              border-color var(--transition-fast);
}

.add-activity-toggle:hover {
  background: var(--color-primary-light);
  border-color: var(--color-primary);
}

.activity-form-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: var(--space-3);
}

.activity-form-header h2 {
  margin: 0;
}

.activity-form-cancel {
  padding: var(--space-1) var(--space-3);
  font-size: var(--text-xs);
}
```

**Step 3: Run tests, lint, build**

Run: `npm run test && npm run lint && npm run build`
Expected: All tests pass. The ActivityForm tests render the component directly — they'll need to click the toggle button first. Check if tests fail and fix by adding a click on the "Add Activity" button before interacting with form fields.

**Step 4: Commit**

```bash
git add src/components/ActivityForm.tsx src/components/ActivityForm.css
git commit -m "ux: make activity form collapsible by default

Form starts collapsed showing 'Add Activity' button. Expands on click,
collapses after successful submission. Keeps itinerary front and center."
```

---

### Task 4: Enriched Trip Cards

**Files:**
- Modify: `src/TripDashboard.tsx`
- Modify: `src/TripDashboard.css`

**Step 1: Fetch activity counts and display on cards**

In `src/TripDashboard.tsx`:

1. Add a `useLiveQuery` for activity counts per trip. After the existing `trips` query, add:

```tsx
  const activityCounts = useLiveQuery(async () => {
    if (!trips) return {};
    const counts: Record<number, number> = {};
    for (const trip of trips) {
      if (trip.id) counts[trip.id] = await db.activities.where({ tripId: trip.id }).count();
    }
    return counts;
  }, [trips]);
```

2. Add a helper to determine trip status (for the colored border):

```tsx
  const getTripStatus = (trip: { startDate: string; endDate: string }) => {
    const today = new Date().toISOString().split('T')[0];
    if (today < trip.startDate) return 'upcoming';
    if (today > trip.endDate) return 'past';
    return 'active';
  };
```

3. Update the trip card markup. Replace the `<article>` content:

```tsx
          <article key={trip.id} className={`trip-card trip-card--${getTripStatus(trip)}`}>
            <Link to={`/trip/${trip.id}`} className="trip-card-link">
              <h3>{trip.name}</h3>
              {trip.destination && <p className="trip-destination">{trip.destination}</p>}
              <p className="trip-dates">
                {new Date(trip.startDate).toLocaleDateString()} — {new Date(trip.endDate).toLocaleDateString()}
              </p>
              <div className="trip-card-meta">
                {activityCounts?.[trip.id!] !== undefined && (
                  <span className="trip-meta-item">{activityCounts[trip.id!]} activities</span>
                )}
                {trip.budget ? <span className="trip-meta-item">${trip.budget} budget</span> : null}
              </div>
            </Link>
            <button
              className="trip-delete-btn"
              onClick={() => setDeleteTarget(trip.id!)}
              aria-label={`Delete ${trip.name}`}
            >
              ×
            </button>
          </article>
```

**Step 2: Add card status styles**

Add to `src/TripDashboard.css`:

```css
.trip-card--upcoming {
  border-top: 3px solid var(--color-primary);
}

.trip-card--active {
  border-top: 3px solid var(--color-success);
}

.trip-card--past {
  border-top: 3px solid var(--color-text-muted);
}

.trip-destination {
  font-size: var(--text-sm);
  color: var(--color-text-secondary);
  margin: 0 0 var(--space-1) 0;
}

.trip-card-meta {
  display: flex;
  gap: var(--space-3);
  margin-top: var(--space-2);
}

.trip-meta-item {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}
```

Also update `.trip-delete-btn` to be a circular icon button:

```css
.trip-delete-btn {
  position: absolute;
  top: var(--space-3);
  right: var(--space-3);
  width: 28px;
  height: 28px;
  padding: 0;
  font-size: var(--text-base);
  line-height: 1;
  background: transparent;
  border: 1px solid transparent;
  color: var(--color-text-muted);
  border-radius: var(--radius-full);
  display: flex;
  align-items: center;
  justify-content: center;
}
```

And make `.trip-card` position relative:

Add `position: relative;` to the `.trip-card` rule.

**Step 3: Run tests, lint, build**

Run: `npm run test && npm run lint && npm run build`
Expected: All tests pass.

**Step 4: Commit**

```bash
git add src/TripDashboard.tsx src/TripDashboard.css
git commit -m "ux: enrich trip cards with destination, activity count, and status

Cards now show destination, activity count, budget info. Colored top
border indicates trip status (upcoming=blue, active=green, past=gray).
Delete button restyled as compact icon."
```

---

### Task 5: Day Group Styling

**Files:**
- Modify: `src/components/ItineraryList.tsx`
- Modify: `src/components/ItineraryList.css`

**Step 1: Update day group markup in ItineraryList**

In `src/components/ItineraryList.tsx`, find the day group rendering (inside the `.map(([date, dayActivities])` block). Update the `<div key={date} className="day-group">` content:

Replace the `<h3>` with a styled date header:

```tsx
            <div key={date} className="day-group">
              <div className="day-group-header">
                <span className="day-group-date">
                  {new Date(date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
                </span>
                <span className="day-group-count">{dayActivities.length} {dayActivities.length === 1 ? 'activity' : 'activities'}</span>
                {dayActivities.filter(a => a.lat && a.lng).length >= 2 && (
                  <button
                    className="optimize-route-btn"
                    onClick={() => handleOptimizeDay(date, dayActivities)}
                  >
                    Optimize Route
                  </button>
                )}
              </div>
```

Remove the standalone `<h3>` and `{dayActivities.filter...}` optimize button that are currently separate — they're now inside `day-group-header`.

**Step 2: Add day group CSS**

Add/replace in `src/components/ItineraryList.css`:

```css
.day-group {
  margin-bottom: var(--space-6);
  padding-left: var(--space-4);
  border-left: 3px solid var(--color-primary-light);
}

.day-group-header {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  margin-bottom: var(--space-3);
}

.day-group-date {
  font-size: var(--text-sm);
  font-weight: var(--font-bold);
  color: var(--color-text);
  background: var(--color-primary-light);
  padding: var(--space-1) var(--space-3);
  border-radius: var(--radius-full);
}

.day-group-count {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}
```

**Step 3: Add category left border to activity items**

In `src/components/ItineraryList.tsx`, pass the category color as a CSS variable to the activity item. In `SortableActivityCard`, update the style:

```tsx
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    borderLeft: activity.category && activity.category !== 'Other'
      ? `3px solid ${CATEGORY_COLORS[activity.category]}`
      : undefined,
  };
```

**Step 4: Run tests, lint, build**

Run: `npm run test && npm run lint && npm run build`
Expected: All tests pass.

**Step 5: Commit**

```bash
git add src/components/ItineraryList.tsx src/components/ItineraryList.css
git commit -m "ux: style day groups with date badges and category borders

Day groups get styled headers with date pill, activity count, and
left border accent. Activity cards show category color as left border."
```

---

### Task 6: Better Empty States

**Files:**
- Modify: `src/TripDashboard.tsx`
- Modify: `src/TripDashboard.css`
- Modify: `src/components/ItineraryList.tsx`
- Modify: `src/components/ItineraryList.css`
- Modify: `src/components/DocumentPanel.tsx`
- Modify: `src/components/DocumentPanel.css`

**Step 1: Update dashboard empty state**

In `src/TripDashboard.tsx`, replace the empty state block:

```tsx
        {trips?.length === 0 && (
          <div className="empty-state">
            <div className="empty-state-icon">🌍</div>
            <h2>No trips yet</h2>
            <p>Your next adventure is just a click away!</p>
            <button onClick={() => setShowAddForm(true)}>Create Your First Trip</button>
          </div>
        )}
```

**Step 2: Update itinerary empty state**

In `src/components/ItineraryList.tsx`, replace the empty activities return:

```tsx
  if (!activities.length) {
    return (
      <div className="empty-activities">
        <p>Your itinerary is empty</p>
        <p className="empty-activities-hint">Add your first activity to start planning!</p>
      </div>
    );
  }
```

**Step 3: Update documents empty state**

In `src/components/DocumentPanel.tsx`, replace the empty documents line:

```tsx
        {!documents.length && (
          <div className="empty-documents">
            <p>No documents yet</p>
            <p className="empty-documents-hint">Upload boarding passes, hotel confirmations, or any travel documents (PDF, images).</p>
          </div>
        )}
```

**Step 4: Add empty state CSS**

Add to `src/TripDashboard.css`:

```css
.empty-state-icon {
  font-size: 3rem;
  margin-bottom: var(--space-3);
}

.empty-state h2 {
  margin: 0 0 var(--space-2) 0;
  color: var(--color-text);
}
```

Add to `src/components/ItineraryList.css`:

```css
.empty-activities {
  text-align: center;
  padding: var(--space-8) var(--space-4);
  color: var(--color-text-muted);
}

.empty-activities p {
  margin: 0;
}

.empty-activities-hint {
  font-size: var(--text-sm);
  margin-top: var(--space-2) !important;
}
```

Update `src/components/DocumentPanel.css` (read the file first to find the right location):

```css
.empty-documents {
  text-align: center;
  padding: var(--space-6) var(--space-4);
  color: var(--color-text-muted);
}

.empty-documents p {
  margin: 0;
}

.empty-documents-hint {
  font-size: var(--text-sm);
  margin-top: var(--space-2) !important;
}
```

**Step 5: Run tests, lint, build**

Run: `npm run test && npm run lint && npm run build`
Expected: All tests pass. The TripDashboard test checks for `/no trips yet/i` — the new empty state includes "No trips yet" so it still matches.

**Step 6: Commit**

```bash
git add src/TripDashboard.tsx src/TripDashboard.css src/components/ItineraryList.tsx src/components/ItineraryList.css src/components/DocumentPanel.tsx src/components/DocumentPanel.css
git commit -m "ux: improve empty states with guidance and CTAs

Dashboard: icon + CTA button. Itinerary: encouraging hint text.
Documents: file type guidance."
```

---

### Task 7: Wire Toast into User Actions

**Files:**
- Modify: `src/TripDetails.tsx`
- Modify: `src/TripDashboard.tsx`
- Modify: `src/components/ExportButton.tsx`

**Step 1: Add toasts to TripDetails**

In `src/TripDetails.tsx`:

1. Import: `import { useToast } from './context/ToastContext';`
2. Inside the component: `const { showToast } = useToast();`
3. Add toast calls:
   - In `handleAddActivity`, after `await db.activities.add(...)`: `showToast('Activity added');`
   - In `handleSaveActivity`, after `await db.activities.update(...)`: `showToast('Activity updated');`
   - In `handleDeleteActivity`, after `await db.activities.delete(...)`: `showToast('Activity deleted');`
   - In `handleUploadDocument`, after `await db.documents.add(...)`: `showToast('Document uploaded');`
   - In `handleDeleteDocument`, after `await db.documents.delete(...)`: `showToast('Document deleted');`

**Step 2: Add toasts to TripDashboard**

In `src/TripDashboard.tsx`:

1. Import: `import { useToast } from './context/ToastContext';`
2. Inside the component: `const { showToast } = useToast();`
3. Add toast calls:
   - In `addTrip`, after `await db.trips.add(...)`: `showToast('Trip created!');`
   - In `deleteTrip`, after deleting: `showToast('Trip deleted');`

**Step 3: Replace ExportButton inline toast with shared toast**

In `src/components/ExportButton.tsx`:

1. Import: `import { useToast } from '../context/ToastContext';`
2. Inside the component: `const { showToast } = useToast();`
3. Remove the `[toast, setToast]` state and the `showToast` local function.
4. Remove the `{toast && <div className="export-toast"...>}` JSX.
5. The existing calls to `showToast('Link copied to clipboard!')` and `showToast('Could not copy link')` now use the context version.

**Step 4: Run tests, lint, build**

Run: `npm run test && npm run lint && npm run build`
Expected: All tests pass. If TripDashboard or TripDetails tests fail because `useToast` is called outside `ToastProvider`, wrap test renders in `<ToastProvider>`.

**Step 5: Commit**

```bash
git add src/TripDetails.tsx src/TripDashboard.tsx src/components/ExportButton.tsx
git commit -m "ux: add toast feedback on all user actions

Activity add/edit/delete, trip create/delete, document upload/delete,
and export actions all show toast notifications. Replaces ExportButton
inline toast with shared context."
```

---

### Task 8: Visual Polish — Spacing and Layout

**Files:**
- Modify: `src/tokens.css`
- Modify: `src/TripDashboard.css`
- Modify: `src/TripDetails.css`
- Modify: `src/components/BudgetCard.css`
- Modify: `src/components/BottomNav.css`

**Step 1: Increase max-width**

In `src/tokens.css`, change `--max-width` from `1024px` to `1120px`.

**Step 2: Improve dashboard spacing**

In `src/TripDashboard.css`, update `.dashboard-container` padding:

```css
.dashboard-container {
  padding: var(--space-8) var(--space-10);
  max-width: var(--max-width);
  margin: 0 auto;
}
```

Update `.trip-grid` gap:

```css
.trip-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: var(--space-6);
}
```

**Step 3: Improve TripDetails spacing**

In `src/TripDetails.css`, increase layout gap:

```css
.trip-details-layout {
  display: grid;
  grid-template-columns: 1.5fr 1fr;
  gap: var(--space-8);
}
```

**Step 4: Improve BudgetCard**

In `src/components/BudgetCard.css`, increase padding and progress bar height:

Update `.budget-card`:
- Change `margin-bottom: var(--space-6)` to `margin-bottom: var(--space-8)`

Update `.budget-bar`:
- Change `height: 6px` to `height: 8px`

**Step 5: Increase BottomNav font**

In `src/components/BottomNav.css`, change `.bottom-nav-item` `font-size: 10px` to `font-size: 11px`.

**Step 6: Run tests, lint, build**

Run: `npm run test && npm run lint && npm run build`
Expected: All tests pass.

**Step 7: Commit**

```bash
git add src/tokens.css src/TripDashboard.css src/TripDetails.css src/components/BudgetCard.css src/components/BottomNav.css
git commit -m "style: improve spacing, layout, and visual breathing room

Wider max-width, more grid gap, larger budget bar, better padding,
bigger bottom nav font."
```

---

### Task 9: Visual Polish — Form Labels and Focus

**Files:**
- Modify: `src/TripDashboard.css`

**Step 1: Change form labels from uppercase to sentence case**

In `src/TripDashboard.css`, update `.form-group label`:

```css
.form-group label {
  font-size: var(--text-xs);
  font-weight: var(--font-semibold);
  color: var(--color-text-secondary);
  letter-spacing: 0.01em;
}
```

Remove the `text-transform: uppercase;` and reduce `letter-spacing` from `0.05em` to `0.01em`.

**Step 2: Run tests, lint, build**

Run: `npm run test && npm run lint && npm run build`
Expected: All tests pass.

**Step 3: Commit**

```bash
git add src/TripDashboard.css
git commit -m "style: change form labels to sentence case

Removes text-transform: uppercase from form labels for a calmer,
more readable appearance."
```

---

### Task 10: Final Verification

**Step 1: Run full test suite**

Run: `npm run test`
Expected: All tests pass (74+).

**Step 2: Run lint**

Run: `npm run lint`
Expected: Clean, no errors.

**Step 3: Run production build**

Run: `npm run build`
Expected: Build succeeds.

**Step 4: Visual QA**

Run: `npm run dev`

Check in browser:
- Dashboard: trip cards show activity count, destination, colored border
- Create a trip: toast says "Trip created!"
- Trip details: activity form collapsed by default, "Add Activity" button visible
- Expand form, add activity: form collapses, toast says "Activity added"
- Click Edit on an activity: full edit dialog opens with pre-filled fields
- Day groups have styled date headers with left border
- Empty states show guidance text
- Spacing feels comfortable, not cramped
- Dark mode: all changes look correct
