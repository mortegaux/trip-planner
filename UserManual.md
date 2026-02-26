# User Manual: Trip Planner App

Welcome! This manual will guide you through the features of the Trip Planner.

## 1. Trip Dashboard
The dashboard is your starting point.
- **Creating a Trip**: Click "New Trip", enter the trip name (e.g., "Summer in Japan"), and your start and end dates. The end date must be on or after the start date. A toast notification confirms "Trip created!"
- **Viewing a Trip**: Click on any trip card to open its detailed view. Cards display the destination, activity count, budget, and a colored top border indicating status (blue = upcoming, green = active, gray = past).
- **Deleting a Trip**: Click the × icon on a trip card. A confirmation dialog will appear—confirming will permanently remove the trip and all its activities and documents.
- **Importing a Trip**: Click "Import Trip" to load a previously exported `.json` or `.zip` file.
- **Empty Dashboard**: If you have no trips yet, a prominent "Create Your First Trip" button guides you to get started.

## 2. Managing the Itinerary
Once you're in a trip's detail view, the activity form starts collapsed to keep your itinerary front and center.
- **Adding an Activity**: Click the "+ Add Activity" button to expand the form. Fill in the title, date, and optional fields (time, cost, location, duration, category, notes). Click "Add to Itinerary"—the form collapses and a toast confirms "Activity added". Click "Cancel" to collapse without adding.
- **Editing an Activity**: Click "Edit" on any activity to open a full edit dialog with all fields pre-filled. Modify any field and click "Save Changes". A toast confirms "Activity updated".
- **Deleting an Activity**: Click "Delete" on any activity. A confirmation dialog appears before removal. A toast confirms "Activity deleted".
- **Reordering Activities**: Drag activities using the grip handle (six dots) to reorder them within a day or move them between days.
- **Day Groups**: Activities are grouped by date with styled date badges (e.g., "Wed, Feb 25"), activity counts, and a left accent border.
- **Category Colors**: Activities with a category other than "Other" display a colored left border matching their category.
- **Route Optimization**: When two or more activities in a day have locations set, an "Optimize Route" button appears to reorder them efficiently.
- **Time Conflicts**: Overlapping activities are highlighted with a warning indicator.
- **Empty Itinerary**: Shows a helpful message: "Add your first activity to start planning!"

## 3. Budget Tracking
Keep an eye on your travel spending.
- **Set a Budget**: Click "Edit" in the budget card at the top. Enter your total trip budget and click "Save". The budget cannot be negative.
- **Real-time Updates**: As you add activities with a cost, the "Total Spent" and "Remaining" balances update automatically.
- **Progress Bar**: A color-coded bar shows budget usage—green (under 75%), yellow (75-100%), red (over budget).
- **Multi-Currency**: Set a trip currency and exchange rate to see spending converted to your home currency.

## 4. Document Storage
Store all your travel documents directly within each trip.
- **Upload**: Click "Choose File", select your PDF or image, choose a category (Flight, Hotel, Activity, Other), and click "Upload". A toast confirms "Document uploaded".
- **Access**: Click "View" on any document to download or preview it.
- **Delete**: Click "Delete" on any document. A confirmation dialog appears before removal. A toast confirms "Document deleted".
- **Privacy**: Your documents are stored locally in your browser and are never sent to a server.
- **Empty State**: When no documents exist, helpful guidance shows supported file types.

## 5. Map View
Visualize where you're going.
- **Switch Views**: Use the "List" and "Map" buttons in the top right corner.
- **See Activities**: Activities with set locations appear as markers on the map.
- **Set Locations**: While in Map View, click anywhere on the map to set a location for a new activity. You'll see "Location set" appear above the form.
- **Offline**: When offline, a subtle overlay indicates that map tiles may not load, but your activity markers remain visible.

## 6. Export & Sharing
Take your trip data with you.
- **Export PDF**: Generate a formatted PDF with your daily schedule, budget summary, and map screenshot.
- **Export JSON**: Download your trip as a `.json` file for backup or transfer.
- **Export ZIP**: Download a `.zip` including the JSON data and all uploaded documents.
- **Share Link**: Copy a shareable link to your clipboard containing your trip data.
- **Print**: Use the built-in print view for a clean, printer-friendly layout.

## 7. Offline & PWA
This app is designed to work in "Airplane Mode".
- **Local Data**: All your trips, itineraries, and documents are stored in your browser's local memory (IndexedDB).
- **Persistent Access**: You can close your browser or turn off your Wi-Fi, and your data will still be there when you return.
- **Install**: On supported browsers, you'll see an "Install" prompt to add the app to your home screen for a native-like experience.
- **Offline Indicator**: A subtle status message appears when you lose connectivity.

## 8. Accessibility
The app is designed for everyone.
- **Keyboard Navigation**: All interactive elements are reachable via keyboard. Use Tab to navigate and Enter/Space to activate.
- **Skip Link**: Press Tab on page load to reveal a "Skip to main content" link that bypasses the header.
- **Screen Readers**: All controls have descriptive labels, dialogs announce their titles, and status changes (toasts, loading) are announced via live regions.
- **Theme Support**: Choose Light, Dark, or System theme via the toggle in the top right corner.

---
*Happy Traveling!* 🌍✈️
