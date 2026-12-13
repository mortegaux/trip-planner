# Tasks: trip-execution V1

- [ ] T1 Execution logic. `completedAt?: number` on the Activity type;
      pure `getExecutionState(trip, activities, now)` in
      utils/tripExecution.ts: phases (before/active/after/undated), day
      index + total, today's activities, up-next selection (timed future,
      now-window, overdue, untimed fallback), progress counts. Unit tests
      incl. DST-safe now handling.
- [ ] T2 Check-off UI. DayTimeline card toggle (editors only) writing
      completedAt + updatedAt via db.activities.update; completed styling
      (dimmed/checked/strikethrough) visible to viewers as read-only;
      tests incl. viewer gating.
- [ ] T3 Day-of panel. DayExecution component: phase header (day N of M,
      date, progress), Up-next card with relative-time badge + check-off +
      quick-note, today's checklist, before/after/undated phase states.
      "Day mode" toggle in the TripDetails header + "Today" BottomNav tab.
      Quick-note dialog appends "[HH:MM] text" to activity notes.
      Tests + axe.
- [ ] T4 Live updates. Periodic runSync pull (30s) + visibilitychange pull
      while a trip page is open and a server is configured; local-only
      no-ops; cleanup on unmount. Tests with fake timers.
- [ ] T5 Module close: full gate, HERMES_ACTIVITY.md entry, record
      screenshots, spec/todo status, push.