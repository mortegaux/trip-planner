/**
 * Day-by-day planning timeline (itinerary-planning T2).
 *
 * Replaces the flat ItineraryList: every trip day is scaffolded (even empty
 * ones), days carry a cost total and a Today marker, out-of-range activities
 * are flagged instead of hidden, and drag-and-drop reorder stays keyboard
 * accessible via dnd-kit sensors.
 */
import { useState } from 'react';
import { MapPin } from 'lucide-react';
import type { Activity, Trip } from '../db';
import ConfirmDialog from './ConfirmDialog';
import { detectConflicts } from '../utils/conflicts';
import { parseLocalDate } from '../utils/dates';
import { getTripDays } from '../utils/tripDays';
import { optimizeRoute } from '../utils/routeOptimizer';
import { convertCurrency, formatCurrency } from '../utils/currency';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import type { DragEndEvent } from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import './DayTimeline.css';

const FILTER_CATEGORIES = [
  'All',
  'Food',
  'Transport',
  'Sightseeing',
  'Shopping',
  'Accommodation',
  'Other',
] as const;

const CATEGORY_COLORS: Record<string, string> = {
  Food: 'var(--color-warning)',
  Transport: 'var(--color-text-muted)',
  Sightseeing: 'var(--color-primary)',
  Shopping: 'var(--color-success)',
  Accommodation: 'var(--color-accommodation)',
  Other: 'var(--color-border-strong)',
};

function formatCost(amount: number, currency?: string): string {
  if (currency && currency !== 'USD') return formatCurrency(amount, currency);
  return Number.isInteger(amount) ? `$${amount}` : `$${amount.toFixed(2)}`;
}

/**
 * True when an activity has usable numeric coordinates. 0 is a valid
 * coordinate (equator/prime meridian), so truthiness checks are wrong here;
 * only non-finite or missing values disqualify an activity.
 */
function hasValidCoords(a: Activity): a is Activity & { id: string; lat: number; lng: number } {
  return (
    a.id != null &&
    typeof a.lat === 'number' &&
    typeof a.lng === 'number' &&
    Number.isFinite(a.lat) &&
    Number.isFinite(a.lng)
  );
}

interface ActivityCardProps {
  activity: Activity;
  onEdit: (activity: Activity) => void;
  onDelete: (id: string) => void;
  isConflicting?: boolean;
  readOnly?: boolean;
  /** Rendered by the sortable wrapper; null for static (out-of-range) cards. */
  dragHandle?: React.ReactNode;
  nodeRef?: React.Ref<HTMLDivElement> | null;
  style?: React.CSSProperties;
  /** Pans the map to this activity (rendered only when it has coords). */
  onFocus?: (activity: Activity) => void;
  /** Check-off toggle; undefined renders a disabled (read-only) checkbox. */
  onToggleComplete?: (activity: Activity) => void;
  currency?: string;
  homeCurrency?: string;
  exchangeRate?: number;
}

const CheckIcon: React.FC = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <rect x="1.5" y="1.5" width="13" height="13" rx="3" />
    <polyline points="4.5,8.5 7,11 11.5,5.5" />
  </svg>
);

const SquareIcon: React.FC = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <rect x="1.5" y="1.5" width="13" height="13" rx="3" />
  </svg>
);

