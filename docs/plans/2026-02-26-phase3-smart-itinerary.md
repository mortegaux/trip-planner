# Phase 3: Smart Itinerary — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Transform the static activity list into an interactive, intelligent itinerary planner with drag-and-drop reordering, time conflict detection, route optimization, enhanced activity fields, and multi-currency support.

**Architecture:** dnd-kit with per-day SortableContexts for cross-day drag-and-drop. Pure client-side algorithms for conflict detection (time overlap) and route optimization (nearest-neighbor Haversine). Free exchange rate API (`open.er-api.com`) with offline caching for multi-currency. Dexie v6 schema migration adds `sortOrder`, `duration`, and `category` to activities, and currency fields to trips.

**Tech Stack:** @dnd-kit/core, @dnd-kit/sortable, @dnd-kit/utilities, Dexie v6 migration

---

### Task 1: Install dnd-kit & Schema Migration (Dexie v6)

**Files:**
- Modify: `package.json`
- Modify: `src/db.ts`

**Step 1: Install dnd-kit packages**

Run:
```bash
npm install @dnd-kit/core @dnd-kit/sortable @dnd-kit/utilities
```

**Step 2: Update TypeScript interfaces in `src/db.ts`**

Add new fields to the `Activity` interface:
```ts
export interface Activity {
  id?: number;
  tripId: number;
  title: string;
  time?: string;
  location?: string;
  notes?: string;
  date: string;
  cost?: number;
  currency?: string;
  lat?: number;
  lng?: number;
  sortOrder?: number;
  duration?: number;
  category?: 'Food' | 'Transport' | 'Sightseeing' | 'Shopping' | 'Accommodation' | 'Other';
}
```

Add new fields to the `Trip` interface:
```ts
export interface Trip {
  id?: number;
  name: string;
  startDate: string;
  endDate: string;
  destination?: string;
  budget?: number;
  currency?: string;
  homeCurrency?: string;
  exchangeRate?: number;
}
```

Export the category type for reuse:
```ts
export type ActivityCategory = 'Food' | 'Transport' | 'Sightseeing' | 'Shopping' | 'Accommodation' | 'Other';
export const ACTIVITY_CATEGORIES: ActivityCategory[] = ['Food', 'Transport', 'Sightseeing', 'Shopping', 'Accommodation', 'Other'];
```

**Step 3: Add Dexie v6 schema migration**

Keep the v5 definition and add v6 after it. The v6 stores definition is identical (no new indexed fields), but add an upgrade function to set defaults on existing records:

```ts
db.version(5).stores({
  trips: '++id, name, startDate, endDate',
  activities: '++id, tripId, date',
  documents: '++id, tripId, category'
});

db.version(6).stores({
  trips: '++id, name, startDate, endDate',
  activities: '++id, tripId, date',
  documents: '++id, tripId, category'
}).upgrade(tx => {
  return tx.table('activities').toCollection().modify(activity => {
    if (activity.sortOrder === undefined) activity.sortOrder = 0;
    if (activity.duration === undefined) activity.duration = 60;
    if (activity.category === undefined) activity.category = 'Other';
  });
});
```

**Step 4: Verify the build**

Run: `npm run build`
Expected: Clean build.

**Step 5: Run existing tests**

Run: `npm run test`
Expected: All 37 tests pass.

**Step 6: Commit**

```bash
git add package.json package-lock.json src/db.ts
git commit -m "feat: add dnd-kit packages and Dexie v6 schema migration

Add sortOrder, duration, category to Activity.
Add currency, homeCurrency, exchangeRate to Trip.
Upgrade function sets defaults on existing records."
```

---

### Task 2: Activity Form Enhancements — New Fields

**Files:**
- Modify: `src/components/ActivityForm.tsx`
- Modify: `src/components/ActivityForm.css`
- Modify: `src/TripDetails.tsx`

**Step 1: Update the ActivityFormData interface and form**

In `src/components/ActivityForm.tsx`, update the `ActivityFormData` interface to include the new fields:

```ts
interface ActivityFormData {
  title: string;
  date: string;
  time: string;
  cost: number;
  lat: number | undefined;
  lng: number | undefined;
  location: string;
  notes: string;
  duration: number;
  category: ActivityCategory;
}
```

Import the category types at the top:
```ts
import type { ActivityCategory } from '../db';
import { ACTIVITY_CATEGORIES } from '../db';
```

Add state for new fields:
```ts
const [location, setLocation] = useState('');
const [notes, setNotes] = useState('');
const [duration, setDuration] = useState('60');
const [category, setCategory] = useState<ActivityCategory>('Other');
```

Update `handleSubmit` to include new fields and reset them:
```ts
onSubmit({
  title, date, time,
  cost: Number(cost) || 0,
  lat: selectedLocation?.lat,
  lng: selectedLocation?.lng,
  location, notes,
  duration: Number(duration) || 60,
  category,
});
setLocation(''); setNotes(''); setDuration('60'); setCategory('Other');
```

