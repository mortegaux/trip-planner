# UX/Visual Refresh — Design

## Overview

Fix the 6 worst UX pain points and apply visual polish across the app. The goal is to make the trip planner feel delightful rather than utilitarian — better feedback, less clutter, more visual hierarchy.

## Core UX Fixes

### 1. Activity Edit Modal

Replace `window.prompt` with a full `EditActivityDialog` using native `<dialog>`. Pre-fills all fields (title, date, time, cost, location, duration, category, notes). On save, updates via `db.activities.update()`. Accessible — focus trap, escape, `aria-labelledby`.

### 2. Toast Notifications

New `Toast` component + `useToast` hook via React context. Fixed-position bar at bottom, auto-dismiss after 3s. `aria-live="polite"`, `role="status"`. Replaces ExportButton's inline toast. Triggered on: activity add/edit/delete, trip create/delete, document upload, export actions.

### 3. Collapsible Activity Form

Form starts collapsed — just an "Add Activity" button. Expands inline on click with smooth height transition. Collapses after successful submission. Keeps itinerary front and center.

### 4. Enriched Trip Cards

Dashboard cards show: destination, budget progress, activity count. Subtle colored accent border. Delete as trash icon instead of text button.

### 5. Day Group Styling

Styled date header (pill/badge), left border accent, spacing between groups. Tighter spacing within groups.

### 6. Better Empty States

Dashboard: prominent "Create Your First Trip" CTA. Itinerary: guidance with arrow to add button. Documents: supported file type hints.

## Visual Polish

### 7. Spacing & Layout

Increase desktop page padding. More vertical breathing room on TripDetails. Larger budget card padding and progress bar height. Larger form touch targets. Bottom nav font 10px → 12px.

### 8. Card Visual Hierarchy

Trip cards: colored top border (upcoming=blue, past=gray, active=green by date). Activity cards: left-colored border by category. Budget progress bar with smooth transition.

### 9. Animation Consistency

Standardize to design token durations. Staggered fade-in for activity cards. Smooth height for collapsible form. Toast slide-in/fade-out. Dialog scale-in already exists.

### 10. Form & Input Refinements

Compact grid layout (2-3 fields per row). Sentence case labels (not ALL CAPS). Subtle focus ring animation. Consistent date/time sizing.

## Success Criteria

- `window.prompt` eliminated
- Toast feedback on all user actions
- Activity form collapsed by default
- Trip cards show useful info at a glance
- Day groups visually distinct
- Empty states guide users
- All existing tests pass
- No new dependencies
