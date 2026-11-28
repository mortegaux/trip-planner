# Trip Planner ✈️

A professional, **offline-first** trip planning application designed for travelers who need their itinerary, budget, and travel documents in one place—accessible anywhere in the world, regardless of Wi-Fi availability.

## ✨ Key Features

- **Offline-First Core**: Powered by IndexedDB (via Dexie.js), ensuring your data remains private and available without an internet connection.
- **Dynamic Itinerary**: Organize activities by date and time with drag-and-drop reordering, time-conflict detection, and smart route optimization.
- **Integrated Map View**: Visualize your journey with interactive Leaflet maps, activity markers, and route polylines.
- **Financial Tracking**: Set trip budgets and track spending per activity with multi-currency support and real-time exchange rates.
- **Document Vault**: Securely store and manage boarding passes, hotel confirmations, and IDs as local blobs for instant access.
- **PWA Enabled**: Install as a native app on iOS and Android for a full-screen, app-like experience.
- **Accessible & Inclusive**: Fully WCAG 2.1 AA compliant, featuring semantic HTML, ARIA landmarks, and comprehensive keyboard navigation.

## 🚀 Quick Start

### For Users (Deployment)
The app is designed to be hosted as a static site.
- **GitHub Pages**: The project is configured for auto-deployment via GitHub Actions.
- **Docker**:
  ```bash
  docker compose up -d
  ```
  Access the app at `http://localhost:8080`.

### For Developers (Local Dev)
1. **Install Dependencies**: `npm install`
2. **Launch Dev Server**: `npm run dev`
3. **Run Tests**: `npm test`

## 🛠️ Technical Stack

- **Frontend**: React 19, TypeScript, Vite
- **Database**: IndexedDB (Dexie.js)
- **Mapping**: Leaflet & React-Leaflet
- **PWA**: `vite-plugin-pwa` (Workbox)
- **Testing**: Vitest, React Testing Library
- **Infrastructure**: Docker, Nginx, GitHub Actions

---
*Built for the organized traveler.*
# Verified by Hermes Agent on Fri Nov 27 20:11:55 CST 2026
