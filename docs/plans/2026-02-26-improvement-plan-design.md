# Trip Planner Improvement Plan

## Overview

Four-phase plan to refactor the architecture, then build three major features: smart itinerary, PWA support, and trip sharing/export.

**Approach:** Full architecture refactor first, then each feature in its own phase. This ensures each feature is built on a clean, tested foundation.

**Current state:** Functional offline-first SPA with ~5 source files. TripDetails.tsx is a 280-line monolith. No tests, no CRUD for edit/delete, heavy inline styles, no mobile responsiveness, nginx SPA routing bug in Docker.

---

## Phase 1: Architecture & Foundation

**Goal:** Decompose the monolith, add missing CRUD, fix bugs, establish testing, create patterns future features will follow.

### 1.1 Component Decomposition

Break `TripDetails.tsx` into focused components:

| Component | Responsibility |
|-----------|---------------|
| `BudgetCard` | Budget display, inline editing |
| `ActivityForm` | Add activity form, location picker integration |
| `ItineraryList` | Date-grouped activity list with per-activity edit/delete |
| `DocumentPanel` | Upload form, document list, download |
| `TripDetails` | Orchestrator composing the above |

Shared primitives:
- `ConfirmDialog` — reusable confirmation modal
- `EmptyState` — consistent empty state display

### 1.2 Missing CRUD Operations

- Edit activity (inline or modal)
- Delete activity (with confirmation)
- Edit trip (name, dates, destination)
- Delete trip (with confirmation, cascading delete of activities + documents)

### 1.3 Bug Fixes

- Add nginx config for SPA routing (fix 404 on refresh at `/trip/:id` in Docker)
- Move `@types/leaflet` from dependencies to devDependencies
- Form validation: end date >= start date, budget >= 0

### 1.4 Testing Setup

- Add Vitest + React Testing Library
- Unit tests for db operations
- Component tests for decomposed components
- Integration test for trip creation -> activity add flow

### 1.5 Styling Cleanup

- Extract inline styles from TripDetails into CSS classes
- Basic mobile responsiveness (stack 2-column layout on small screens)

---

## Phase 2: Smart Itinerary

**Goal:** Transform the static activity list into an interactive, intelligent itinerary planner.

### 2.1 Drag-and-Drop Reordering

- Add `sortOrder` field to Activity schema (Dexie v6 migration)
- Integrate dnd-kit (lightweight, accessible, React-native)
- Reorder within a day and drag between days
- Persist order to IndexedDB on drop

### 2.2 Time Conflict Detection

- Visual warning when activities overlap in time on the same day
- Suggest shifting conflicting activity by overlap duration
- Display in both list and map views

### 2.3 Route Optimization

- "Optimize Day" button per day group
- Nearest-neighbor reordering by lat/lng (no external API)
- Polylines on map connecting day's activities in order
- Estimated travel lines between ordered activities

### 2.4 Activity Enhancements

- Notes field (in schema, unused in UI)
- Location name field (in schema, unused in UI)
- Activity duration field for better conflict detection

---

## Phase 3: PWA Support

**Goal:** Installable app, fully functional offline, app-like mobile experience.

### 3.1 Web App Manifest

- `manifest.json` with app name, icons (192px, 512px, maskable), theme color, display: standalone

### 3.2 Service Worker

- Use `vite-plugin-pwa` for service worker generation
- Precache app shell + runtime cache for OpenStreetMap tiles
- Offline fallback page

### 3.3 Install Experience

- "Add to Home Screen" prompt for supported browsers
- Detect standalone mode, adjust UI accordingly

### 3.4 Mobile UX

- Touch-friendly tap targets (minimum 44px)
- Swipe gestures on activity cards (swipe to delete/edit)
- Bottom navigation bar for mobile (Dashboard / Itinerary / Map / Documents)
- Viewport meta tag optimization

### 3.5 Offline Indicators

- Online/offline status indicator
- Graceful map tile degradation when offline

---

## Phase 4: Trip Sharing & Export

**Goal:** Export and share trips client-side, no backend required.

### 4.1 PDF Export

- Client-side PDF generation (jsPDF + jsPDF-AutoTable or react-pdf)
- Includes: trip header, daily schedule, budget summary, map screenshot
- Optional document thumbnails/references

### 4.2 JSON Export/Import

- Export as `.trip.json` (trip metadata + activities + document metadata)
- Optional `.zip` bundle with documents using JSZip
- Import flow: file picker -> preview -> confirm import
- Handle ID conflicts (assign new IDs)

### 4.3 Share via Link

- Encode lightweight trip summary as base64 URL parameter
- Recipient opens link -> decode -> offer to import
- Size limit indicator, fallback to clipboard for large trips

### 4.4 Print View

- Print-optimized CSS (`@media print`)
- One day per section, costs aligned, no interactive elements
- Works as quick PDF export via browser print dialog

---

## Technology Additions by Phase

| Phase | New Dependencies |
|-------|-----------------|
| 1 | vitest, @testing-library/react, @testing-library/jest-dom, jsdom |
| 2 | @dnd-kit/core, @dnd-kit/sortable |
| 3 | vite-plugin-pwa |
| 4 | jspdf, jspdf-autotable, jszip |