Add form fields after the existing form-row (Date/Time/Cost row):
- A new form-row with: Location (text input), Duration (number input, min="1", placeholder="60 min")
- A new form-row with: Category (select from ACTIVITY_CATEGORIES), Notes (textarea)

```tsx
<div className="form-row">
  <div className="form-group">
    <label htmlFor="activity-location">Location</label>
    <input id="activity-location" type="text" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Senso-ji Temple" />
  </div>
  <div className="form-group">
    <label htmlFor="activity-duration">Duration (min)</label>
    <input id="activity-duration" type="number" min="1" value={duration} onChange={(e) => setDuration(e.target.value)} placeholder="60" />
  </div>
  <div className="form-group">
    <label htmlFor="activity-category">Category</label>
    <select id="activity-category" value={category} onChange={(e) => setCategory(e.target.value as ActivityCategory)}>
      {ACTIVITY_CATEGORIES.map(cat => <option key={cat} value={cat}>{cat}</option>)}
    </select>
  </div>
</div>
<div className="form-group">
  <label htmlFor="activity-notes">Notes</label>
  <textarea id="activity-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="Optional notes..." />
</div>
```

**Step 2: Add textarea styles to `src/components/ActivityForm.css`**

Append:
```css
.activity-form textarea {
  resize: vertical;
  min-height: 60px;
}
```

**Step 3: Update `src/TripDetails.tsx` handleAddActivity**

Update to pass new fields through to the database:

```ts
const handleAddActivity = async (data: { title: string; date: string; time: string; cost: number; lat?: number; lng?: number; location: string; notes: string; duration: number; category: ActivityCategory }) => {
  const dayActivities = activities?.filter(a => a.date === data.date) || [];
  const maxSort = dayActivities.reduce((max, a) => Math.max(max, a.sortOrder ?? 0), -1);
  await db.activities.add({ tripId, ...data, sortOrder: maxSort + 1 });
  setSelectedLocation(undefined);
};
```

Add the import at the top:
```ts
import type { Activity, Document, ActivityCategory } from './db';
```

**Step 4: Run tests and build**

Run: `npm run test && npm run build`
Expected: All tests pass. Build succeeds. Existing ActivityForm tests may need minor adjustments if they check the form structure.

**Step 5: Commit**

```bash
git add src/components/ActivityForm.tsx src/components/ActivityForm.css src/TripDetails.tsx
git commit -m "feat: add location, notes, duration, and category fields to activity form"
```

---

### Task 3: Enhanced Activity Card Display

**Files:**
- Modify: `src/components/ItineraryList.tsx`
- Modify: `src/components/ItineraryList.css`

**Step 1: Create category color map**

Add at the top of `ItineraryList.tsx`:
```ts
const CATEGORY_COLORS: Record<string, string> = {
  Food: 'var(--color-warning)',
  Transport: 'var(--color-text-muted)',
  Sightseeing: 'var(--color-primary)',
  Shopping: 'var(--color-success)',
  Accommodation: '#8b5cf6',
  Other: 'var(--color-border-strong)',
};
```

**Step 2: Update the activity card JSX**

Replace the inner card content to show category badge, location, notes, and duration:

```tsx
<div key={activity.id} className="trip-card activity-item" data-testid="activity-item">
  <div className="activity-item-content">
    <div className="activity-item-left">
      {activity.category && activity.category !== 'Other' && (
        <span className="category-badge" style={{ background: CATEGORY_COLORS[activity.category] }}>
          {activity.category}
        </span>
      )}
      <strong>{activity.title}</strong>
      {activity.location && <span className="activity-location">{activity.location}</span>}
      {activity.notes && <p className="activity-notes">{activity.notes}</p>}
    </div>
    <div className="activity-item-info">
      {activity.cost ? <span className="activity-cost">${activity.cost}</span> : null}
      <span className="activity-time">
        {activity.time}
        {activity.duration && activity.duration !== 60 && <span className="activity-duration"> ({activity.duration}m)</span>}
      </span>
      <div className="activity-actions">
        <button onClick={() => onEdit(activity)}>Edit</button>
        <button className="delete-btn" onClick={() => setDeleteTarget(activity.id!)}>Delete</button>
      </div>
    </div>
  </div>
</div>
```

**Step 3: Update sort to use sortOrder**

Change the day activities sort (line 33) from:
```ts
dayActivities.sort((a, b) => (a.time || '').localeCompare(b.time || ''))
```
to:
```ts
dayActivities.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || (a.time || '').localeCompare(b.time || ''))
```

**Step 4: Add CSS for new elements in `src/components/ItineraryList.css`**

Append:
```css
.activity-item-left {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  min-width: 0;
}

.category-badge {
  display: inline-block;
  padding: 1px var(--space-2);
  border-radius: var(--radius-full);
  font-size: var(--text-xs);
  font-weight: var(--font-semibold);
  color: white;
  width: fit-content;
}

.activity-notes {
  font-size: var(--text-xs);
  color: var(--color-text-secondary);
  margin: 0;
  max-width: 300px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.activity-duration {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}
```

