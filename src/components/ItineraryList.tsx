import { useState } from 'react';
import type { Activity } from '../db';
import ConfirmDialog from './ConfirmDialog';
import './ItineraryList.css';

const CATEGORY_COLORS: Record<string, string> = {
  Food: 'var(--color-warning)',
  Transport: 'var(--color-text-muted)',
  Sightseeing: 'var(--color-primary)',
  Shopping: 'var(--color-success)',
  Accommodation: '#8b5cf6',
  Other: 'var(--color-border-strong)',
};

interface ItineraryListProps {
  activities: Activity[];
  onDelete: (id: number) => void;
  onEdit: (activity: Activity) => void;
}

const ItineraryList: React.FC<ItineraryListProps> = ({ activities, onDelete, onEdit }) => {
  const [deleteTarget, setDeleteTarget] = useState<number | null>(null);

  if (!activities.length) {
    return <p className="empty-activities">No activities planned yet.</p>;
  }

  const grouped = activities.reduce((acc, curr) => {
    if (!acc[curr.date]) acc[curr.date] = [];
    acc[curr.date].push(curr);
    return acc;
  }, {} as Record<string, Activity[]>);

  return (
    <section>
      <h2>Itinerary</h2>
      {Object.entries(grouped).sort(([a], [b]) => a.localeCompare(b)).map(([date, dayActivities]) => (
        <div key={date} className="itinerary-day">
          <h3 className="itinerary-day-header">
            {new Date(date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
          </h3>
          {dayActivities.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || (a.time || '').localeCompare(b.time || '')).map((activity) => (
            <div key={activity.id} className="trip-card activity-item" data-testid="activity-item">
              <div className="activity-item-content">
                <div className="activity-item-left">
                  {activity.category && activity.category !== 'Other' && (
                    <span className="category-badge" style={{ background: CATEGORY_COLORS[activity.category] }}>
                      {activity.category}
                    </span>
                  )}
                  <strong>{activity.title}</strong>
                  {activity.location && <span className="activity-location">{activity.location}</span>}
                  {activity.notes && <p className="activity-notes">{activity.notes}</p>}
                </div>
                <div className="activity-item-info">
                  {activity.cost ? <span className="activity-cost">${activity.cost}</span> : null}
                  <span className="activity-time">
                    {activity.time}
                    {activity.duration && activity.duration !== 60 && <span className="activity-duration"> ({activity.duration}m)</span>}
                  </span>
                  <div className="activity-actions">
                    <button onClick={() => onEdit(activity)}>Edit</button>
                    <button className="delete-btn" onClick={() => setDeleteTarget(activity.id!)}>Delete</button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      ))}
      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete activity?"
        message="This activity will be permanently removed."
        confirmLabel="Confirm"
        danger
        onConfirm={() => { if (deleteTarget) onDelete(deleteTarget); setDeleteTarget(null); }}
        onCancel={() => setDeleteTarget(null)}
      />
    </section>
  );
};

export default ItineraryList;
