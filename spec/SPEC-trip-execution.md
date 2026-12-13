# Spec: Trip Execution - V1 (day-of mode)

Module: `trip-execution` (capability-map #6). Depends on: `itinerary-planning`
(done), `shared-trips` (done). Branch: `rearchitect-v2`.
Status: SHIPPED - T1-T5 complete 2026-12-13 (branch rearchitect-v2). Day-of
mode landed: execution logic (phases / up-next / progress), check-off
(editor+), day-of panel with quick notes, Day-mode toggle + Today tab, and
live updates (30s pull + visibility catch-up, local-only no-op). Full gate
green (305 frontend + 52 server tests, tsc, lint, build).

## Goal

Day-of mode: while a trip is actually happening, the app answers "what is
next now", lets the group check activities off, captures quick notes, and
keeps collaborators' changes visible without a refresh.

## Current state (grounded)

- Activities carry `status: 'suggested' | 'confirmed' | 'rejected'` but no
  completion concept; `db.ts` schema indexes only `tripId, date` (a
  `completedAt` field needs no migration - records are JSON).
- The server sync mirror stores activities as a full-record JSON blob
  (`activities.data`), so new fields ride sync for free; LWW on
  `updated_at`. Client dirty-tracking filters on `updatedAt` (records
  without it are always pushed - existing behavior, not refactored here).
- `runSync` triggers: app mount/online event, sign-in, join, manual
  SyncIndicator button. There is NO periodic pull today.
- `shared-trips` deferred "realtime presence/collaboration" and "per-record
  authorship UI" - both stay deferred; this module does not resurrect them.
- BottomNav has 4 tabs (itinerary/map/budget/documents); TripDetails is a
  two-pane desktop layout with a header actions row.
- `getTripDays` (itinerary-planning T1) already scaffolds trip days with
  `isToday` - execution logic builds on it.

## Assumptions I'm making

1. **Check-off is one field**: `completedAt?: number` (epoch ms) on the
   activity record. No completion table, no un-complete history, no
   authorship ("who checked this") - that UI stays deferred. Toggling is
   idempotent-safe under LWW: last write wins.
2. **Check-off and quick notes are editor+ actions.** Viewers stay strictly
   read-only, consistent with the shared-trips ACL (server already rejects
   their writes; the UI hides the affordances). Flagged for Mike - if he
   wants viewers to check things off (a plausible family-trip use), that is
   a server ACL change and a follow-up.
3. **"Live updates" = periodic pull**, not websockets: while a trip page is
   open and a sync server is configured, pull every 30s and on tab
   visibility change. Local-only mode no-ops. Dexie live queries repaint
   automatically once the pull lands. True realtime stays deferred.
4. **Day-of mode is a view mode inside the trip page**, not a new route:
   a "Day mode" toggle in the header (desktop) and a "Today" BottomNav tab
   (mobile). The map pane stays available on desktop.
5. **Up-next logic**: on the current day, the next unfinished activity with
   a time at/after now ("in 45 min" / "now"); if the day's timed activities
   are all past, the next unfinished untimed-or-overdue activity is shown
   with an "Overdue" badge. No times at all -> "No timed activities today".
6. **Execution day** = local today when it falls inside the trip range.
   Outside the range the panel shows a friendly phase state ("Trip starts
   in N days" / "Trip ended") - no day simulation in V1.
7. **Quick note** = append a timestamped line ("[14:32] text") to the
   activity's existing `notes` field via a minimal dialog. No new notes
   entity; merging is LWW like everything else.
8. **Completed activities keep their position** in the timeline (stable
   sortOrder); they get a completed style (dimmed, checked, strikethrough
   title). Sinking them to the bottom is a V2 nicety.
9. **No server changes.** The JSON-blob mirror carries `completedAt` and
   note edits with zero server work; server tests untouched.

## UI surface

- `DayExecution` panel (new): phase header (day N of M + date, progress
  "x of y done"), Up-next card (title, time, location, relative-time
  badge, check-off + quick-note buttons), today's checklist (all of today's
  activities with check-off), phase states for before/after/undated trips.
- DayTimeline cards gain a check-off toggle (editors) + completed styling;
  completed state is visible to viewers too (read-only checkbox look).
- TripDetails header: "Day mode" toggle; BottomNav gains a "Today" tab.
- Quick-note dialog: native `<dialog>`, one textarea, appends
  "[HH:MM] text" to the activity notes.

## Tests

- Unit: `getExecutionState` - phases (before/active/after/undated), day
  index, up-next selection (timed future, now-window, overdue, untimed
  fallback, none-left), progress counts, DST-safe "now" handling.
- Component: DayExecution (phase states, up-next, checklist toggle, axe),
  DayTimeline check-off (toggle writes completedAt + updatedAt, viewer
  gating, completed styling), quick-note dialog (append format, cancel).
- Sync behavior: periodic pull starts/stops with the trip page, no-ops
  local-only (fake timers).
- Full gate per task; no server suite changes expected.

## Out of scope (V1)

- Websockets/presence, per-record authorship UI, un-complete history,
  day simulation before the trip, multi-day "today" (trips spanning
  midnight use the local calendar day), check-off for viewers (see #2),
  reminders/notifications.

## Tasks

- [ ] T1: Execution logic. `completedAt` on the Activity type; pure
      `getExecutionState` in `utils/tripExecution.ts` + unit tests.
- [ ] T2: Check-off UI. DayTimeline toggle + completed styling + persistence
      (completedAt + updatedAt), viewer gating, tests.
- [ ] T3: DayExecution panel + mode toggle (header + BottomNav "Today" tab)
      + quick-note dialog, tests + axe.
- [ ] T4: Live updates. Periodic pull (30s + visibilitychange) while a trip
      is open, local-only no-op, tests with fake timers.
- [ ] T5: Module close (spec status, todo, activity log, record screenshots,
      push).