**Step 5: Run tests and build**

Run: `npm run test && npm run build`
Expected: All tests pass. Build succeeds.

**Step 6: Commit**

```bash
git add src/components/ItineraryList.tsx src/components/ItineraryList.css
git commit -m "feat: show category badge, location, notes, and duration on activity cards"
```

---

### Task 4: Drag-and-Drop — dnd-kit Integration

**Files:**
- Modify: `src/components/ItineraryList.tsx`
- Modify: `src/components/ItineraryList.css`

This is the most complex task. The ItineraryList component needs to:
1. Wrap in `DndContext`
2. Create `SortableContext` per day group
3. Make each activity card a `useSortable` item
4. Handle `onDragEnd` for within-day reorder and cross-day moves

**Step 1: Add dnd-kit imports**

```ts
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragOverlay,
} from '@dnd-kit/core';
import type { DragStartEvent, DragEndEvent, DragOverEvent } from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
```

**Step 2: Add new props for reorder and move callbacks**

Update the ItineraryListProps interface:
```ts
interface ItineraryListProps {
  activities: Activity[];
  onDelete: (id: number) => void;
  onEdit: (activity: Activity) => void;
  onReorder: (activityId: number, newSortOrder: number, targetDate?: string) => void;
}
```

**Step 3: Create a SortableActivityCard sub-component**

Extract the activity card into a component that uses `useSortable`:

```tsx
const SortableActivityCard: React.FC<{
  activity: Activity;
  onEdit: (activity: Activity) => void;
  onDelete: (id: number) => void;
}> = ({ activity, onEdit, onDelete }) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: activity.id! });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div ref={setNodeRef} style={style} className="trip-card activity-item" data-testid="activity-item">
      <div className="activity-item-content">
        <div className="drag-handle" {...attributes} {...listeners}>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
            <circle cx="5" cy="3" r="1.5" />
            <circle cx="11" cy="3" r="1.5" />
            <circle cx="5" cy="8" r="1.5" />
            <circle cx="11" cy="8" r="1.5" />
            <circle cx="5" cy="13" r="1.5" />
            <circle cx="11" cy="13" r="1.5" />
          </svg>
        </div>
        <div className="activity-item-left">
          {activity.category && activity.category !== 'Other' && (
            <span className="category-badge" style={{ background: CATEGORY_COLORS[activity.category] }}>
              {activity.category}
            </span>
          )}
          <strong>{activity.title}</strong>
          {activity.location && <span className="activity-location">{activity.location}</span>}
          {activity.notes && <p className="activity-notes">{activity.notes}</p>}
        </div>
        <div className="activity-item-info">
          {activity.cost ? <span className="activity-cost">${activity.cost}</span> : null}
          <span className="activity-time">
            {activity.time}
            {activity.duration && activity.duration !== 60 && <span className="activity-duration"> ({activity.duration}m)</span>}
          </span>
          <div className="activity-actions">
            <button onClick={() => onEdit(activity)}>Edit</button>
            <button className="delete-btn" onClick={() => onDelete(activity.id!)}>Delete</button>
          </div>
        </div>
      </div>
    </div>
  );
};
```

**Step 4: Rewrite ItineraryList to use DndContext**

The main component wraps everything in `DndContext` with sensors for pointer and keyboard. Each day group is a `SortableContext` using the activity IDs for that day. The `onDragEnd` handler determines if the drop is within-day or cross-day and calls `onReorder` accordingly.

Key logic in `onDragEnd`:
```ts
const handleDragEnd = (event: DragEndEvent) => {
  const { active, over } = event;
  if (!over || active.id === over.id) return;

  const activeActivity = activities.find(a => a.id === Number(active.id));
  const overActivity = activities.find(a => a.id === Number(over.id));
  if (!activeActivity || !overActivity) return;

  const targetDate = overActivity.date;
  const targetDayActivities = activities
    .filter(a => a.date === targetDate && a.id !== activeActivity.id)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

  const overIndex = targetDayActivities.findIndex(a => a.id === overActivity.id);
  const newSortOrder = overIndex >= 0 ? overIndex : targetDayActivities.length;

  onReorder(activeActivity.id!, newSortOrder, targetDate !== activeActivity.date ? targetDate : undefined);
};
```

**Step 5: Add onReorder handler in `src/TripDetails.tsx`**

