import { useState } from 'react';
import type { Activity } from '../db';
import ConfirmDialog from './ConfirmDialog';
import { detectConflicts } from '../utils/conflicts';
import { parseLocalDate } from '../utils/dates';
import { optimizeRoute } from '../utils/routeOptimizer';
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
import './ItineraryList.css';

const CATEGORY_COLORS: Record<string, string> = {
  Food: 'var(--color-warning)',
  Transport: 'var(--color-text-muted)',
  Sightseeing: 'var(--color-primary)',
  Shopping: 'var(--color-success)',
  Accommodation: 'var(--color-accommodation)',
  Other: 'var(--color-border-strong)',
};

interface ItineraryListProps {
  activities: Activity[];
  onDelete: (id: string) => void;
  onEdit: (activity: Activity) => void;
  onReorder: (activityId: string, newSortOrder: number, targetDate?: string) => void;
  /** View-only mode: no edit/delete/reorder affordances (shared-trips viewers). */
  readOnly?: boolean;
}

const SortableActivityCard: React.FC<{
  activity: Activity;
  onEdit: (activity: Activity) => void;
  onDelete: (id: string) => void;
  isConflicting?: boolean;
  readOnly?: boolean;
}> = ({ activity, onEdit, onDelete, isConflicting, readOnly = false }) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: activity.id!, disabled: readOnly });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    borderLeft: activity.category && activity.category !== 'Other'
      ? `3px solid ${CATEGORY_COLORS[activity.category]}`
      : undefined,
  };

  return (
    <div ref={setNodeRef} style={style} className={`trip-card activity-item ${isConflicting ? 'activity-item--conflict' : ''}`} data-testid="activity-item">
      <div className="activity-item-content">
        {!readOnly && (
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
        )}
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
          {isConflicting && (
            <span className="conflict-warning">Time conflict</span>
          )}
          {activity.location && <span className="activity-location">{activity.location}</span>}
          {activity.notes && <p className="activity-notes">{activity.notes}</p>}
        </div>
        <div className="activity-item-info">
          {activity.cost ? <span className="activity-cost">${activity.cost}</span> : null}
          <span className="activity-time">
            {activity.time}
            {activity.duration && activity.duration !== 60 && <span className="activity-duration"> ({activity.duration}m)</span>}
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

const ItineraryList: React.FC<ItineraryListProps> = ({ activities, onDelete, onEdit, onReorder, readOnly = false }) => {
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  if (!activities.length) {
    return (
      <div className="empty-activities">
        <p>Your itinerary is empty</p>
        <p className="empty-activities-hint">Add your first activity to start planning!</p>
      </div>
    );
  }

  const grouped = activities.reduce((acc, curr) => {
    if (!acc[curr.date]) acc[curr.date] = [];
    acc[curr.date].push(curr);
    return acc;
  }, {} as Record<string, Activity[]>);

  const handleOptimizeDay = (_date: string, dayActivities: Activity[]) => {
    const geoActivities = dayActivities
      .filter(a => a.lat && a.lng)
      .map(a => ({ id: a.id!, lat: a.lat!, lng: a.lng! }));
    const optimizedIds = optimizeRoute(geoActivities);

    // Build a new sort order: optimized geo activities first, then non-geo activities
    const nonGeo = dayActivities.filter(a => !a.lat || !a.lng);
    const allIds = [...optimizedIds, ...nonGeo.map(a => a.id!)];

    allIds.forEach((id, index) => {
      onReorder(id, index);
    });
  };

  const handleDragEnd = (event: DragEndEvent) => {
    if (readOnly) return;
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const activeActivity = activities.find(a => a.id === String(active.id));
    const overActivity = activities.find(a => a.id === String(over.id));
    if (!activeActivity || !overActivity) return;

    const targetDate = overActivity.date;
    const targetDayActivities = activities
      .filter(a => a.date === targetDate && a.id !== activeActivity.id)
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

    const overIndex = targetDayActivities.findIndex(a => a.id === overActivity.id);
    const newSortOrder = overIndex >= 0 ? overIndex : targetDayActivities.length;

    onReorder(activeActivity.id!, newSortOrder, targetDate !== activeActivity.date ? targetDate : undefined);
  };

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <div className="itinerary-list">
        {Object.entries(grouped).sort(([a], [b]) => a.localeCompare(b)).map(([date, dayActivities]) => {
          dayActivities.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || (a.time || '').localeCompare(b.time || ''));
          const activityIds = dayActivities.map(a => a.id!);
          const dayConflicts = detectConflicts(dayActivities);
          const conflictingIds = new Set(dayConflicts.flat());
          return (
            <div key={date} className="day-group">
              <div className="day-group-header">
                <span className="day-group-date">
                  {parseLocalDate(date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
                </span>
                <span className="day-group-count">{dayActivities.length} {dayActivities.length === 1 ? 'activity' : 'activities'}</span>
                {dayActivities.filter(a => a.lat && a.lng).length >= 2 && !readOnly && (
                  <button
                    className="optimize-route-btn"
                    onClick={() => handleOptimizeDay(date, dayActivities)}
                  >
                    Optimize Route
                  </button>
                )}
              </div>
              <SortableContext items={activityIds} strategy={verticalListSortingStrategy}>
                {dayActivities.map(activity => (
                  <SortableActivityCard
                    key={activity.id}
                    activity={activity}
                    onEdit={onEdit}
                    onDelete={(id) => setDeleteTarget(id)}
                    isConflicting={conflictingIds.has(activity.id!)}
                    readOnly={readOnly}
                  />
                ))}
              </SortableContext>
            </div>
          );
        })}
      </div>
      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete activity?"
        message="This activity will be permanently removed."
        confirmLabel="Confirm"
        danger
        onConfirm={() => { if (deleteTarget) onDelete(deleteTarget); setDeleteTarget(null); }}
        onCancel={() => setDeleteTarget(null)}
      />
    </DndContext>
  );
};

export default ItineraryList;
