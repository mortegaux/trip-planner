# WCAG 2.1 AA Accessibility Overhaul — Design

## Overview

Make the trip planner WCAG 2.1 Level AA compliant using a component-by-component approach. Each component gets full treatment: semantic HTML, ARIA attributes, keyboard navigation, and focus management.

Current state: Accessibility score ~4/10. Forms have labels but everything else is lacking — no landmarks, no focus management, no live regions, dialog is inaccessible, trip cards aren't keyboard-navigable.

## Changes (by component)

### App Shell (App.tsx + index.html)
- Add skip-to-content link in `index.html`
- Wrap route content in `<main id="main-content">`
- Add `aria-live="polite"` region for status announcements
- CSS: `.skip-link` visually hidden until focused

### ConfirmDialog
- Convert from `<div>` overlay to native `<dialog>` element with `showModal()` API
- Native `<dialog>` provides: focus trap, backdrop, Escape to close
- Add `aria-labelledby` (title) and `aria-describedby` (message)
- Focus first button on open via `useEffect`
- Track and restore focus to trigger element on close via `useRef`

### TripDashboard
- Trip cards: wrap in `<article>`, add inner `<a>` link for keyboard accessibility
- Delete button: already a `<button>`, just needs to remain outside the `<a>`
- Form errors: add `aria-describedby` linking inputs to error `<p>` with `id`
- Import error: add `role="alert"` for screen reader announcement
- Heading hierarchy: `<h1>` for title (already there), `<h2>` for form section

### TripDetails
- Wrap main content sections with `<section aria-label="...">`
- Heading hierarchy: `<h1>` trip name, `<h2>` per section (Budget, Itinerary, Documents)
- View toggle: add `role="group"` with `aria-label="View mode"`

### ExportButton Dropdown
- Trigger: add `aria-expanded`, `aria-haspopup="menu"`
- Dropdown: add `role="menu"`, items get `role="menuitem"`
- Keyboard: arrow keys navigate items, Escape closes, Enter/Space activates
- Focus management: focus first item on open, restore to trigger on close
- Toast: add `role="status"` `aria-live="polite"`

### BottomNav
- Already uses `<nav>` — add `aria-label="Section navigation"`
- Each button: add `aria-label` matching the text label (for icon-only rendering scenarios)
- Active button: add `aria-current="true"`
- SVGs: add `aria-hidden="true"` since buttons have text labels

### ItineraryList + BudgetCard
- Drag handle: add `aria-label="Reorder activity"`, `aria-roledescription="sortable"`
- Add live region for reorder announcements (`aria-live="assertive"`)
- BudgetCard edit input: add `<label>` or `aria-label`
- BudgetCard error: add `aria-describedby` link
- Budget progress bar: add `role="progressbar"` with `aria-valuenow/min/max`

### MapView
- Container: add `aria-label="Map showing activity locations"`
- Map: add `role="application"` to signal keyboard mode change
- Offline overlay: add `role="status"` `aria-live="polite"`
- Hide hint text from assistive tech when map is not in location-pick mode

### OfflineIndicator
- Add `role="status"` and `aria-live="polite"` for screen reader announcement

## Success Criteria

- All semantic landmarks present (`<main>`, `<nav>`, `<header>`, `<section>`)
- All interactive elements keyboard accessible (Tab, Enter, Escape, Arrow keys)
- All dialogs trap focus and restore on close
- All form errors linked via `aria-describedby`
- All status messages announced via `aria-live`
- All icon buttons have accessible names
- Skip-to-content link present and functional
- All 74+ tests pass
- Lint and build clean