```ts
const handleReorderActivity = async (activityId: number, newSortOrder: number, targetDate?: string) => {
  const activity = activities?.find(a => a.id === activityId);
  if (!activity) return;

  const date = targetDate || activity.date;

  // Get activities for the target day, excluding the moved one
  const dayActivities = (activities || [])
    .filter(a => a.date === date && a.id !== activityId)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

  // Insert at new position
  dayActivities.splice(newSortOrder, 0, { ...activity, date, sortOrder: newSortOrder });

  // Batch update all sortOrders for the day
  await db.transaction('rw', db.activities, async () => {
    for (let i = 0; i < dayActivities.length; i++) {
      await db.activities.update(dayActivities[i].id!, { sortOrder: i, date: dayActivities[i].date });
    }
    // If cross-day, also reindex the source day
    if (targetDate && targetDate !== activity.date) {
      const sourceDayActivities = (activities || [])
        .filter(a => a.date === activity.date && a.id !== activityId)
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
      for (let i = 0; i < sourceDayActivities.length; i++) {
        await db.activities.update(sourceDayActivities[i].id!, { sortOrder: i });
      }
    }
  });
};
```

Pass it to ItineraryList:
```tsx
<ItineraryList
  activities={activities || []}
  onDelete={handleDeleteActivity}
  onEdit={handleEditActivity}
  onReorder={handleReorderActivity}
/>
```

**Step 6: Add drag handle CSS to `src/components/ItineraryList.css`**

```css
.drag-handle {
  cursor: grab;
  color: var(--color-text-muted);
  padding: var(--space-1);
  display: flex;
  align-items: center;
  flex-shrink: 0;
  touch-action: none;
}

.drag-handle:active {
  cursor: grabbing;
}

.activity-item-content {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}
```

Update the `.activity-item-content` rule — remove `justify-content: space-between` since the drag handle is now the first child, the left content takes flex-grow, and the info section stays right-aligned. Add `flex: 1` to `.activity-item-left` and keep `flex-shrink: 0` on `.activity-item-info`.

**Step 7: Run tests and build**

Run: `npm run test && npm run build`
Expected: Build succeeds. Some existing ItineraryList tests may need updates to pass the new `onReorder` prop. Update test renders to include `onReorder={vi.fn()}`.

**Step 8: Commit**

```bash
git add src/components/ItineraryList.tsx src/components/ItineraryList.css src/TripDetails.tsx
git commit -m "feat: add drag-and-drop reordering with dnd-kit

Within-day reorder and cross-day drag supported.
Each activity card has a drag handle.
SortableContext per day group with batch IndexedDB updates."
```

---

### Task 5: Time Conflict Detection

**Files:**
- Create: `src/utils/conflicts.ts`
- Create: `src/__tests__/conflicts.test.ts`
- Modify: `src/components/ItineraryList.tsx`
- Modify: `src/components/ItineraryList.css`

**Step 1: Write the failing test**

Create `src/__tests__/conflicts.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { detectConflicts } from '../utils/conflicts';
import type { Activity } from '../db';

const makeActivity = (overrides: Partial<Activity>): Activity => ({
  id: 1, tripId: 1, title: 'Test', date: '2026-03-15',
  time: '09:00', duration: 60, ...overrides,
});

describe('detectConflicts', () => {
  it('returns empty array when no conflicts', () => {
    const activities = [
      makeActivity({ id: 1, time: '09:00', duration: 60 }),
      makeActivity({ id: 2, time: '10:00', duration: 60 }),
    ];
    expect(detectConflicts(activities)).toEqual([]);
  });

  it('detects overlapping activities', () => {
    const activities = [
      makeActivity({ id: 1, time: '09:00', duration: 90 }),
      makeActivity({ id: 2, time: '10:00', duration: 60 }),
    ];
    const conflicts = detectConflicts(activities);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]).toEqual([1, 2]);
  });

  it('detects multiple overlaps', () => {
    const activities = [
      makeActivity({ id: 1, time: '09:00', duration: 120 }),
      makeActivity({ id: 2, time: '09:30', duration: 120 }),
      makeActivity({ id: 3, time: '10:00', duration: 60 }),
    ];
    const conflicts = detectConflicts(activities);
    expect(conflicts.length).toBeGreaterThanOrEqual(2);
  });

  it('handles activities without time', () => {
    const activities = [
      makeActivity({ id: 1, time: undefined, duration: 60 }),
      makeActivity({ id: 2, time: '10:00', duration: 60 }),
    ];
    expect(detectConflicts(activities)).toEqual([]);
  });

  it('handles activities without duration', () => {
    const activities = [
      makeActivity({ id: 1, time: '09:00', duration: undefined }),
      makeActivity({ id: 2, time: '09:30', duration: 60 }),
    ];
    // Without duration, default to 60 minutes
    const conflicts = detectConflicts(activities);
    expect(conflicts).toHaveLength(1);
  });
});
```

**Step 2: Run the test to verify it fails**

Run: `npx vitest run src/__tests__/conflicts.test.ts`
Expected: FAIL — module doesn't exist.

**Step 3: Implement `src/utils/conflicts.ts`**

