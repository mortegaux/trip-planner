# Product Requirements Document (PRD): Trip Planner App

## 1. Problem Statement
Planning a trip often involves juggling multiple apps: maps for locations, spreadsheets for budgets, and folders for documents. This app consolidates all of these into a single, offline-first interface designed for use while traveling.

## 2. Target Audience
- **Solo Travelers**: Who need a reliable, all-in-one planning tool.
- **Budget-Conscious Travelers**: Who want to track spending in real-time.
- **Organized Planners**: Who want their documents and itinerary in one place.

## 3. Core Features (Implemented)
- [x] **Trip Dashboard**: Central hub for managing upcoming and past trips with delete capability.
- [x] **Dynamic Itinerary Builder**: Group activities by date and time with edit and delete actions.
- [x] **Integrated Map View**: Visualize activity locations using Leaflet.
- [x] **Budget Tracking**: Set a trip budget (with validation) and track spending per activity.
- [x] **Document Storage**: Upload, view, and delete travel documents (PDFs, images) offline.
- [x] **Offline-First Capability**: All data is stored locally using IndexedDB (Dexie).
- [x] **Containerized Deployment**: Fully Dockerized with SPA-aware nginx routing.
- [x] **Component Architecture**: Modular UI with tested components (Vitest + React Testing Library).
- [x] **Form Validation**: Date range and budget constraints with inline error messages.
- [x] **Mobile Responsive**: Adaptive layout that stacks on smaller screens.

## 4. User Journeys
1. **The Planner**: A user creates a "Japan 2026" trip, sets a $2000 budget, and starts adding temple visits to the itinerary.
2. **The Navigator**: While in Tokyo, the user switches to Map View to see which planned activities are nearby.
3. **The Administrator**: At the airport, the user quickly opens the "Documents" tab to view their boarding pass PDF, even without Wi-Fi.

## 5. Technical Stack
- **Frontend**: React, TypeScript, Vite
- **Database**: IndexedDB with Dexie.js (Offline-first)
- **Mapping**: Leaflet & React-Leaflet
- **Testing**: Vitest, React Testing Library
- **Containerization**: Docker & Docker Compose
- **Deployment**: Portainer

## 6. Roadmap

### Phase 1: Architecture & Foundation ✅
Component decomposition, CRUD operations, testing, form validation, mobile responsiveness.

### Phase 2: UI Polish & Design System ✅
- [x] Design tokens & theme infrastructure (CSS custom properties, light/dark palettes)
- [x] Theme toggle (light / dark / system) with localStorage persistence
- [x] Typography & layout system (type scale, spacing scale, visual hierarchy)
- [x] Component visual redesign (buttons, inputs, cards, dialogs, empty states)
- [x] Animations & micro-interactions (transitions, hover effects, form feedback)
- [x] Responsive refinement with new design system

### Phase 3: Smart Itinerary ✅
- [x] Drag-and-drop reordering (dnd-kit, sortOrder schema migration)
- [x] Time conflict detection with visual warnings
- [x] Route optimization (nearest-neighbor by lat/lng, map polylines)
- [x] Activity enhancements (notes, location name, duration, categories)
- [x] Multi-currency support (per-trip currency, Intl.NumberFormat, manual exchange rate)

### Phase 4: PWA Support ✅
- [x] Web app manifest & service worker (vite-plugin-pwa, generateSW, runtime caching)
- [x] Install experience ("Add to Home Screen" prompt with localStorage dismissal)
- [x] Offline indicators & graceful map tile degradation
- [x] Mobile UX (bottom navigation bar with section scrolling)

### Phase 5: Trip Sharing & Export ✅
- [x] PDF export (jsPDF, daily schedule + budget summary + map)
- [x] JSON export/import with optional .zip document bundle
- [x] Share via link (base64 URL encoding)
- [x] Print view (@media print CSS)

### Future Considerations
- [ ] Collaborative real-time planning (requires backend integration)
