# Phase 4: PWA Support — Design

## Overview

Transform the trip planner into a Progressive Web App with installability, offline asset caching, map tile caching, online/offline awareness, and a mobile-optimized bottom navigation bar.

**Approach:** `vite-plugin-pwa` with `generateSW` mode for automatic service worker generation. Workbox handles precaching and runtime caching. No hand-written service worker code.

**New dependency:** `vite-plugin-pwa`

---

## 1. Service Worker & Manifest

**Manifest** (generated via vite-plugin-pwa config in `vite.config.ts`):
- Name: "Trip Planner", short name: "Trips"
- Theme color: `#3b82f6` (primary blue), background: `#ffffff`
- Display: `standalone`
- Icons: 192x192 and 512x512 PNG in `public/`
- Start URL: `/`

**Service Worker caching strategies:**
- **Precache**: All build assets (JS, CSS, HTML) — automatic via `generateSW`
- **Runtime — map tiles**: `NetworkFirst` for `tile.openstreetmap.org`, cache name `map-tiles`, max 500 entries, max age 30 days
- **Runtime — exchange rates**: `NetworkFirst` for `open.er-api.com`, cache name `exchange-rates`, max age 24 hours

**Registration** in `main.tsx`: Use `registerSW` from `virtual:pwa-register` with `onNeedRefresh` and `onOfflineReady` callbacks.

**index.html**: Add `<meta name="theme-color" content="#3b82f6">` and `<link rel="apple-touch-icon">`. Manifest link auto-injected by plugin.

---

## 2. Install Experience

**`InstallPrompt` component:**
- Listens for `beforeinstallprompt` event
- Shows a fixed bottom banner on mobile: "Install Trip Planner for offline access" + "Install" button
- On click: calls `prompt()` on saved event
- Stores dismissal in localStorage (don't nag after dismissed)
- Hidden on desktop or when already installed (check `display-mode: standalone`)

---

## 3. Update Prompt

**`UpdatePrompt` component:**
- Triggered by `onNeedRefresh` from SW registration
- Shows a fixed top toast: "A new version is available" + "Update" / "Dismiss" buttons
- "Update" calls `updateSW()` to activate the new service worker and reload

---

## 4. Offline Indicators

**`useOnlineStatus()` hook:**
- Returns `boolean` from `navigator.onLine`
- Subscribes to `online`/`offline` window events

**`OfflineIndicator` component:**
- When offline: fixed banner below theme toggle — "You're offline — data is saved locally" (warning style)
- When back online: briefly shows "Back online" then fades out after 3 seconds

---

## 5. Map Tile Degradation

**Two-layer approach:**

1. **SW tile caching**: The `NetworkFirst` runtime caching rule for OSM tiles caches every tile the user views. Offline, cached tiles load from the SW cache.

2. **UI fallback**: In `MapView.tsx`, detect tile load errors. When tiles fail (offline + uncached), show a semi-transparent overlay: "Some map tiles unavailable offline". Markers and polylines still render (vector data, not tile-dependent).

---

## 6. Bottom Navigation Bar (Mobile)

**`BottomNav` component** — visible only on mobile (`max-width: 768px`), only on trip details page:

| Tab | Icon | Action |
|-----|------|--------|
| Itinerary | list icon | Show list view, scroll to itinerary |
| Map | map-pin icon | Switch to map view |
| Budget | wallet icon | Show list view, scroll to budget |
| Documents | file icon | Show list view, scroll to documents |

**Styling:**
- Fixed bottom, 56px height, `env(safe-area-inset-bottom)` padding
- Active tab highlighted with primary color
- Inline SVG icons (no icon library)

**Layout adjustments:**
- Trip details page: `padding-bottom: 72px` on mobile
- Hide "List / Map" pill toggle on mobile (bottom nav replaces it)

---

## Technology Additions

| Dependency | Purpose | Bundle Size |
|-----------|---------|-------------|
| vite-plugin-pwa | SW generation, manifest, precaching | ~0 (build-time only) |

The generated service worker and Workbox runtime add ~15-20KB to the first SW fetch, but this is loaded separately from the main bundle.