```ts
import type { Activity } from '../db';

/**
 * Parse "HH:MM" time string to minutes since midnight.
 */
function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

/**
 * Detect overlapping activity pairs within a single day.
 * Returns array of [idA, idB] pairs that conflict.
 */
export function detectConflicts(activities: Activity[]): [number, number][] {
  const withTime = activities
    .filter(a => a.time && a.id != null)
    .map(a => ({
      id: a.id!,
      start: timeToMinutes(a.time!),
      end: timeToMinutes(a.time!) + (a.duration ?? 60),
    }))
    .sort((a, b) => a.start - b.start);

  const conflicts: [number, number][] = [];

  for (let i = 0; i < withTime.length; i++) {
    for (let j = i + 1; j < withTime.length; j++) {
      if (withTime[j].start < withTime[i].end) {
        conflicts.push([withTime[i].id, withTime[j].id]);
      } else {
        break; // sorted, no more overlaps possible for i
      }
    }
  }

  return conflicts;
}
```

**Step 4: Run the test to verify it passes**

Run: `npx vitest run src/__tests__/conflicts.test.ts`
Expected: All 5 tests PASS.

**Step 5: Integrate conflict display into ItineraryList**

In `ItineraryList.tsx`, import and use `detectConflicts`:

```ts
import { detectConflicts } from '../utils/conflicts';
```

For each day group, compute conflicting IDs:
```ts
const dayConflicts = detectConflicts(dayActivities);
const conflictingIds = new Set(dayConflicts.flat());
```

Add a `conflict` class to activity cards that are in the conflict set:
```tsx
className={`trip-card activity-item ${conflictingIds.has(activity.id!) ? 'activity-item--conflict' : ''}`}
```

Show a warning below the title for conflicting activities:
```tsx
{conflictingIds.has(activity.id!) && (
  <span className="conflict-warning">Time conflict</span>
)}
```

**Step 6: Add conflict CSS**

Append to `src/components/ItineraryList.css`:

```css
.activity-item--conflict {
  border-color: var(--color-warning);
  border-width: 2px;
}

.conflict-warning {
  font-size: var(--text-xs);
  color: var(--color-warning);
  font-weight: var(--font-semibold);
}
```

**Step 7: Run all tests and build**

Run: `npm run test && npm run build`
Expected: All tests pass. Build succeeds.

**Step 8: Commit**

```bash
git add src/utils/conflicts.ts src/__tests__/conflicts.test.ts src/components/ItineraryList.tsx src/components/ItineraryList.css
git commit -m "feat: add time conflict detection with visual warnings

Pure function detectConflicts() finds overlapping activities by time+duration.
Conflicting activities show orange border and 'Time conflict' badge."
```

---

### Task 6: Route Optimization

**Files:**
- Create: `src/utils/routeOptimizer.ts`
- Create: `src/__tests__/routeOptimizer.test.ts`
- Modify: `src/components/ItineraryList.tsx`
- Modify: `src/components/ItineraryList.css`

**Step 1: Write the failing test**

Create `src/__tests__/routeOptimizer.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { optimizeRoute, haversineDistance } from '../utils/routeOptimizer';

describe('haversineDistance', () => {
  it('returns 0 for same point', () => {
    expect(haversineDistance(0, 0, 0, 0)).toBe(0);
  });

  it('calculates distance between two known points', () => {
    // Tokyo to Osaka: ~400km
    const dist = haversineDistance(35.6762, 139.6503, 34.6937, 135.5023);
    expect(dist).toBeGreaterThan(380);
    expect(dist).toBeLessThan(420);
  });
});

describe('optimizeRoute', () => {
  it('returns empty for no activities', () => {
    expect(optimizeRoute([])).toEqual([]);
  });

  it('returns single activity unchanged', () => {
    const result = optimizeRoute([{ id: 1, lat: 35.6, lng: 139.6 }]);
    expect(result).toEqual([1]);
  });

  it('reorders by nearest neighbor', () => {
    // Three points: A(0,0), B(10,10), C(1,1)
    // Starting at A, nearest is C, then B
    const result = optimizeRoute([
      { id: 1, lat: 0, lng: 0 },
      { id: 2, lat: 10, lng: 10 },
      { id: 3, lat: 1, lng: 1 },
    ]);
    expect(result).toEqual([1, 3, 2]);
  });
});
```

**Step 2: Run the test to verify it fails**

Run: `npx vitest run src/__tests__/routeOptimizer.test.ts`
Expected: FAIL.

**Step 3: Implement `src/utils/routeOptimizer.ts`**

```ts
/**
 * Haversine distance in kilometers between two lat/lng points.
 */
export function haversineDistance(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371; // Earth's radius in km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

interface GeoActivity {
  id: number;
  lat: number;
  lng: number;
}

/**
 * Nearest-neighbor route optimization.
 * Returns activity IDs in optimized order.
 */
export function optimizeRoute(activities: GeoActivity[]): number[] {
  if (activities.length <= 1) return activities.map(a => a.id);

  const visited = new Set<number>();
  const order: number[] = [];
  let current = activities[0];
  visited.add(current.id);
  order.push(current.id);

  while (visited.size < activities.length) {
    let nearest: GeoActivity | null = null;
    let nearestDist = Infinity;

    for (const a of activities) {
      if (visited.has(a.id)) continue;
      const dist = haversineDistance(current.lat, current.lng, a.lat, a.lng);
      if (dist < nearestDist) {
        nearestDist = dist;
        nearest = a;
      }
    }

    if (nearest) {
      visited.add(nearest.id);
      order.push(nearest.id);
      current = nearest;
    }
  }

  return order;
}
```

