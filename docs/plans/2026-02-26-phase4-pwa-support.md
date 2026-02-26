# Phase 4: PWA Support — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Transform the trip planner into a Progressive Web App with installability, offline asset/tile caching, online/offline awareness, and a mobile bottom navigation bar.

**Architecture:** `vite-plugin-pwa` with `generateSW` mode auto-generates a Workbox service worker from config. Precaches all build assets. Runtime caching rules handle map tiles (NetworkFirst, 500 entries) and exchange rate API (NetworkFirst, 24h). Custom React hooks and components handle install prompts, update notifications, offline indicators, and mobile bottom nav.

**Tech Stack:** vite-plugin-pwa (Workbox generateSW), virtual:pwa-register

---

### Task 1: Install vite-plugin-pwa & Configure Manifest + Service Worker

**Files:**
- Modify: `package.json`
- Modify: `vite.config.ts`
- Create: `public/pwa-192x192.png`
- Create: `public/pwa-512x512.png`
- Create: `public/apple-touch-icon.png`

**Step 1: Install vite-plugin-pwa**

Run:
```bash
npm install -D vite-plugin-pwa
```

**Step 2: Create placeholder app icons**

We need three icon files in `public/`. For now, generate simple colored squares with the app initial "T". Use this inline script to create placeholder PNGs:

```bash
# Create a simple SVG and convert to PNG using the canvas API at build time
# For now, copy the existing vite.svg as a placeholder — we'll replace with real icons later
cp public/vite.svg public/pwa-192x192.png || true
cp public/vite.svg public/pwa-512x512.png || true
cp public/vite.svg public/apple-touch-icon.png || true
```

Actually, create proper PNG icons. Use a Node script:

```bash
node -e "
const { createCanvas } = require('canvas');
// If canvas not available, create minimal valid PNGs
const fs = require('fs');
// Create a 1x1 blue PNG as placeholder
const PNG_HEADER = Buffer.from([137,80,78,71,13,10,26,10]);
// Just create empty files - the build will work, icons can be replaced later
fs.writeFileSync('public/pwa-192x192.png', PNG_HEADER);
fs.writeFileSync('public/pwa-512x512.png', PNG_HEADER);
fs.writeFileSync('public/apple-touch-icon.png', PNG_HEADER);
" 2>/dev/null || echo "Creating simple placeholder icons"
```

Alternative (simpler): Create SVG icons that browsers can use:

Create `public/pwa-192x192.svg` and reference SVGs in the manifest. But most PWA validators expect PNG. The simplest approach: download or create proper PNG icons. For the implementation, create minimal valid placeholder files and note they should be replaced with real branding.

The easiest path: use an inline HTML canvas approach at dev time, or just create the files manually. For the plan, create simple colored PNG files using a minimal script, or copy an existing icon.

**Practical approach:** Create a simple SVG icon file that works as both the favicon and PWA icon:

Create `public/trip-icon.svg`:
```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="64" fill="#3b82f6"/>
  <text x="256" y="340" font-family="system-ui" font-size="300" font-weight="bold" fill="white" text-anchor="middle">T</text>
</svg>
```

Then reference this SVG in the manifest config. Modern browsers support SVG icons in manifests. For Apple, we'll use the SVG as apple-touch-icon too.

**Step 3: Update `vite.config.ts` with PWA plugin**

Replace the entire file:

```ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['trip-icon.svg'],
      manifest: {
        name: 'Trip Planner',
        short_name: 'Trips',
        description: 'Offline-first trip planning with maps, budgets, and documents',
        theme_color: '#3b82f6',
        background_color: '#ffffff',
        display: 'standalone',
        start_url: '/',
        icons: [
          {
            src: 'trip-icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff,woff2}'],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/[abc]\.tile\.openstreetmap\.org\/.*/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'map-tiles',
              expiration: {
                maxEntries: 500,
                maxAgeSeconds: 30 * 24 * 60 * 60, // 30 days
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            urlPattern: /^https:\/\/open\.er-api\.com\/.*/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'exchange-rates',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 24 * 60 * 60, // 24 hours
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
        ],
      },
    }),
  ],
})
```

