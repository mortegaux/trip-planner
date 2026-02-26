# Product Requirements Document (PRD): Trip Planner App

## 1. Problem Statement
Explain the problem this app solves. Why do people need this?

## 2. Target Audience
Who are the primary users? (e.g., solo travelers, families, groups)

## 3. Core Features
- [ ] **Trip Dashboard & Lifecycle Management**: Central hub for upcoming, current, and past trips with a quick-create flow (name and dates).
- [ ] **Dynamic Itinerary Builder**: Flexible, drag-and-drop interface for activities with status tracking (Confirmed, Tentative) and time-blocking.
- [ ] **Integrated Map View**: Toggle between list and map views to visualize daily itineraries and geographic proximity.
- [ ] **Expense & Budget Tracker**: Multi-currency support with automatic conversion and categorization (Food, Transport, Lodging) against a set budget.
- [ ] **Document & Reservation Storage**: Centralized storage for PDFs, links, or images of flights, hotels, and tours with a "Quick Access" view for the current day.
- [ ] **Collaboration (The "Social" Layer)**: Shared planning with "View-only" or "Editor" permissions, aiming for real-time syncing.
- [ ] **Offline-First Capability**: Local-first data strategy (e.g., PWA, IndexedDB) ensuring itinerary access without internet connectivity.

## 4. User Journeys
1. User creates an account.
2. User starts a new trip "Summer in Japan".
3. User adds a destination and dates.
4. User adds activities to the itinerary.
5. User invites a friend to collaborate.

## 5. Technical Stack
- **Frontend**: React, TypeScript, Vite
- **Styling**: Vanilla CSS (unless specified otherwise)
- **Containerization**: Docker, Docker Compose
- **Deployment**: Portainer on a remote server

## 6. Non-Functional Requirements
- **Performance**: Fast loading on mobile networks.
- **Reliability**: Data persistence for offline use.
- **Security**: Secure authentication and data storage.

## 7. Success Metrics
- Number of active trips per user.
- Frequency of user engagement during travel.
- Successful deployment and uptime via Portainer.
