# Trip Planner — Phased Roadmap

## Overview

Five-phase plan to take the Trip Planner from a functional prototype to a polished, feature-rich PWA. Phase 1 (Architecture & Foundation) is complete. Phases 2–5 build incrementally, with a full UI overhaul as Phase 2 so all subsequent features inherit a cohesive design system.

**Approach:** Design-first foundation. Establish the visual language and design tokens before building new features, eliminating rework and ensuring consistency.

---

## Phase 1: Architecture & Foundation ✅ Complete

Decomposed TripDetails monolith into focused components, added CRUD operations, fixed bugs, established Vitest + RTL testing, and added mobile responsiveness.

**Delivered:** BudgetCard, ActivityForm, ItineraryList, DocumentPanel, ConfirmDialog components. Trip delete with cascading removal. Form validation. nginx SPA routing fix. Component tests. Responsive layout.

---

## Phase 2: UI Polish & Design System

**Goal:** Full visual redesign with a design token system, refined dark mode with manual toggle, and animations/micro-interactions that make the app feel premium.

### 2.1 Design Tokens & Theme Infrastructure

- Define CSS custom properties for colors, spacing, typography, shadows, border-radius
- Light and dark palettes as separate token sets
- Theme toggle component (light / dark / system) with localStorage persistence
- Refine dark mode beyond simple inversion — proper contrast ratios, distinct surface colors

### 2.2 Typography & Layout System

- Choose/refine font stack (system fonts or a clean web font like Inter)
- Establish type scale (headings, body, captions, labels)
- Consistent spacing scale (4px base grid)
- Max-width containers, improved card layouts, visual hierarchy

### 2.3 Component Visual Redesign

- Restyle all existing components against the new tokens: buttons, inputs, cards, dialogs, form elements
- Consistent border treatments, shadows, and hover/focus states
- Empty states with illustrations or icons
- Improved trip card design on the dashboard

### 2.4 Animations & Micro-interactions

- Page transitions (route changes)
- Card hover/press effects
- Form feedback animations (success, error, loading)
- List item enter/exit animations (activity add/remove)
- Smooth dialog open/close
- Budget bar animated fill

### 2.5 Responsive Refinement

- Polish mobile breakpoints with the new design system
- Touch-optimized spacing on mobile
- Improved map/list toggle UX on small screens

**New dependencies:** None (pure CSS/design work, possibly Inter font via CDN or local)

---

## Phase 3: Smart Itinerary

**Goal:** Transform the static activity list into an interactive, intelligent itinerary planner with multi-currency support.

### 3.1 Drag-and-Drop Reordering

- Add `sortOrder` field to Activity schema (Dexie v6 migration)
- Integrate dnd-kit for accessible drag-and-drop
- Reorder within a day and drag between days
- Persist order to IndexedDB on drop
- Drag handle styled to match Phase 2 design system

### 3.2 Time Conflict Detection

- Visual warning when activities overlap on the same day
- Suggest shifting conflicting activity by overlap duration
- Display in both list and map views

### 3.3 Route Optimization

- "Optimize Day" button per day group
- Nearest-neighbor reordering by lat/lng (no external API)
- Polylines on map connecting day's activities in order

### 3.4 Activity Enhancements

- Surface the existing notes and location name fields in the UI
- Activity duration field for better conflict detection
- Activity categories/tags with color coding

### 3.5 Multi-Currency Support

- Currency selector per trip (store in trips table)
- Activity costs in trip currency
- Display formatting with Intl.NumberFormat
- Optional secondary currency display with manual exchange rate

**New dependencies:** @dnd-kit/core, @dnd-kit/sortable

---

## Phase 4: PWA Support

**Goal:** Installable app, fully functional offline, app-like mobile experience.

### 4.1 Web App Manifest

- `manifest.json` with app name, icons (192px, 512px, maskable), theme color, `display: standalone`

### 4.2 Service Worker

- `vite-plugin-pwa` for service worker generation
- Precache app shell + runtime cache for OpenStreetMap tiles
- Offline fallback page

### 4.3 Install Experience

- "Add to Home Screen" prompt for supported browsers
- Detect standalone mode, adjust UI accordingly (hide browser chrome hints)

### 4.4 Offline Indicators

- Online/offline status indicator in header
- Graceful map tile degradation when offline (cached tiles, placeholder for uncached)

### 4.5 Mobile UX

- Touch-friendly tap targets (minimum 44px) — building on Phase 2 responsive work
- Swipe gestures on activity cards (swipe to delete/edit)
- Bottom navigation bar for mobile (Dashboard / Itinerary / Map / Documents)

**New dependencies:** vite-plugin-pwa

---

## Phase 5: Trip Sharing & Export

**Goal:** Export and share trips client-side, no backend required.

### 5.1 PDF Export

- Client-side PDF generation (jsPDF + jsPDF-AutoTable)
- Includes: trip header, daily schedule, budget summary, map screenshot
- Styled to match the app's design system

### 5.2 JSON Export/Import

- Export as `.trip.json` (trip metadata + activities + document metadata)
- Optional `.zip` bundle with documents using JSZip
- Import flow: file picker → preview → confirm import
- Handle ID conflicts (assign new IDs)

### 5.3 Share via Link

- Encode lightweight trip summary as base64 URL parameter
- Recipient opens link → decode → offer to import
- Size limit indicator, fallback to clipboard for large trips

### 5.4 Print View

- Print-optimized CSS (`@media print`)
- One day per section, costs aligned, no interactive elements
- Works as quick PDF export via browser print dialog

**New dependencies:** jspdf, jspdf-autotable, jszip

---

## Technology Additions Summary

| Phase | New Dependencies |
|-------|-----------------|
| 1 ✅ | vitest, @testing-library/react, @testing-library/jest-dom, jsdom |
| 2 | None (pure CSS/design work, possibly Inter font) |
| 3 | @dnd-kit/core, @dnd-kit/sortable |
| 4 | vite-plugin-pwa |
| 5 | jspdf, jspdf-autotable, jszip |
