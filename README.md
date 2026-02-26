# Trip Planner ✈️

A modern, **offline-first** trip planning application designed for travelers who need all their itinerary, budget, and document details in one place—no Wi-Fi required.

## 🔗 Live Repository
Check out the latest updates at: https://github.com/mortegaux/trip-planner

## ✨ Key Features
- **Offline-First**: Powered by IndexedDB (Dexie), your data stays in your browser.
- **Dynamic Itinerary**: Add, edit, and delete activities by day and time, grouped with styled date badges and category borders.
- **Full Edit Dialog**: Edit all activity fields (title, date, time, cost, location, duration, category, notes) via a native modal dialog.
- **Collapsible Activity Form**: Form starts collapsed to keep the itinerary front and center; expands on demand.
- **Budget Tracking**: Set a total budget (with validation) and watch your spending in real-time.
- **Document Vault**: Store and manage flight tickets, hotel PDFs, and more directly in the app.
- **Map View**: Use the interactive Leaflet map to visualize your journey and pick locations.
- **Trip Management**: Create and delete trips with enriched cards showing destination, activity count, budget, and status.
- **Toast Notifications**: Instant feedback on all actions (add, edit, delete, upload, export).
- **Accessible**: WCAG 2.1 AA compliant—semantic HTML, ARIA attributes, keyboard navigation, skip links, screen reader support.
- **Mobile Responsive**: Adaptive layout with bottom navigation bar and PWA install support.
- **Docker Ready**: Fully containerized with SPA-aware nginx routing for deployment via Portainer.

## 🚀 Getting Started

### Option 1: Docker (Recommended)
1. Ensure you have Docker and Docker Compose installed.
2. Clone the repository and run:
   ```bash
   docker compose up -d
   ```
3. Open your browser to: **`http://localhost:8080`**

### Option 2: Development (NPM)
1. Install dependencies:
   ```bash
   npm install
   ```
2. Start the development server:
   ```bash
   npm run dev
   ```
3. Open the URL shown in your terminal (usually `http://localhost:5173`).

### Running Tests
```bash
npm test          # Single run
npm run test:watch # Watch mode
```

## 🛠️ Tech Stack
- **Frontend**: React, TypeScript, Vite
- **Storage**: IndexedDB (via Dexie.js)
- **Maps**: Leaflet & React-Leaflet
- **Testing**: Vitest, React Testing Library
- **Styling**: Modern Vanilla CSS
- **Deployment**: Docker, Docker Compose, Portainer

---
*Created with care by mortegaux*