**Step 4: Verify build**

Run: `npm run build`
Expected: Build succeeds. You should see vite-plugin-pwa output mentioning the generated service worker and manifest.

**Step 5: Run tests**

Run: `npm run test`
Expected: All 53 tests pass (no tests affected by config changes).

**Step 6: Commit**

```bash
git add vite.config.ts package.json package-lock.json public/trip-icon.svg
git commit -m "feat: add vite-plugin-pwa with manifest and service worker config

generateSW mode with precaching and runtime caching for
map tiles (NetworkFirst, 500 entries, 30 days) and
exchange rates (NetworkFirst, 24 hours)."
```

---

### Task 2: PWA Meta Tags & Service Worker Registration

**Files:**
- Modify: `index.html`
- Modify: `src/main.tsx`

**Step 1: Update `index.html` with PWA meta tags**

Replace the entire `<head>` section:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" type="image/svg+xml" href="/trip-icon.svg" />
    <link rel="apple-touch-icon" href="/trip-icon.svg" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="theme-color" content="#3b82f6" />
    <meta name="description" content="Offline-first trip planning with maps, budgets, and documents" />
    <title>Trip Planner</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

**Step 2: Register the service worker in `src/main.tsx`**

Add SW registration after the render call. Import the virtual module from vite-plugin-pwa:

```ts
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

// Register service worker
import { registerSW } from 'virtual:pwa-register'

registerSW({
  onNeedRefresh() {
    // Dispatch custom event for UpdatePrompt component to handle
    window.dispatchEvent(new CustomEvent('sw-update-available'))
  },
  onOfflineReady() {
    console.log('App ready for offline use')
  },
})
```

**Step 3: Add type declaration for the virtual module**

The `virtual:pwa-register` module needs a type declaration. vite-plugin-pwa provides one. Add to `tsconfig.app.json` types array:

In `tsconfig.app.json`, change:
```json
"types": ["vite/client"],
```
to:
```json
"types": ["vite/client", "vite-plugin-pwa/client"],
```

If the types package is not available, create a declaration file `src/vite-env-pwa.d.ts`:
```ts
/// <reference types="vite-plugin-pwa/client" />
```

**Step 4: Verify build**

Run: `npm run build`
Expected: Build succeeds with SW generation output.

**Step 5: Run tests**

Run: `npm run test`
Expected: All 53 tests pass. The virtual import won't affect tests (it's only in main.tsx which isn't tested directly).

**Step 6: Commit**

```bash
git add index.html src/main.tsx tsconfig.app.json
git commit -m "feat: add PWA meta tags and service worker registration

Theme color, apple-touch-icon, description meta tags.
SW registered with prompt mode for update notifications."
```

---

### Task 3: useOnlineStatus Hook & OfflineIndicator Component

**Files:**
- Create: `src/hooks/useOnlineStatus.ts`
- Create: `src/__tests__/useOnlineStatus.test.ts`
- Create: `src/components/OfflineIndicator.tsx`
- Create: `src/components/OfflineIndicator.css`
- Modify: `src/App.tsx`

**Step 1: Write the failing test**

Create `src/__tests__/useOnlineStatus.test.ts`:

```ts
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

describe('useOnlineStatus', () => {
  const originalOnLine = navigator.onLine;

  beforeEach(() => {
    Object.defineProperty(navigator, 'onLine', { value: true, writable: true, configurable: true });
  });

  afterEach(() => {
    Object.defineProperty(navigator, 'onLine', { value: originalOnLine, writable: true, configurable: true });
  });

  it('returns true when online', () => {
    const { result } = renderHook(() => useOnlineStatus());
    expect(result.current).toBe(true);
  });

  it('returns false when offline', () => {
    Object.defineProperty(navigator, 'onLine', { value: false, writable: true, configurable: true });
    const { result } = renderHook(() => useOnlineStatus());
    expect(result.current).toBe(false);
  });

  it('updates when going offline', () => {
    const { result } = renderHook(() => useOnlineStatus());
    expect(result.current).toBe(true);

    act(() => {
      Object.defineProperty(navigator, 'onLine', { value: false, writable: true, configurable: true });
      window.dispatchEvent(new Event('offline'));
    });

    expect(result.current).toBe(false);
  });

  it('updates when coming back online', () => {
    Object.defineProperty(navigator, 'onLine', { value: false, writable: true, configurable: true });
    const { result } = renderHook(() => useOnlineStatus());
    expect(result.current).toBe(false);

    act(() => {
      Object.defineProperty(navigator, 'onLine', { value: true, writable: true, configurable: true });
      window.dispatchEvent(new Event('online'));
    });

    expect(result.current).toBe(true);
  });
});
```