**Step 4: Run the test to verify it passes**

Run: `npx vitest run src/__tests__/routeOptimizer.test.ts`
Expected: All tests PASS.

**Step 5: Add "Optimize Route" button to ItineraryList**

In each day group, after the day header, show the button if the day has 2+ geolocated activities:

```tsx
{dayActivities.filter(a => a.lat && a.lng).length >= 2 && (
  <button
    className="optimize-route-btn"
    onClick={() => handleOptimizeDay(date, dayActivities)}
  >
    Optimize Route
  </button>
)}
```

Add the `handleOptimizeDay` function inside the component:
```ts
const handleOptimizeDay = (date: string, dayActivities: Activity[]) => {
  const geoActivities = dayActivities
    .filter(a => a.lat && a.lng)
    .map(a => ({ id: a.id!, lat: a.lat!, lng: a.lng! }));
  const optimizedIds = optimizeRoute(geoActivities);

  // Build a new sort order: optimized geo activities first, then non-geo activities
  const nonGeo = dayActivities.filter(a => !a.lat || !a.lng);
  const allIds = [...optimizedIds, ...nonGeo.map(a => a.id!)];

  allIds.forEach((id, index) => {
    onReorder(id, index);
  });
};
```

Import the function:
```ts
import { optimizeRoute } from '../utils/routeOptimizer';
```

**Step 6: Add CSS for the button**

```css
.optimize-route-btn {
  padding: var(--space-1) var(--space-3);
  font-size: var(--text-xs);
  background: transparent;
  border: 1px solid var(--color-primary);
  color: var(--color-primary);
  margin-bottom: var(--space-3);
}

.optimize-route-btn:hover {
  background: var(--color-primary);
  color: var(--color-primary-text);
}
```

**Step 7: Run all tests and build**

Run: `npm run test && npm run build`
Expected: All tests pass. Build succeeds.

**Step 8: Commit**

```bash
git add src/utils/routeOptimizer.ts src/__tests__/routeOptimizer.test.ts src/components/ItineraryList.tsx src/components/ItineraryList.css
git commit -m "feat: add route optimization with nearest-neighbor algorithm

Optimize Route button per day group reorders activities by proximity.
Haversine distance for lat/lng calculations, no external API."
```

---

### Task 7: Map Polylines

**Files:**
- Modify: `src/MapView.tsx`

**Step 1: Add Polyline import and render**

In `src/MapView.tsx`, add `Polyline` to the react-leaflet imports:
```ts
import { MapContainer, TileLayer, Marker, Popup, useMapEvents, useMap, Polyline } from 'react-leaflet';
```

After the markers, render a polyline connecting the activities in sortOrder:
```tsx
{filteredActivities.length >= 2 && (
  <Polyline
    positions={filteredActivities
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
      .map(a => [a.lat!, a.lng!] as [number, number])}
    pathOptions={{ color: 'var(--color-primary, #3b82f6)', weight: 3, opacity: 0.6, dashArray: '8 4' }}
  />
)}
```

Note: Leaflet Polyline doesn't resolve CSS variables, so provide a fallback hex color. Use a dashed line for a subtle route indicator.

**Step 2: Run build**

Run: `npm run build`
Expected: Clean build.

**Step 3: Commit**

```bash
git add src/MapView.tsx
git commit -m "feat: add route polylines connecting activities on map"
```

---

### Task 8: Multi-Currency Support

**Files:**
- Create: `src/components/CurrencySettings.tsx`
- Create: `src/components/CurrencySettings.css`
- Create: `src/utils/currency.ts`
- Create: `src/__tests__/currency.test.ts`
- Modify: `src/components/BudgetCard.tsx`
- Modify: `src/components/BudgetCard.css`
- Modify: `src/TripDetails.tsx`

**Step 1: Write the failing test for currency formatting**

Create `src/__tests__/currency.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { formatCurrency, convertCurrency, COMMON_CURRENCIES } from '../utils/currency';

describe('formatCurrency', () => {
  it('formats USD', () => {
    expect(formatCurrency(1234.5, 'USD')).toContain('1,234');
  });

  it('formats JPY without decimals', () => {
    const result = formatCurrency(1000, 'JPY');
    expect(result).toContain('1,000');
  });

  it('formats EUR', () => {
    expect(formatCurrency(99.99, 'EUR')).toBeTruthy();
  });
});

describe('convertCurrency', () => {
  it('converts with exchange rate', () => {
    expect(convertCurrency(100, 150)).toBe(15000);
  });

  it('returns same value with rate 1', () => {
    expect(convertCurrency(100, 1)).toBe(100);
  });
});

describe('COMMON_CURRENCIES', () => {
  it('includes USD, EUR, JPY', () => {
    const codes = COMMON_CURRENCIES.map(c => c.code);
    expect(codes).toContain('USD');
    expect(codes).toContain('EUR');
    expect(codes).toContain('JPY');
  });
});
```

