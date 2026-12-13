# Spec: Itinerary Planning - V1 (plan by day)

Module: `itinerary-planning` (capability-map #5). Depends on: `client-identity`
(done), `design-system` (done). Branch: `rearchitect-v2`.
Status: SHIPPED - T1-T4 complete 2026-12-13 (branch rearchitect-v2). Day
timeline + map focus + dashboard chip landed; full gate green (253 frontend
+ 52 server tests, tsc, lint, build). Two latent bugs found and fixed along
the way: share links broke on '/' in base64 (now base64url) and the map had
been silently collapsed since the design-system rewrite dropped its CSS.

## Goal

Turn the trip view from a flat sorted list into a true day-by-day planning
workspace: every trip day scaffolded (even empty ones), a timeline with a time
rail, per-day cost totals, quick-add per day, out-of-range flags, and a map
that follows what you click. Budget and documents panels already landed
design-system-shaped in earlier modules; this module is the planning delta.

## Current state (grounded)

- `ItineraryList` groups activities by date and sorts, but only shows days
  that have activities; no day cost totals, no empty-day affordance, no
  out-of-range handling, no map linkage.
- `ActivityForm` date input starts empty (min/max clamped to trip dates).
- `MapView` (Leaflet) fits bounds to geocoded activities; map click sets
  `selectedLocation` for the form. No imperative "fly to activity".
- Dashboard cards show dates + activity counts (polished in module 2).
- `BudgetCard` is a grid with progress (polished). `DocumentPanel` has
  categories + upload/download/delete. Both stay as-is this module.

## Assumptions I'm making

1. **All days scaffolded.** The timeline renders every date from
   `trip.startDate`..`trip.endDate` inclusive, even with zero activities
   (empty days get a quiet "Nothing planned" + quick-add). Days are derived
   client-side from the trip dates with `parseLocalDate` (timezone-safe).
   Trips with missing/invalid dates fall back to activity-only grouping
   (never crash, never show a broken range).
2. **Out-of-range activities are flagged, not hidden.** Activities whose date
   falls outside the trip range render in a separate "Outside trip dates"
   section at the end with a warning chip. Deleting stays a user decision.
3. **Day cost total** = sum of that day's activity costs, trip currency, no
   conversion, shown in the day header. Budget math elsewhere is unchanged.
4. **"Today" marker** is display-only (a chip on the current day when the
   trip range includes today). Past days get no behavioral gating in V1.
5. **Map follows clicks.** Clicking an activity card with coordinates pans
   the map to it (imperative handle on MapView). Reverse hover-sync and
   route polylines stay out of V1. Map-click -> form location prefill keeps
   working as today.
6. **Drag and drop stays dnd-kit** (existing PointerSensor + KeyboardSensor,
   so reordering stays keyboard-accessible). Reorder semantics unchanged:
   within-day order via sortOrder, dragging across days moves the date.
7. **Quick-add per day** opens the existing ActivityForm flow with the date
   pre-filled (new `initialDate` prop). One form, not per-day forms.
8. **Viewer gating reuses `useTripAccess`/`canEdit`** - viewers get the
   timeline read-only exactly as today (no drag, no quick-add, no edit).
9. **Dashboard delta is small**: a "N days" chip on trip cards. The rest of
   the dashboard was polished in module 2 and stays.
10. **No server changes.** Everything here is client-side; the sync mirror
    already carries activities/trips unchanged.

## UI surface

- `DayTimeline` (new, replaces ItineraryList inside TripDetails):
  day sections -> header (weekday + date, Today chip, count, day cost) ->
  time-rail activity cards (time, title, category badge, location, notes,
  cost, duration) -> empty-day quick-add. Out-of-range section last.
- Activity cards become buttons/links for the map pan when they have coords
  (accessible name includes the title; keyboard reachable).
- `ActivityForm` gains optional `initialDate`.
- `MapView` gains an imperative `focusActivity(lat, lng)` handle.
- TripDashboard cards gain a days chip.

## Tests

- Unit: day-scaffold utility - inclusive range, ordering by sortOrder then
  time, per-day totals, out-of-range bucket, invalid/missing dates fallback,
  today marker, DST-safe date stepping (parseLocalDate).
- Component: DayTimeline renders all days incl. empty, quick-add prefills
  date, out-of-range section + warning, readOnly hides affordances, axe scan,
  token-only CSS gate.
- Map: flyTo called on card click (mocked MapView), no-op without coords.
- Dashboard: days chip count.
- Full gate per task: vitest, tsc, eslint, build; server suite untouched.

## Out of scope (V1)

- Multi-day/spanning activities, per-day notes, calendar import/export
  (beyond existing PDF/JSON), hover-sync map, packing lists and budgets AI
  (module `ai-intelligence`), day-of execution mode (module `trip-execution`),
  timezone-aware scheduling (trips are single-location; dates are local).

## Tasks

- [ ] T1: Day-scaffold utility (`getTripDays`) + unit tests.
- [ ] T2: `DayTimeline` component + CSS + tests (incl. axe), wired into
      TripDetails with readOnly gating; ActivityForm `initialDate`.
- [ ] T3: Map focus handle + card-click pan + tests.
- [ ] T4: Dashboard days chip + tests.
- [ ] T5: Module close (spec status, todo, activity log, record screenshots).