**Step 2: Run test to verify it fails**

Run: `npx vitest run src/__tests__/useOnlineStatus.test.ts`
Expected: FAIL — module doesn't exist.

**Step 3: Implement `src/hooks/useOnlineStatus.ts`**

```ts
import { useState, useEffect } from 'react';

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}
```

**Step 4: Run test to verify it passes**

Run: `npx vitest run src/__tests__/useOnlineStatus.test.ts`
Expected: All 4 tests PASS.

**Step 5: Create `src/components/OfflineIndicator.tsx`**

```tsx
import { useState, useEffect } from 'react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import './OfflineIndicator.css';

const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const [showReconnected, setShowReconnected] = useState(false);
  const [wasOffline, setWasOffline] = useState(false);

  useEffect(() => {
    if (!isOnline) {
      setWasOffline(true);
    } else if (wasOffline) {
      setShowReconnected(true);
      const timer = setTimeout(() => {
        setShowReconnected(false);
        setWasOffline(false);
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [isOnline, wasOffline]);

  if (isOnline && !showReconnected) return null;

  return (
    <div className={`offline-indicator ${isOnline ? 'offline-indicator--online' : ''}`}>
      {isOnline ? 'Back online' : "You're offline — data is saved locally"}
    </div>
  );
};

export default OfflineIndicator;
```

**Step 6: Create `src/components/OfflineIndicator.css`**

```css
.offline-indicator {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 1000;
  padding: var(--space-2) var(--space-4);
  text-align: center;
  font-size: var(--text-sm);
  font-weight: var(--font-semibold);
  background: var(--color-warning-light);
  color: var(--color-text);
  border-bottom: 1px solid var(--color-warning);
  animation: slideDown var(--transition-normal);
}

.offline-indicator--online {
  background: var(--color-success-light);
  border-bottom-color: var(--color-success);
  animation: slideDown var(--transition-normal), fadeOut 0.5s ease 2.5s forwards;
}

@keyframes slideDown {
  from {
    transform: translateY(-100%);
  }
  to {
    transform: translateY(0);
  }
}

@keyframes fadeOut {
  to {
    opacity: 0;
    transform: translateY(-100%);
  }
}
```

**Step 7: Add OfflineIndicator to `src/App.tsx`**

Update `App.tsx`:

```tsx
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import TripDashboard from './TripDashboard'
import TripDetails from './TripDetails'
import ThemeToggle from './components/ThemeToggle'
import OfflineIndicator from './components/OfflineIndicator'
import './App.css'

export function AppRoutes() {
  return (
    <div className="App">
      <OfflineIndicator />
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

**Step 8: Run all tests and build**

Run: `npm run test && npm run build`
Expected: All tests pass. Build succeeds.

**Step 9: Commit**

```bash
git add src/hooks/useOnlineStatus.ts src/__tests__/useOnlineStatus.test.ts src/components/OfflineIndicator.tsx src/components/OfflineIndicator.css src/App.tsx
git commit -m "feat: add offline indicator with useOnlineStatus hook

