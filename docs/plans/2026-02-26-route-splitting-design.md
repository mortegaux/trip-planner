# Route-Level Code Splitting — Design

## Overview

Use `React.lazy` + `Suspense` to split each route component into its own chunk. The dashboard loads without pulling in Leaflet, dnd-kit, or export utilities.

## Changes

Only `src/App.tsx` changes. Replace static imports of `TripDashboard`, `TripDetails`, and `ShareImport` with `React.lazy(() => import(...))`. Wrap `<Routes>` in `<Suspense fallback={<div className="loading">Loading...</div>}>`.

## Expected Chunk Split

- **Main chunk:** React, React Router, Dexie, ThemeToggle, OfflineIndicator, InstallPrompt, UpdatePrompt
- **TripDetails chunk:** Leaflet, react-leaflet, dnd-kit, MapView, ItineraryList, BudgetCard, ExportButton
- **TripDashboard chunk:** TripDashboard, importTrip utility
- **ShareImport chunk:** Small, mostly standalone

## Fallback

Simple "Loading..." text. Chunks are small and cached after first load — no spinner needed.

## Testing

`Suspense` is wrapped inside `AppRoutes`, so existing tests using `AppRoutes` with `MemoryRouter` get it automatically. Lazy components resolve in the test environment since Vitest handles dynamic imports synchronously in the jsdom environment.

## Success Criteria

- Main chunk drops well below 500 KB
- All 74 tests pass
- No flash of loading state on fast connections (chunks are small)