const ActivityCard: React.FC<ActivityCardProps> = ({
  activity,
  onEdit,
  onDelete,
  isConflicting = false,
  readOnly = false,
  dragHandle,
  nodeRef,
  style,
  onFocus,
  onToggleComplete,
  currency,
  homeCurrency,
  exchangeRate,
}) => {
  const completed = activity.completedAt != null;
  return (
    <div
      ref={nodeRef}
      style={style}
      className={`trip-card activity-item ${isConflicting ? 'activity-item--conflict' : ''} ${completed ? 'activity-item--done' : ''}`}
      data-testid="activity-item"
    >
      <div className="activity-item-content">
        <button
          className={`activity-check ${completed ? 'activity-check--done' : ''}`}
          onClick={() => onToggleComplete?.(activity)}
          disabled={!onToggleComplete}
          aria-pressed={completed}
          aria-label={completed ? `Mark "${activity.title}" not done` : `Mark "${activity.title}" done`}
          title={completed ? 'Mark as not done' : 'Check off'}
        >
          {completed ? <CheckIcon /> : <SquareIcon />}
        </button>
        {dragHandle}
        <div className="activity-item-left">
          {activity.category && activity.category !== 'Other' && (
            <span
              className="category-badge"
              style={{ '--badge-color': CATEGORY_COLORS[activity.category] } as React.CSSProperties}
            >
              {activity.category}
            </span>
          )}
          <strong>{activity.title}</strong>
          {isConflicting && <span className="conflict-warning">Time conflict</span>}
          {activity.location && <span className="activity-location">{activity.location}</span>}
          {activity.notes && <p className="activity-notes">{activity.notes}</p>}
        </div>
        <div className="activity-item-info">
          {hasValidCoords(activity) && onFocus && (
            <button
              className="map-focus-btn"
              onClick={() => onFocus(activity)}
              aria-label={`Show ${activity.title} on map`}
              title="Show on map"
            >
              <MapPin size={16} aria-hidden="true" />
            </button>
          )}
          {activity.cost ? (
            <span
              className="activity-cost"
              title={
                currency && homeCurrency && currency !== homeCurrency && exchangeRate && exchangeRate > 0
                  ? `≈ ${formatCurrency(convertCurrency(activity.cost, 1 / exchangeRate), homeCurrency)}`
                  : undefined
              }
            >
              {formatCost(activity.cost, currency)}
            </span>
          ) : null}
          <span className="activity-time">
            {activity.time}
            {activity.duration && activity.duration !== 60 && (
              <span className="activity-duration"> ({activity.duration}m)</span>
            )}
          </span>
          {!readOnly && (
            <div className="activity-actions">
              <button onClick={() => onEdit(activity)}>Edit</button>
              <button className="delete-btn" onClick={() => onDelete(activity.id!)}>Delete</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const SortableActivityCard: React.FC<ActivityCardProps & { disabled?: boolean }> = ({
  activity,
  onEdit,
  onDelete,
  isConflicting,
  readOnly = false,
  disabled = false,
  onFocus,
  onToggleComplete,
  currency,
  homeCurrency,
  exchangeRate,
}) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: activity.id!, disabled: readOnly || disabled });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    borderLeft: activity.category && activity.category !== 'Other'
      ? `3px solid ${CATEGORY_COLORS[activity.category]}`
      : undefined,
  };

  return (
    <ActivityCard
      activity={activity}
      onEdit={onEdit}
      onDelete={onDelete}
      isConflicting={isConflicting}
      readOnly={readOnly}
      onFocus={onFocus}
      onToggleComplete={onToggleComplete}
      currency={currency}
      homeCurrency={homeCurrency}
      exchangeRate={exchangeRate}
      nodeRef={setNodeRef}
      style={style}
      dragHandle={
        !readOnly && !disabled ? (
          <div className="drag-handle" {...attributes} {...listeners} aria-label="Reorder activity" aria-roledescription="sortable">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
              <circle cx="5" cy="3" r="1.5" />
              <circle cx="11" cy="3" r="1.5" />
              <circle cx="5" cy="8" r="1.5" />
              <circle cx="11" cy="8" r="1.5" />
              <circle cx="5" cy="13" r="1.5" />
              <circle cx="11" cy="13" r="1.5" />
            </svg>
          </div>
        ) : null
      }
    />
  );
};

