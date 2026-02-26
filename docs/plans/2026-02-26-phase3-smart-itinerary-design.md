# Phase 3: Smart Itinerary — Design

## Overview

Transform the static activity list into an interactive, intelligent itinerary planner with drag-and-drop reordering, time conflict detection, route optimization, enhanced activity fields, and multi-currency support.

**Approach:** dnd-kit with per-day SortableContexts for drag-and-drop. Pure client-side algorithms for conflict detection and route optimization. Free exchange rate API with offline caching for multi-currency.

**New dependencies:** `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`

---

## 1. Schema Changes (Dexie v6)

**New fields on `Activity`:**
- `sortOrder: number` — position within a day (0-indexed), used for DnD reordering
- `duration: number` — minutes, used for time conflict detection. Default: 60
- `category: 'Food' | 'Transport' | 'Sightseeing' | 'Shopping' | 'Accommodation' | 'Other'` — default: `'Other'`

**New fields on `Trip`:**
- `currency: string` — ISO 4217 code (e.g. `'USD'`, `'JPY'`). Default: `'USD'`
- `homeCurrency: string` — user's home currency. Default: `'USD'`
- `exchangeRate: number` — rate from home currency to trip currency. Default: 1

**Existing unused fields surfaced in UI:**
- `Activity.location` — text, location name
- `Activity.notes` — text, free-form notes

**Migration:** Dexie v6 upgrade sets `sortOrder` from existing time-based sort, `duration` to 60, `category` to `'Other'`, and trip currency fields to defaults.

---

## 2. Drag-and-Drop Reordering

**Architecture:**
- `ItineraryList` wraps in `DndContext` with collision detection
- Each day group is a `SortableContext` with that day's activity IDs
- Each activity card uses `useSortable` with a drag handle (grip dots icon)

**Within-day reorder:** Recalculate `sortOrder` for all activities in the day, batch-update IndexedDB.

**Cross-day drag:** Update activity's `date` to target day, recalculate `sortOrder` for both source and target days, batch-update IndexedDB.

**Sort priority:** `sortOrder` first, fallback to `time` for legacy data without sortOrder.

**Visual feedback:** Drag overlay shows semi-transparent card copy. Drop target highlights with blue border.

---

## 3. Time Conflict Detection

**Logic:** Pure function `detectConflicts(activities: Activity[]): [Activity, Activity][]`
1. Takes a day's activities sorted by time
2. For each pair, checks if `startA + durationA > startB`
3. Returns array of conflicting pairs

**Display:**
- Warning border (`--color-warning`) on conflicting activity cards
- Warning badge: "Overlaps with [activity name]"
- Orange-tinted markers on the map for conflicting activities

**Fix suggestion:** "Fix" button that shifts later activity's start time to after earlier one ends.

---

## 4. Route Optimization

**Algorithm:** Nearest-neighbor from first activity of the day:
1. Start at activity[0]'s lat/lng
2. Find closest unvisited activity (Haversine distance)
3. Move there, mark visited, repeat
4. Update `sortOrder` to match optimized sequence

**UI:**
- "Optimize Route" button per day group (visible when day has 2+ geolocated activities)
- Polylines on map connecting day's activities in order (Leaflet `Polyline`)
- Primary color for polyline

---

## 5. Activity Enhancements

**Surface existing fields:**
- `notes` — textarea in ActivityForm, expandable text on activity card
- `location` — text input in ActivityForm, shown below title on card

**New form fields:**
- `duration` — number input (minutes), default 60
- `category` — select dropdown with fixed presets

**Category color badges on activity cards:**

| Category | Color Token |
|----------|------------|
| Food | `--color-warning` (amber) |
| Transport | `--color-text-muted` (gray) |
| Sightseeing | `--color-primary` (blue) |
| Shopping | `--color-success` (green) |
| Accommodation | purple (#8b5cf6 / #a78bfa dark) |
| Other | `--color-border-strong` |

---

## 6. Multi-Currency Support

**Trip-level settings:**
- Currency selector near budget card (common currencies: USD, EUR, GBP, JPY, AUD, CAD, CHF, CNY, KRW, THB, MXN, BRL, INR)
- Home currency + trip currency pair with exchange rate

**Exchange rate:**
- Auto-fetch from `https://open.er-api.com/v6/latest/{base}` (free, no API key)
- Cache rate in trip record for offline use
- Manual override input + "Refresh" button

**Display:**
- Activity costs in trip currency (primary) with home currency equivalent in parentheses
- Budget card shows both currencies
- `Intl.NumberFormat` for locale-aware currency formatting

---

## Technology Additions

| Dependency | Purpose | Bundle Size |
|-----------|---------|-------------|
| @dnd-kit/core | DnD engine | ~12KB gzip |
| @dnd-kit/sortable | Sortable preset | ~4KB gzip |
| @dnd-kit/utilities | CSS utilities | ~1KB gzip |