**Step 2: Implement `src/utils/currency.ts`**

```ts
export interface CurrencyInfo {
  code: string;
  name: string;
  symbol: string;
}

export const COMMON_CURRENCIES: CurrencyInfo[] = [
  { code: 'USD', name: 'US Dollar', symbol: '$' },
  { code: 'EUR', name: 'Euro', symbol: '€' },
  { code: 'GBP', name: 'British Pound', symbol: '£' },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥' },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$' },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'C$' },
  { code: 'CHF', name: 'Swiss Franc', symbol: 'CHF' },
  { code: 'CNY', name: 'Chinese Yuan', symbol: '¥' },
  { code: 'KRW', name: 'South Korean Won', symbol: '₩' },
  { code: 'THB', name: 'Thai Baht', symbol: '฿' },
  { code: 'MXN', name: 'Mexican Peso', symbol: '$' },
  { code: 'BRL', name: 'Brazilian Real', symbol: 'R$' },
  { code: 'INR', name: 'Indian Rupee', symbol: '₹' },
];

export function formatCurrency(amount: number, currencyCode: string): string {
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: currencyCode,
    minimumFractionDigits: currencyCode === 'JPY' || currencyCode === 'KRW' ? 0 : 2,
    maximumFractionDigits: currencyCode === 'JPY' || currencyCode === 'KRW' ? 0 : 2,
  }).format(amount);
}

export function convertCurrency(amount: number, exchangeRate: number): number {
  return amount * exchangeRate;
}

export async function fetchExchangeRate(baseCurrency: string, targetCurrency: string): Promise<number> {
  const response = await fetch(`https://open.er-api.com/v6/latest/${baseCurrency}`);
  if (!response.ok) throw new Error('Failed to fetch exchange rate');
  const data = await response.json();
  return data.rates[targetCurrency] ?? 1;
}
```

**Step 3: Run the currency tests**

Run: `npx vitest run src/__tests__/currency.test.ts`
Expected: All tests PASS.

**Step 4: Create `src/components/CurrencySettings.tsx`**

This component shows below the budget card and allows setting home currency, trip currency, and exchange rate:

```tsx
import { useState } from 'react';
import { COMMON_CURRENCIES, fetchExchangeRate } from '../utils/currency';
import './CurrencySettings.css';

interface CurrencySettingsProps {
  homeCurrency: string;
  tripCurrency: string;
  exchangeRate: number;
  onUpdate: (homeCurrency: string, tripCurrency: string, exchangeRate: number) => void;
}

