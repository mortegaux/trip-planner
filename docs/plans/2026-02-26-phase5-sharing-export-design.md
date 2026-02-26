# Phase 5: Trip Sharing & Export — Design

## Overview

Add export, import, sharing, and print capabilities to the trip planner. Users can generate PDF trip reports, export/import trip data as JSON (with optional document bundling), share trips via URL, and print trip details.

**New dependencies:** `jspdf`, `jspdf-autotable`, `html2canvas`, `jszip`

---

## 1. PDF Export

**Utility:** `src/utils/exportPdf.ts` — `generateTripPDF(trip, activities, documents, mapElement)`

**PDF layout (portrait A4):**
- **Page 1 header:** Trip name, destination, dates, currency
- **Budget summary table:** Budget, spent, remaining in both currencies (jspdf-autotable)
- **Map snapshot:** html2canvas captures the Leaflet map container, embedded as JPEG image (~half page width)
- **Daily itinerary pages:** One section per day. Each activity row: time, title, location, category, duration, cost. Activities sorted by sortOrder.

**Trigger:** "Export PDF" option in ExportButton dropdown. Calls `pdf.save('trip-name.pdf')`.

---

## 2. JSON Export/Import

**Dependency:** `jszip` for optional document bundling.

**Export format** — `trip-name.json`:
```json
{
  "version": 1,
  "exportedAt": "ISO timestamp",
  "trip": { "...trip fields minus id" },
  "activities": [ "...activities minus id/tripId" ],
  "documents": [ "...document metadata minus id/tripId/data" ]
}
```

**With documents** — `trip-name.zip` containing:
- `trip.json` (same structure)
- `documents/filename.ext` (raw blobs)

**Import flow:**
- "Import Trip" button on TripDashboard (next to "New Trip")
- Accepts `.json` or `.zip` via file input
- Parses data, creates new Trip + Activities + Documents in IndexedDB
- Navigates to the newly imported trip
- Validation: checks `version` field, rejects malformed data with error message

**Utilities:** `src/utils/exportJson.ts` — `exportTripJSON(trip, activities, documents, includeDocuments)`. `src/utils/importTrip.ts` — `importTrip(file)`.

---

## 3. Share via Link

**No new dependencies.**

**Encoding:** `btoa(JSON.stringify(shareData))` as URL hash: `/#/share/BASE64DATA`

**Share data** (compact keys to minimize URL length):
```json
{
  "v": 1,
  "t": { "name", "startDate", "endDate", "destination", "budget", "currency" },
  "a": [{ "title", "date", "time", "cost", "lat", "lng", "location", "duration", "category" }]
}
```

No documents, no homeCurrency/exchangeRate (recipient sets their own).

**Share flow:**
- "Share Link" in export dropdown
- Generates URL, copies to clipboard via `navigator.clipboard.writeText()`
- Shows "Link copied!" toast

**Receive flow:**
- Route: `/share/:data` in App.tsx
- `ShareImport` page decodes base64, shows preview (trip name, dates, activity count)
- "Import this trip" button creates trip in IndexedDB, navigates to it

---

## 4. Print View

**No new dependencies. Pure CSS.**

**`src/print.css`** loaded globally, wrapped in `@media print`:
- **Hide:** theme toggle, bottom nav, activity form, document upload form, view toggle, export dropdown, map
- **Show:** trip header, budget card, full itinerary list (all days expanded), document list (names only)
- **Typography:** force black on white, remove shadows/borders, tighten spacing
- **Page breaks:** `break-before: page` on day group headers, `break-inside: avoid` on activity cards

**Trigger:** "Print" option in export dropdown calls `window.print()`.

---

## 5. ExportButton Component

**`src/components/ExportButton.tsx`** — dropdown button in TripDetails header.

| Option | Action |
|--------|--------|
| Export PDF | Generate and download PDF |
| Export JSON | Show sub-options: JSON only / ZIP with documents |
| Share Link | Copy share URL to clipboard |
| Print | Call window.print() |

Positioned in the TripDetails header alongside the view toggle.

---

## Technology Additions

| Dependency | Purpose | Bundle Size |
|-----------|---------|-------------|
| jspdf | PDF generation | ~90KB gzip |
| jspdf-autotable | Table formatting for PDF | ~15KB gzip |
| html2canvas | Map screenshot for PDF | ~40KB gzip |
| jszip | ZIP creation/extraction for document bundles | ~10KB gzip |