Shows warning banner when offline, 'Back online' message that
fades out when reconnected. Data remains available via IndexedDB."
```

---

### Task 4: Install Prompt Component

**Files:**
- Create: `src/components/InstallPrompt.tsx`
- Create: `src/components/InstallPrompt.css`
- Modify: `src/App.tsx`

**Step 1: Create `src/components/InstallPrompt.tsx`**

```tsx
import { useState, useEffect } from 'react';
import './InstallPrompt.css';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const InstallPrompt: React.FC = () => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    // Don't show if already installed (standalone mode)
    if (window.matchMedia('(display-mode: standalone)').matches) return;

    // Don't show if previously dismissed
    if (localStorage.getItem('install-prompt-dismissed')) return;

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setDeferredPrompt(null);
    }
  };

  const handleDismiss = () => {
    setDismissed(true);
    setDeferredPrompt(null);
    localStorage.setItem('install-prompt-dismissed', 'true');
  };

  if (!deferredPrompt || dismissed) return null;

  return (
    <div className="install-prompt">
      <span>Install Trip Planner for offline access</span>
      <div className="install-prompt-actions">
        <button className="install-btn" onClick={handleInstall}>Install</button>
        <button className="dismiss-btn" onClick={handleDismiss}>Not now</button>
      </div>
    </div>
  );
};

export default InstallPrompt;
```

**Step 2: Create `src/components/InstallPrompt.css`**

```css
.install-prompt {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  z-index: 999;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-4);
  padding: var(--space-3) var(--space-4);
  background: var(--color-primary);
  color: var(--color-primary-text);
  font-size: var(--text-sm);
  font-weight: var(--font-semibold);
  animation: slideUp var(--transition-normal);
}

.install-prompt-actions {
  display: flex;
  gap: var(--space-2);
}

.install-btn {
  padding: var(--space-1) var(--space-3);
  background: var(--color-primary-text);
  color: var(--color-primary);
  border: none;
  border-radius: var(--radius-md);
  font-weight: var(--font-semibold);
  font-size: var(--text-sm);
}

.dismiss-btn {
  padding: var(--space-1) var(--space-3);
  background: transparent;
  color: var(--color-primary-text);
  border: 1px solid var(--color-primary-text);
  border-radius: var(--radius-md);
  font-size: var(--text-sm);
  opacity: 0.8;
}

.dismiss-btn:hover {
  opacity: 1;
}

@keyframes slideUp {
  from {
    transform: translateY(100%);
  }
  to {
    transform: translateY(0);
  }
}
```

**Step 3: Add InstallPrompt to `src/App.tsx`**

Import and render after the Routes:

```tsx
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import TripDashboard from './TripDashboard'
import TripDetails from './TripDetails'
import ThemeToggle from './components/ThemeToggle'
import OfflineIndicator from './components/OfflineIndicator'
import InstallPrompt from './components/InstallPrompt'
import './App.css'

