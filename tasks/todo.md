# Tasks: itinerary-planning V1

- [x] T1 Day-scaffold utility. `getTripDays(trip, activities)` in a new
      utils module: all dates start..end inclusive (parseLocalDate, DST-safe),
      per-day activities sorted by sortOrder then time, per-day cost total,
      out-of-range bucket, invalid/missing-date fallback, today marker.
      Unit tests incl. DST stepping.
- [x] T2 Timeline UI. `DayTimeline` component + token-only CSS: day sections
      with headers (weekday + date, Today chip, count, day cost), time-rail
      activity cards, empty-day quick-add, out-of-range section with warning,
      dnd-kit reorder kept, readOnly gating. ActivityForm `initialDate` prop.
      Wired into TripDetails (replaces ItineraryList). Tests: render states,
      quick-add prefill, axe, token gate.
- [x] T3 Map focus. MapView imperative `focusActivity` handle; activity card
      click pans map when coords exist. Tests with mocked map.
- [x] T4 Dashboard days chip. "N days" on trip cards. Test.
- [x] T5 Module close: full gate, HERMES_ACTIVITY.md, record screenshots,
      spec/todo status, push.