interface DayTimelineProps {
  trip: Pick<Trip, 'startDate' | 'endDate'>;
  activities: Activity[];
  onDelete: (id: string) => void;
  onEdit: (activity: Activity) => void;
  onReorder: (activityId: string, newSortOrder: number, targetDate?: string) => void;
  /** Opens the add-activity form with this date pre-filled. */
  onQuickAdd?: (date: string) => void;
  /** Pans the map to an activity (cards with coordinates only). */
  onFocusActivity?: (activity: Activity) => void;
  /** Check-off toggle; undefined renders disabled (read-only) checkboxes. */
  onToggleComplete?: (activity: Activity) => void;
  /** Applies a fully optimized day order in one atomic transaction. */
  onOptimizeDay?: (date: string, orderedIds: string[]) => void;
  currency?: string;
  homeCurrency?: string;
  exchangeRate?: number;
  readOnly?: boolean;
}

const DayTimeline: React.FC<DayTimelineProps> = ({
  trip, activities, onDelete, onEdit, onReorder, onQuickAdd,
  onFocusActivity, onToggleComplete, onOptimizeDay,
  currency, homeCurrency, exchangeRate, readOnly = false,
}) => {
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const { days, outOfRange, hasValidRange } = getTripDays(trip, activities);

  // No usable range AND nothing to show: the classic empty state.
  if (!hasValidRange && days.length === 0) {
    return (
      <div className="empty-activities">
        <p>Your itinerary is empty</p>
        <p className="empty-activities-hint">Add your first activity to start planning!</p>
      </div>
    );
  }

  const handleOptimizeDay = (date: string, dayActivities: Activity[]) => {
    const geoActivities = dayActivities
      .filter(hasValidCoords)
      .map((a) => ({ id: a.id!, lat: a.lat, lng: a.lng }));
    const optimizedIds = optimizeRoute(geoActivities);

    // Optimized geo activities first, then non-geo activities keep their slot.
    const geoIdSet = new Set(optimizedIds);
    const nonGeoIds = dayActivities
      .filter((a) => !geoIdSet.has(a.id!))
      .map((a) => a.id!);
    const allIds = [...optimizedIds, ...nonGeoIds];

    if (onOptimizeDay) {
      onOptimizeDay(date, allIds);
    } else {
      allIds.forEach((id, index) => onReorder(id, index));
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    if (readOnly) return;
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const activeActivity = activities.find((a) => a.id === String(active.id));
    const overActivity = activities.find((a) => a.id === String(over.id));
    if (!activeActivity || !overActivity) return;

    const targetDate = overActivity.date;
    const targetDayActivities = activities
      .filter((a) => a.date === targetDate && a.id !== activeActivity.id)
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

    const overIndex = targetDayActivities.findIndex((a) => a.id === overActivity.id);
    const newSortOrder = overIndex >= 0 ? overIndex : targetDayActivities.length;

    onReorder(activeActivity.id!, newSortOrder, targetDate !== activeActivity.date ? targetDate : undefined);
  };

  // Search + category filter. With the default query ('') and category
  // ('All') every activity passes, so behavior is identical to unfiltered.
  const matchesFilters = (activity: Activity): boolean => {
    if (categoryFilter !== 'All' && activity.category !== categoryFilter) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      (activity.title ?? '').toLowerCase().includes(q) ||
      (activity.location ?? '').toLowerCase().includes(q) ||
      (activity.notes ?? '').toLowerCase().includes(q)
    );
  };

  const renderCard = (activity: Activity, isConflicting: boolean) => (
    <SortableActivityCard
      key={activity.id}
      activity={activity}
      onEdit={onEdit}
      onDelete={(id) => setDeleteTarget(id)}
      isConflicting={isConflicting}
      readOnly={readOnly}
      onFocus={onFocusActivity}
      onToggleComplete={onToggleComplete}
      currency={currency}
      homeCurrency={homeCurrency}
      exchangeRate={exchangeRate}
    />
  );

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <div className="itinerary-list">
        {activities.length > 0 && (
          <search className="timeline-toolbar" aria-label="Filter activities">
            <input
              type="search"
              className="timeline-search"
              aria-label="Filter activities"
              placeholder="Search activities, places, notes…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            <div className="timeline-chips" role="group" aria-label="Filter by category">
              {FILTER_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={`timeline-chip ${categoryFilter === cat ? 'timeline-chip--active' : ''}`}
                  aria-pressed={categoryFilter === cat}
                  onClick={() => setCategoryFilter(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>
          </search>
        )}
        {days.map((day) => {
          const visibleActivities = day.activities.filter(matchesFilters);
          const dayConflicts = detectConflicts(day.activities);
          const conflictingIds = new Set(dayConflicts.flat());
          const dayLabel = parseLocalDate(day.date).toLocaleDateString(undefined, {
            weekday: 'short',
            month: 'short',
            day: 'numeric',
          });
          const geoCount = day.activities.filter(hasValidCoords).length;
          return (
            <section key={day.date} className="day-group" data-testid="day-section" aria-label={dayLabel}>
              <div className="day-group-header" data-testid="day-header">
                <span className="day-group-date">{dayLabel}</span>
                {day.isToday && <span className="day-today-chip">Today</span>}
                <span className="day-group-count">
                  {day.activities.length} {day.activities.length === 1 ? 'activity' : 'activities'}
                </span>
                {day.totalCost > 0 && (
                  <span className="day-cost-total" data-testid="day-cost">
                    {formatCost(day.totalCost, currency)}
                  </span>
                )}
                {geoCount >= 2 && !readOnly && (
                  <button className="optimize-route-btn" onClick={() => handleOptimizeDay(day.date, day.activities)}>
                    Optimize Route
                  </button>
                )}
              </div>
              {day.activities.length === 0 ? (
                <div className="day-empty" data-testid="day-empty">
                  <p className="day-empty-text">Nothing planned</p>
                  {!readOnly && onQuickAdd && (
                    <button
                      className="day-empty-add"
                      onClick={() => onQuickAdd(day.date)}
                      aria-label={`Add activity on ${dayLabel}`}
                    >
                      Add activity
                    </button>
                  )}
                </div>
              ) : visibleActivities.length === 0 ? (
                <div className="day-empty" data-testid="day-empty">
                  <p className="day-empty-text">No matching activities</p>
                </div>
              ) : (
                <SortableContext
                  items={visibleActivities.map((a) => a.id!)}
                  strategy={verticalListSortingStrategy}
                >
                  {visibleActivities.map((activity) => renderCard(activity, conflictingIds.has(activity.id!)))}
                </SortableContext>
              )}
            </section>
          );
        })}

        {outOfRange.length > 0 && (
          <section className="day-group day-group--out-of-range" data-testid="out-of-range-section" aria-label="Activities outside trip dates">
            <div className="day-group-header">
              <span className="day-group-date day-group-date--warn">Outside trip dates</span>
              <span className="out-of-range-hint">
                {outOfRange.length} {outOfRange.length === 1 ? 'activity falls' : 'activities fall'} outside{' '}
                {trip.startDate} to {trip.endDate}. Move or delete them.
              </span>
            </div>
            {outOfRange.map((activity) => (
              <ActivityCard
                key={activity.id}
                activity={activity}
                onEdit={onEdit}
                onDelete={(id) => setDeleteTarget(id)}
                readOnly={readOnly}
                onFocus={onFocusActivity}
                onToggleComplete={onToggleComplete}
                currency={currency}
                homeCurrency={homeCurrency}
                exchangeRate={exchangeRate}
              />
            ))}
          </section>
        )}
      </div>
      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete activity?"
        message="This activity will be permanently removed."
        confirmLabel="Delete activity"
        danger
        onConfirm={() => {
          if (deleteTarget) onDelete(deleteTarget);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </DndContext>
  );
};

export default DayTimeline;