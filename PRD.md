# Product Requirements Document (PRD): Trip Planner App

## 1. Problem Statement
Planning a trip often involves juggling multiple apps: maps for locations, spreadsheets for budgets, and folders for documents. This app consolidates all of these into a single, offline-first interface designed for use while traveling.

## 2. Target Audience
- **Solo Travelers**: Who need a reliable, all-in-one planning tool.
- **Budget-Conscious Travelers**: Who want to track spending in real-time.
- **Organized Planners**: Who want their documents and itinerary in one place.

## 3. Core Features (Implemented)
- [x] **Trip Dashboard**: Central hub for managing upcoming and past trips.
- [x] **Dynamic Itinerary Builder**: Group activities by date and time.
- [x] **Integrated Map View**: Visualize activity locations using Leaflet.
- [x] **Budget Tracking**: Set a trip budget and track spending per activity.
- [x] **Document Storage**: Upload and view travel documents (PDFs, images) offline.
- [x] **Offline-First Capability**: All data is stored locally using IndexedDB (Dexie).
- [x] **Containerized Deployment**: Fully Dockerized for easy hosting via Portainer.

## 4. User Journeys
1. **The Planner**: A user creates a "Japan 2026" trip, sets a $2000 budget, and starts adding temple visits to the itinerary.
2. **The Navigator**: While in Tokyo, the user switches to Map View to see which planned activities are nearby.
3. **The Administrator**: At the airport, the user quickly opens the "Documents" tab to view their boarding pass PDF, even without Wi-Fi.

## 5. Technical Stack
- **Frontend**: React, TypeScript, Vite
- **Database**: IndexedDB with Dexie.js (Offline-first)
- **Mapping**: Leaflet & React-Leaflet
- **Containerization**: Docker & Docker Compose
- **Deployment**: Portainer

## 6. Future Roadmap
- [ ] Collaborative real-time planning (Backend integration required).
- [ ] Multi-currency automatic conversion.
- [ ] PWA support for "Add to Home Screen" on mobile.
