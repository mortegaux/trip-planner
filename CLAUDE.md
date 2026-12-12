# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Build & Development Commands

- `npm run dev` — Start Vite dev server (http://localhost:5173)
- `npm run build` — TypeScript compile (`tsc -b`) + Vite production build
- `npm run lint` — ESLint across all .ts/.tsx files
- `npm run preview` — Preview production build locally
- `docker compose up -d` — Build and run in Docker (http://localhost:8080)

- `npm run test` — Run Vitest test suite
- `npm run test:watch` — Run Vitest in watch mode

## Architecture

**Offline-first SPA** — All data lives in the browser's IndexedDB via Dexie.js. There is no backend API or server-side state.

### Routing (App.tsx)

Three routes via react-router-dom:
- `/` → `TripDashboard` — trip list, creation, and import
- `/trip/:id` → `TripDetails` — itinerary, budget, documents, map for a single trip
- `/share/:data` → `ShareImport` — decodes base64 trip data from URL, previews and imports shared trips

### Database (db.ts)

Dexie.js wraps IndexedDB with a versioned schema (currently v6). Three tables:
- `trips` — trip metadata (name, dates, destination, budget, currency, homeCurrency, exchangeRate)
- `activities` — itinerary items linked to a trip (title, date, time, cost, lat/lng, sortOrder, duration, category)
- `documents` — file blobs with category (Flight, Hotel, Activity, Other)

Schema migrations are handled via Dexie's version chain in `db.ts`. When adding fields, increment the version number and add upgrade logic if needed. Exported types: `ActivityCategory`, `ACTIVITY_CATEGORIES` constant.

### State Management

No global state library. Components use:
- `useLiveQuery()` from dexie-react-hooks for reactive IndexedDB reads
- Standard React hooks (useState, useParams, useNavigate) for local/UI state

### Key Components

- **TripDashboard.tsx** — Grid of trip cards, new trip form
- **TripDetails.tsx** — Main trip page with budget card, activity form, itinerary list (grouped by date), document upload/download, and list/map view toggle
- **MapView.tsx** — Leaflet map with activity markers, route polylines, click-to-pick location, auto-centering via fitBounds

### Utilities

- **`src/utils/conflicts.ts`** — `detectConflicts()` pure function: finds overlapping activities by time + duration
- **`src/utils/routeOptimizer.ts`** — `haversineDistance()` and `optimizeRoute()` (nearest-neighbor algorithm)
- **`src/utils/currency.ts`** — `formatCurrency()` (Intl.NumberFormat), `convertCurrency()`, `fetchExchangeRate()` (open.er-api.com), `COMMON_CURRENCIES`
- **`src/utils/exportPdf.ts`** — `generateTripPDF()` creates A4 PDF with trip header, budget table (jspdf-autotable), optional map snapshot (html2canvas), and daily itinerary tables
- **`src/utils/exportJson.ts`** — `buildExportData()` strips IDs, `serializeTripJSON()` for plain JSON, `exportTripAsZip()` for ZIP with documents (jszip), `downloadBlob()` helper
- **`src/utils/importTrip.ts`** — `validateImportData()` type guard, `parseTripJSON()`, `importTripFromJSON()`, `importTripFromZip()`, `importTrip()` dispatcher

### PWA Support

`vite-plugin-pwa` with `generateSW` mode auto-generates a Workbox service worker. Precaches all build assets. Runtime caching for map tiles (`NetworkFirst`, 500 entries, 30 days) and exchange rates (`NetworkFirst`, 24 hours). Service worker registered in `main.tsx` via `virtual:pwa-register`.

Key components:
- **`src/hooks/useOnlineStatus.ts`** — `useOnlineStatus()` hook returning boolean, subscribes to `online`/`offline` events
- **`src/components/OfflineIndicator.tsx`** — Warning banner when offline, "Back online" fadeout on reconnect
- **`src/components/InstallPrompt.tsx`** — PWA install banner (beforeinstallprompt), localStorage dismissal
- **`src/components/UpdatePrompt.tsx`** — New SW version banner, listens for `sw-update-available` custom event
- **`src/components/BottomNav.tsx`** — Mobile-only (max-width: 768px) bottom nav with 4 tabs for trip details
- **`src/MapView.tsx`** — Offline tile fallback overlay when tiles fail to load while offline

### Export, Import & Sharing

- **`src/components/ExportButton.tsx`** — Dropdown in TripDetails header with: Export PDF, Export JSON, Export ZIP (with docs, shown only when documents exist), Share Link (base64 URL copied to clipboard), Print (window.print())
- **`src/components/ShareImport.tsx`** — Decodes base64 trip data from `/share/:data` URL, shows preview, imports as new trip
- **`src/print.css`** — `@media print` stylesheet hiding interactive elements, forcing light background, avoiding page breaks inside cards

### Drag-and-Drop

`@dnd-kit/core` + `@dnd-kit/sortable` for activity reordering. `ItineraryList` wraps each day group in a `SortableContext`. Each activity card is a `SortableActivityCard` using `useSortable`. Reorder persists `sortOrder` to IndexedDB via batch transaction in `TripDetails.handleReorderActivity`.

### Styling

Design token system in `src/tokens.css` defines all visual properties as CSS custom properties: colors, spacing (4px grid), typography scale, shadows, border radii, and transitions. Components reference tokens via `var(--token-name)` — never hardcode color/spacing values.

**Theme system:** `ThemeProvider` in `src/context/ThemeContext.tsx` manages light/dark/system modes via a `data-theme` attribute on `<html>`. Persisted to localStorage under key `theme`. `ThemeToggle` component lives in the app topbar (`App.tsx`). Dark mode tokens are defined under `[data-theme="dark"]` in tokens.css, with a `prefers-color-scheme` fallback for system mode.

Component styles live in co-located `.css` files. Shared base styles (`.trip-card`, `.add-trip-form`, `.form-group`) are in `TripDashboard.css`.

## Tech Stack

- React 19 + TypeScript (strict mode) + Vite 8 beta
- Dexie.js 4 (IndexedDB) + dexie-react-hooks
- @dnd-kit/core + @dnd-kit/sortable + @dnd-kit/utilities (drag-and-drop)
- vite-plugin-pwa (Workbox generateSW, service worker, manifest)
- jspdf + jspdf-autotable (PDF generation), html2canvas (map screenshots), jszip (ZIP bundling)
- Leaflet + react-leaflet (OpenStreetMap tiles, no API key)
- Vitest 4 + React Testing Library (test runner)
- ESLint 9 flat config with react-hooks and react-refresh plugins
- Docker multi-stage build: node:20-alpine → nginx:stable-alpine

## TypeScript Configuration

Strict mode is enabled with additional strictness flags: `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch`. Module resolution is `bundler` (Vite-native).

## Conventions

- Commit messages follow conventional commits format (feat:, fix:, docs:, style:)
- Type-only imports must use `import type` syntax (required for the Docker/production build)
- All components are function components in single `.tsx` files

## AI Configuration (standing rule, all future work)

- Never hand-roll provider HTTP code for AI/model configuration. Use a vetted
  OSS SDK layer. Standard for this stack: **Vercel AI SDK** (`ai` plus a
  provider package such as `@ai-sdk/google`).
- Configure the provider package directly with our own key, kept server-side.
  Do NOT route model calls through Vercel AI Gateway (keeps a third party out
  of the request path and on our own infra).
- API keys never reach the client; the browser only talks to our proxy.
- Rationale: same "vetted OSS over custom code" rule already applied to auth
  (better-auth) and storage (better-sqlite3/drizzle). AI config is not
  exempt.