const CurrencySettings: React.FC<CurrencySettingsProps> = ({
  homeCurrency, tripCurrency, exchangeRate, onUpdate,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [manualRate, setManualRate] = useState(String(exchangeRate));

  const handleFetchRate = async () => {
    setLoading(true);
    setError('');
    try {
      const rate = await fetchExchangeRate(homeCurrency, tripCurrency);
      setManualRate(String(rate));
      onUpdate(homeCurrency, tripCurrency, rate);
    } catch {
      setError('Could not fetch rate. Enter manually.');
    } finally {
      setLoading(false);
    }
  };

  const handleCurrencyChange = (field: 'home' | 'trip', value: string) => {
    if (field === 'home') {
      onUpdate(value, tripCurrency, exchangeRate);
    } else {
      onUpdate(homeCurrency, value, exchangeRate);
    }
  };

  const handleRateChange = (value: string) => {
    setManualRate(value);
    const num = Number(value);
    if (num > 0) onUpdate(homeCurrency, tripCurrency, num);
  };

  if (homeCurrency === tripCurrency) return null;

  return (
    <div className="currency-settings">
      <div className="currency-row">
        <div className="form-group">
          <label htmlFor="home-currency">Home Currency</label>
          <select id="home-currency" value={homeCurrency} onChange={(e) => handleCurrencyChange('home', e.target.value)}>
            {COMMON_CURRENCIES.map(c => <option key={c.code} value={c.code}>{c.code} - {c.name}</option>)}
          </select>
        </div>
        <div className="form-group">
          <label htmlFor="trip-currency">Trip Currency</label>
          <select id="trip-currency" value={tripCurrency} onChange={(e) => handleCurrencyChange('trip', e.target.value)}>
            {COMMON_CURRENCIES.map(c => <option key={c.code} value={c.code}>{c.code} - {c.name}</option>)}
          </select>
        </div>
      </div>
      <div className="currency-rate-row">
        <div className="form-group">
          <label htmlFor="exchange-rate">1 {homeCurrency} =</label>
          <input id="exchange-rate" type="number" step="any" min="0" value={manualRate} onChange={(e) => handleRateChange(e.target.value)} />
        </div>
        <span className="rate-label">{tripCurrency}</span>
        <button className="fetch-rate-btn" onClick={handleFetchRate} disabled={loading}>
          {loading ? 'Fetching...' : 'Refresh Rate'}
        </button>
      </div>
      {error && <p className="form-error">{error}</p>}
    </div>
  );
};

export default CurrencySettings;
```

**Step 5: Create `src/components/CurrencySettings.css`**

```css
.currency-settings {
  margin-bottom: var(--space-4);
  padding: var(--space-4);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.currency-row {
  display: flex;
  gap: var(--space-4);
  margin-bottom: var(--space-3);
}

.currency-rate-row {
  display: flex;
  align-items: flex-end;
  gap: var(--space-3);
}

.currency-rate-row input {
  max-width: 120px;
}

.rate-label {
  font-weight: var(--font-semibold);
  color: var(--color-text-secondary);
  padding-bottom: var(--space-2);
}

.fetch-rate-btn {
  padding: var(--space-1) var(--space-3);
  font-size: var(--text-xs);
  background: transparent;
  border: 1px solid var(--color-primary);
  color: var(--color-primary);
}

.fetch-rate-btn:hover {
  background: var(--color-primary);
  color: var(--color-primary-text);
}

.fetch-rate-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

@media (max-width: 600px) {
  .currency-row {
    flex-direction: column;
  }
}
```

**Step 6: Update BudgetCard to show dual currency**

Add props for currency info:
```ts
interface BudgetCardProps {
  budget: number;
  totalSpent: number;
  onBudgetUpdate: (newBudget: number) => void;
  tripCurrency?: string;
  homeCurrency?: string;
  exchangeRate?: number;
}
```

Import `formatCurrency` and `convertCurrency` from `../utils/currency`.

Update the display to show formatted amounts:
- If `tripCurrency` is set and different from `homeCurrency`, show amounts in trip currency with home currency equivalent in parentheses
- If same currency or no currency set, show with `$` prefix as before (backward compatible)

**Step 7: Wire currency into TripDetails**

Add currency state and handlers in `TripDetails.tsx`:
```ts
const handleCurrencyUpdate = async (homeCurrency: string, tripCurrency: string, exchangeRate: number) => {
  await db.trips.update(tripId, { homeCurrency, currency: tripCurrency, exchangeRate });
};
```

Render `CurrencySettings` below `BudgetCard`, and pass currency props to `BudgetCard`.

**Step 8: Run all tests and build**

Run: `npm run test && npm run build`
Expected: All tests pass. Build succeeds.

**Step 9: Commit**

```bash
git add src/utils/currency.ts src/__tests__/currency.test.ts src/components/CurrencySettings.tsx src/components/CurrencySettings.css src/components/BudgetCard.tsx src/TripDetails.tsx
git commit -m "feat: add multi-currency support with auto-fetch exchange rates

CurrencySettings component for home/trip currency selection.
Auto-fetch from open.er-api.com with manual override.
BudgetCard shows dual currency display.
Intl.NumberFormat for locale-aware formatting."
```

---

### Task 9: Visual QA & Documentation

**Step 1: Run lint**

Run: `npm run lint`
Expected: No errors.

**Step 2: Run full test suite**

Run: `npm run test`
Expected: All tests pass.

**Step 3: Run dev server and verify**

Run: `npm run dev`

Verify in browser:
- [ ] New activity form shows Location, Duration, Category, Notes fields
- [ ] Activity cards show category badge, location, notes
- [ ] Drag handles appear on activity cards
- [ ] Drag-and-drop reorders within a day
- [ ] Drag-and-drop between days changes the date
- [ ] Time conflict warning shows on overlapping activities (orange border + badge)
- [ ] "Optimize Route" button appears for days with 2+ geolocated activities
- [ ] Map shows dashed polylines connecting activities in order
- [ ] Currency settings appear when home ≠ trip currency
- [ ] Exchange rate fetch works
- [ ] Budget card shows dual currency amounts
- [ ] All features work in dark mode
- [ ] Mobile responsive layout preserved

**Step 4: Update CLAUDE.md**

Add to the Architecture section:
- Drag-and-drop via @dnd-kit/core + @dnd-kit/sortable
- Time conflict detection in `src/utils/conflicts.ts`
- Route optimization in `src/utils/routeOptimizer.ts`
- Currency utilities in `src/utils/currency.ts`

**Step 5: Update PRD.md — mark Phase 3 complete**

Mark all Phase 3 items as `[x]`.

**Step 6: Commit**

```bash
git add CLAUDE.md PRD.md
git commit -m "docs: update CLAUDE.md and PRD for Phase 3 completion"
```