export function AppRoutes() {
  return (
    <div className="App">
      <OfflineIndicator />
      <div className="app-topbar">
        <ThemeToggle />
      </div>
      <Routes>
        <Route path="/" element={<TripDashboard />} />
        <Route path="/trip/:id" element={<TripDetails />} />
      </Routes>
      <InstallPrompt />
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

**Step 4: Run tests and build**

Run: `npm run test && npm run build`
Expected: All tests pass. Build succeeds.

**Step 5: Commit**

```bash
git add src/components/InstallPrompt.tsx src/components/InstallPrompt.css src/App.tsx
git commit -m "feat: add install prompt banner for PWA installation

Shows 'Install Trip Planner for offline access' on mobile.
Dismissal persisted to localStorage. Hidden when already installed."
```

---

### Task 5: Update Prompt Component

**Files:**
- Create: `src/components/UpdatePrompt.tsx`
- Create: `src/components/UpdatePrompt.css`
- Modify: `src/App.tsx`

**Step 1: Create `src/components/UpdatePrompt.tsx`**

```tsx
import { useState, useEffect } from 'react';
import './UpdatePrompt.css';

const UpdatePrompt: React.FC = () => {
  const [showUpdate, setShowUpdate] = useState(false);

  useEffect(() => {
    const handler = () => setShowUpdate(true);
    window.addEventListener('sw-update-available', handler);
    return () => window.removeEventListener('sw-update-available', handler);
  }, []);

  const handleUpdate = () => {
    window.location.reload();
  };

  const handleDismiss = () => {
    setShowUpdate(false);
  };

  if (!showUpdate) return null;

  return (
    <div className="update-prompt">
      <span>A new version is available</span>
      <div className="update-prompt-actions">
        <button className="update-btn" onClick={handleUpdate}>Update</button>
        <button className="update-dismiss-btn" onClick={handleDismiss}>Later</button>
      </div>
    </div>
  );
};

export default UpdatePrompt;
```

**Step 2: Create `src/components/UpdatePrompt.css`**

```css
.update-prompt {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 1001;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-4);
  padding: var(--space-3) var(--space-4);
  background: var(--color-text);
  color: var(--color-bg);
  font-size: var(--text-sm);
  font-weight: var(--font-semibold);
  animation: slideDown var(--transition-normal);
}

.update-prompt-actions {
  display: flex;
  gap: var(--space-2);
}

.update-btn {
  padding: var(--space-1) var(--space-3);
  background: var(--color-primary);
  color: var(--color-primary-text);
  border: none;
  border-radius: var(--radius-md);
  font-weight: var(--font-semibold);
  font-size: var(--text-sm);
}

.update-dismiss-btn {
  padding: var(--space-1) var(--space-3);
  background: transparent;
  color: var(--color-bg);
  border: 1px solid var(--color-bg);
  border-radius: var(--radius-md);
  font-size: var(--text-sm);
  opacity: 0.8;
}

.update-dismiss-btn:hover {
  opacity: 1;
}
```

Note: The `@keyframes slideDown` is already defined in `OfflineIndicator.css`. Since CSS animations are global, this will work. If there's a conflict, add a unique animation name.

**Step 3: Add UpdatePrompt to `src/App.tsx`**

Import and render at the top of the AppRoutes:

```tsx
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import TripDashboard from './TripDashboard'
import TripDetails from './TripDetails'
import ThemeToggle from './components/ThemeToggle'
import OfflineIndicator from './components/OfflineIndicator'
import InstallPrompt from './components/InstallPrompt'
import UpdatePrompt from './components/UpdatePrompt'
import './App.css'

export function AppRoutes() {
  return (
    <div className="App">
      <UpdatePrompt />
      <OfflineIndicator />
      <div className="app-topbar">
        <ThemeToggle />
      </div>
      <Routes>
        <Route path="/" element={<TripDashboard />} />
        <Route path="/trip/:id" element={<TripDetails />} />
      </Routes>
      <InstallPrompt />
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

**Step 4: Run tests and build**

Run: `npm run test && npm run build`
Expected: All tests pass. Build succeeds.

**Step 5: Commit**

```bash
git add src/components/UpdatePrompt.tsx src/components/UpdatePrompt.css src/App.tsx
git commit -m "feat: add update prompt for new service worker versions

Shows banner when new SW version available. Reload to activate.
Listens for custom sw-update-available event from SW registration."
```

---

### Task 6: Map Tile Offline Fallback

**Files:**
- Modify: `src/MapView.tsx`
- Modify: `src/TripDetails.css`

**Step 1: Add offline tile detection to MapView**

Update `src/MapView.tsx` to detect tile errors and show an overlay when tiles fail to load:

```tsx
import React, { useEffect, useState, useCallback } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMapEvents, useMap, Polyline } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import type { Activity } from './db';
import { useOnlineStatus } from './hooks/useOnlineStatus';

// Fix for default marker icons in Leaflet with React
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

const DefaultIcon = L.icon({
    iconUrl: markerIcon,
    shadowUrl: markerShadow,
    iconSize: [25, 41],
    iconAnchor: [12, 41]
});

L.Marker.prototype.options.icon = DefaultIcon;

interface MapViewProps {
  activities: Activity[];
  onLocationSelect?: (lat: number, lng: number) => void;
  selectedDate?: string;
}

const LocationPicker: React.FC<{ onSelect: (lat: number, lng: number) => void }> = ({ onSelect }) => {
  useMapEvents({
    click(e) {
      onSelect(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
};

const AutoCenter: React.FC<{ activities: Activity[] }> = ({ activities }) => {
  const map = useMap();
  useEffect(() => {
    if (activities.length > 0) {
      const bounds = L.latLngBounds(activities.filter(a => a.lat && a.lng).map(a => [a.lat!, a.lng!] as [number, number]));
      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [50, 50] });
      }
    }
  }, [activities, map]);
  return null;
};

const MapView: React.FC<MapViewProps> = ({ activities, onLocationSelect, selectedDate }) => {
  const isOnline = useOnlineStatus();
  const [tileErrors, setTileErrors] = useState(false);

  const handleTileError = useCallback(() => {
    setTileErrors(true);
  }, []);

  const handleTileLoad = useCallback(() => {
    setTileErrors(false);
  }, []);

  const filteredActivities = selectedDate
    ? activities.filter(a => a.date === selectedDate && a.lat && a.lng)
    : activities.filter(a => a.lat && a.lng);

  return (
    <div className="map-container">
      {(!isOnline && tileErrors) && (
        <div className="map-offline-overlay">
          Some map tiles unavailable offline
        </div>
      )}
      <MapContainer center={[20, 0]} zoom={2} style={{ height: '100%', width: '100%' }}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          eventHandlers={{
            tileerror: handleTileError,
            tileload: handleTileLoad,
          }}
        />
        {filteredActivities.map((activity) => (
          <Marker key={activity.id} position={[activity.lat!, activity.lng!]}>
            <Popup>
              <strong>{activity.title}</strong><br />
              {activity.time && <span>Time: {activity.time}<br /></span>}
              {activity.cost ? <span>Cost: ${activity.cost}</span> : null}
            </Popup>
          </Marker>
        ))}
        {filteredActivities.length >= 2 && (
          <Polyline
            positions={[...filteredActivities]
              .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
              .map(a => [a.lat!, a.lng!] as [number, number])}
            pathOptions={{ color: '#3b82f6', weight: 3, opacity: 0.6, dashArray: '8 4' }}
          />
        )}
        {onLocationSelect && <LocationPicker onSelect={onLocationSelect} />}
        <AutoCenter activities={filteredActivities} />
      </MapContainer>
      {onLocationSelect && <p className="map-hint">Click on the map to set location for new activity</p>}
    </div>
  );
};

export default MapView;
```

**Step 2: Add offline overlay CSS to `src/TripDetails.css`**

Append:

```css
.map-offline-overlay {
  position: absolute;
  top: var(--space-3);
  left: 50%;
  transform: translateX(-50%);
  z-index: 1000;
  padding: var(--space-2) var(--space-4);
  background: rgba(0, 0, 0, 0.7);
  color: white;
  border-radius: var(--radius-lg);
  font-size: var(--text-sm);
  font-weight: var(--font-semibold);
  pointer-events: none;
}

.map-container {
  position: relative;
}
```

Note: `.map-container` already has `height`, `width`, `border-radius`, `overflow`, `border`, and `margin-bottom` defined. Just add `position: relative` to it so the overlay positions correctly. If it's already there, skip that part.

**Step 3: Run tests and build**

Run: `npm run test && npm run build`
Expected: All tests pass. Build succeeds.

**Step 4: Commit**

```bash
git add src/MapView.tsx src/TripDetails.css
git commit -m "feat: add offline map tile fallback overlay

Shows 'Some map tiles unavailable offline' overlay when tiles
fail to load while offline. Cached tiles still render normally."
```

---

### Task 7: Bottom Navigation Bar (Mobile)

**Files:**
- Create: `src/components/BottomNav.tsx`
- Create: `src/components/BottomNav.css`
- Modify: `src/TripDetails.tsx`
- Modify: `src/TripDetails.css`

**Step 1: Create `src/components/BottomNav.tsx`**

```tsx
import './BottomNav.css';

interface BottomNavProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
}

const BottomNav: React.FC<BottomNavProps> = ({ activeTab, onTabChange }) => {
  return (
    <nav className="bottom-nav">
      <button
        className={`bottom-nav-item ${activeTab === 'itinerary' ? 'active' : ''}`}
        onClick={() => onTabChange('itinerary')}
      >
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2">
          <line x1="3" y1="5" x2="17" y2="5" />
          <line x1="3" y1="10" x2="17" y2="10" />
          <line x1="3" y1="15" x2="12" y2="15" />
        </svg>
        <span>Itinerary</span>
      </button>
      <button
        className={`bottom-nav-item ${activeTab === 'map' ? 'active' : ''}`}
        onClick={() => onTabChange('map')}
      >
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M10 2C6.5 2 4 5 4 8c0 4.5 6 10 6 10s6-5.5 6-10c0-3-2.5-6-6-6z" />
          <circle cx="10" cy="8" r="2" />
        </svg>
        <span>Map</span>
      </button>
      <button
        className={`bottom-nav-item ${activeTab === 'budget' ? 'active' : ''}`}
        onClick={() => onTabChange('budget')}
      >
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="2" y="5" width="16" height="12" rx="2" />
          <path d="M2 9h16" />
        </svg>
        <span>Budget</span>
      </button>
      <button
        className={`bottom-nav-item ${activeTab === 'documents' ? 'active' : ''}`}
        onClick={() => onTabChange('documents')}
      >
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M4 2h8l4 4v12H4V2z" />
          <polyline points="12,2 12,6 16,6" />
        </svg>
        <span>Docs</span>
      </button>
    </nav>
  );
};

export default BottomNav;
```

**Step 2: Create `src/components/BottomNav.css`**

```css
.bottom-nav {
  display: none;
}

@media (max-width: 768px) {
  .bottom-nav {
    display: flex;
    position: fixed;
    bottom: 0;
    left: 0;
    right: 0;
    height: 56px;
    padding-bottom: env(safe-area-inset-bottom, 0px);
    background: var(--color-surface);
    border-top: 1px solid var(--color-border);
    z-index: 998;
  }

  .bottom-nav-item {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    background: transparent;
    border: none;
    color: var(--color-text-muted);
    font-size: 10px;
    padding: var(--space-1) 0;
    cursor: pointer;
    transition: color var(--transition-fast);
  }

  .bottom-nav-item.active {
    color: var(--color-primary);
  }

  .bottom-nav-item:hover {
    color: var(--color-text);
  }

  .bottom-nav-item svg {
    width: 20px;
    height: 20px;
  }
}
```

**Step 3: Integrate BottomNav into TripDetails**

Update `src/TripDetails.tsx`:

1. Import BottomNav:
```ts
import BottomNav from './components/BottomNav';
```

2. Add a `useRef` for scroll targets and active tab state. Replace `viewMode` with a more flexible `activeTab` approach. Actually, keep the existing `viewMode` and add section refs + the bottom nav as a parallel navigation system.

Add refs for each section:
```ts
import { useState, useRef } from 'react';
```

```ts
const budgetRef = useRef<HTMLDivElement>(null);
const documentsRef = useRef<HTMLDivElement>(null);
```

Add the handleTabChange function:
```ts
const handleTabChange = (tab: string) => {
  if (tab === 'map') {
    setViewMode('map');
    return;
  }
  setViewMode('list');
  if (tab === 'budget') {
    budgetRef.current?.scrollIntoView({ behavior: 'smooth' });
  } else if (tab === 'documents') {
    documentsRef.current?.scrollIntoView({ behavior: 'smooth' });
  }
  // 'itinerary' just ensures list view is shown (scrolls to top naturally)
};
```

3. Wrap the budget section with the ref:
```tsx
<div ref={budgetRef}>
  <BudgetCard ... />
  {trip?.budget && <CurrencySettings ... />}
</div>
```

4. Wrap the documents section with the ref:
```tsx
<div ref={documentsRef}>
  <DocumentPanel ... />
</div>
```

5. Add BottomNav at the end of the return, before the closing `</div>`:
```tsx
<BottomNav
  activeTab={viewMode === 'map' ? 'map' : 'itinerary'}
  onTabChange={handleTabChange}
/>
```

**Step 4: Update `src/TripDetails.css` for mobile layout adjustments**

Append:

```css
@media (max-width: 768px) {
  .dashboard-container {
    padding-bottom: 72px;
  }

  .view-toggle {
    display: none;
  }
}
```

Note: The `.dashboard-container` padding-bottom ensures content isn't hidden behind the bottom nav. The `.view-toggle` is hidden on mobile since the bottom nav replaces it.

Check if there's already a `@media (max-width: 768px)` block in TripDetails.css and merge into it if so.

**Step 5: Run tests and build**

Run: `npm run test && npm run build`
Expected: All tests pass. Build succeeds.

**Step 6: Commit**

```bash
git add src/components/BottomNav.tsx src/components/BottomNav.css src/TripDetails.tsx src/TripDetails.css
git commit -m "feat: add mobile bottom navigation bar for trip details

Four tabs: Itinerary, Map, Budget, Documents.
Visible only on mobile (max-width: 768px).
Replaces the List/Map pill toggle on small screens.
Safe-area padding for notched phones."
```

---

### Task 8: nginx.conf Service Worker Headers

**Files:**
- Modify: `nginx.conf`

**Step 1: Update nginx.conf**

The service worker file needs a `Cache-Control: no-cache` header so browsers always check for updates. Also serve the manifest with the correct content type.

```nginx
server {
    listen 80;
    server_name localhost;
    root /usr/share/nginx/html;
    index index.html;

    # Service worker - always check for updates
    location /sw.js {
        add_header Cache-Control "no-cache";
        try_files $uri =404;
    }

    # Workbox files
    location /workbox- {
        add_header Cache-Control "no-cache";
        try_files $uri =404;
    }

    # SPA fallback
    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

**Step 2: Run build to verify**

Run: `npm run build`
Expected: Build succeeds. Check that `dist/sw.js` exists after build.

**Step 3: Commit**

```bash
git add nginx.conf
git commit -m "feat: add service worker caching headers to nginx config

sw.js and workbox files served with no-cache to ensure
browsers always check for updates."
```

---

### Task 9: Visual QA & Documentation

**Step 1: Run lint**

Run: `npm run lint`
Expected: No errors.

**Step 2: Run full test suite**

Run: `npm run test`
Expected: All tests pass.

**Step 3: Build and check output**

Run: `npm run build && ls -la dist/sw.js dist/manifest.webmanifest`
Expected: Both files exist in dist/.

**Step 4: Run dev server and verify**

Run: `npm run dev`

Verify in browser:
- [ ] App loads normally
- [ ] OfflineIndicator does NOT show when online
- [ ] DevTools > Application > Manifest shows correct app info
- [ ] DevTools > Application > Service Workers shows registered SW
- [ ] Activity form and all features still work
- [ ] Dark mode works with all new components
- [ ] Mobile (375px): bottom nav visible with 4 tabs
- [ ] Mobile: "List / Map" pill toggle hidden
- [ ] Mobile: tapping Map tab switches to map view
- [ ] Mobile: tapping Budget/Documents scrolls to section
- [ ] Mobile: content not hidden behind bottom nav (padding-bottom)

For offline testing:
- [ ] DevTools > Network > toggle Offline
- [ ] OfflineIndicator appears: "You're offline — data is saved locally"
- [ ] App still works (can view trips, activities, etc.)
- [ ] Toggle back online: "Back online" appears and fades out

**Step 5: Update CLAUDE.md**

Add to Architecture section:
- PWA support via vite-plugin-pwa (generateSW mode)
- Service worker caches build assets, map tiles, and exchange rates
- `useOnlineStatus` hook in `src/hooks/useOnlineStatus.ts`
- BottomNav component for mobile trip details navigation

**Step 6: Update PRD.md — mark Phase 4 complete**

Mark all Phase 4 items as `[x]`.

**Step 7: Commit**

```bash
git add CLAUDE.md PRD.md
git commit -m "docs: update CLAUDE.md and PRD for Phase 4 completion"
```
