import { useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Wand2, Users, Sun, Sparkles, ClipboardList } from 'lucide-react';
import { db, deleteActivityWithTombstone, deleteDocumentWithTombstone, getCurrentUserId, getScopedActivities, getScopedDocuments, hasTripAccess } from './db';
import type { Activity, Document, ActivityCategory } from './db';
import { useToast } from './context/ToastContext';
import { useTripAccess } from './hooks/useTripAccess';
import BudgetCard from './components/BudgetCard';
import CurrencySettings from './components/CurrencySettings';
import ActivityForm from './components/ActivityForm';
import DayTimeline from './components/DayTimeline';
import DayExecution from './components/DayExecution';
import { useLiveSync } from './utils/useLiveSync';
import DocumentPanel from './components/DocumentPanel';
import MapView, { type MapViewHandle } from './MapView';
import BottomNav from './components/BottomNav';
import ExportButton from './components/ExportButton';
import EditActivityDialog from './components/EditActivityDialog';
import ShareDialog from './components/ShareDialog';
import { MagicWandModal } from './components/MagicWandModal';
import { RefineModal } from './components/RefineModal';
import { BudgetEstimateModal } from './components/BudgetEstimateModal';
import { PackingModal } from './components/PackingModal';
import './TripDetails.css';

const TripDetails: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const tripId = id;
  const currentUserId = getCurrentUserId();

  // Access-aware: shared trips are visible to members, not just the owner.
  const trip = useLiveQuery(async () => {
    if (!tripId) return null;
    const t = await db.trips.get(tripId);
    if (!t) return null;
    if (!(await hasTripAccess(tripId, currentUserId))) return null;
    return t;
  }, [tripId, currentUserId]);

  // Viewer gating: the server ACL is the real gate; this hides affordances.
  const { role: accessRole, canEdit } = useTripAccess(tripId);
  const isViewer = accessRole === 'viewer';

  const activities = useLiveQuery(
    () => (tripId ? getScopedActivities(tripId, currentUserId) : Promise.resolve([])),
    [tripId, currentUserId]
  );
  const documents = useLiveQuery(
    () => (tripId ? getScopedDocuments(tripId, currentUserId) : Promise.resolve([])),
    [tripId, currentUserId]
  );

  const [activeNavTab, setActiveNavTab] = useState('itinerary');
  // Live updates while this trip page is open (trip-execution T4): 30s pull +
  // visibility catch-up. No-ops in local-only mode.
  useLiveSync();
  const [selectedLocation, setSelectedLocation] = useState<{ lat: number; lng: number } | undefined>();
  const [editingActivity, setEditingActivity] = useState<Activity | null>(null);
  const [isMagicWandOpen, setIsMagicWandOpen] = useState(false);
  const [isRefineOpen, setIsRefineOpen] = useState(false);
  const [isBudgetEstimateOpen, setIsBudgetEstimateOpen] = useState(false);
  const [isPackingOpen, setIsPackingOpen] = useState(false);
  const [isShareOpen, setIsShareOpen] = useState(false);
  // Day-timeline quick-add: date handed to ActivityForm's initialDate.
  const [quickAddDate, setQuickAddDate] = useState<string | undefined>();
  const { showToast } = useToast();
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapViewRef = useRef<MapViewHandle>(null);

  const totalSpent = activities?.reduce((sum, act) => sum + (Number(act.cost) || 0), 0) || 0;

  if (trip === undefined) {
    return (
      <div className="dashboard-container" role="status">
        Loading trip...
      </div>
    );
  }

  if (trip === null) {
    return (
      <div className="dashboard-container">
        <h1>Trip not found</h1>
        <button type="button" onClick={() => navigate('/')}>Back</button>
      </div>
    );
  }

  const handleAddActivity = async (data: { title: string; date: string; time: string; cost: number; lat?: number; lng?: number; location: string; notes: string; duration: number; category: ActivityCategory }) => {
    if (!canEdit) return;
    const dayActivities = activities?.filter(a => a.date === data.date) || [];
    const maxSort = dayActivities.reduce((max, a) => Math.max(max, a.sortOrder ?? 0), -1);
    await db.activities.add({ 
      id: crypto.randomUUID(),
      tripId: tripId!, 
      userId: currentUserId,
      ...data, 
      sortOrder: maxSort + 1, 
      status: 'confirmed', 
      source: 'user' 
    });
    showToast('Activity added');
    setSelectedLocation(undefined);
    setQuickAddDate(undefined);
  };

  const handleEditActivity = (activity: Activity) => {
    setEditingActivity(activity);
  };

  const handleSaveActivity = async (id: string, updates: Partial<Activity>) => {
    if (!canEdit) return;
    await db.activities.update(id, updates);
    showToast('Activity updated');
    setEditingActivity(null);
  };

  const handleDeleteActivity = async (activityId: string) => {
    if (!canEdit) return;
    await deleteActivityWithTombstone(activityId, currentUserId);
    showToast('Activity deleted');
  };

  // Day-of check-off (trip-execution T2). completedAt + updatedAt ride the
  // JSON-blob sync mirror; null un-completes (`== null` covers both).
  const handleToggleComplete = async (activity: Activity) => {
    if (!canEdit) return;
    const completing = activity.completedAt == null;
    await db.activities.update(activity.id!, {
      completedAt: completing ? Date.now() : null,
      updatedAt: new Date().toISOString(),
    });
    showToast(completing ? 'Checked off' : 'Marked as not done');
  };

  // Quick notes append a timestamped line to the activity's notes
  // (trip-execution T3); the panel formats "[HH:MM] text".
  const handleSaveQuickNote = async (activity: Activity, line: string) => {
    if (!canEdit) return;
    const notes = activity.notes ? `${activity.notes}\n${line}` : line;
    await db.activities.update(activity.id!, { notes, updatedAt: new Date().toISOString() });
    showToast('Note added');
  };

  const handleReorderActivity = async (activityId: string, newSortOrder: number, targetDate?: string) => {
    if (!canEdit || !tripId) return;

    await db.transaction('rw', db.activities, async () => {
      // Read fresh rows INSIDE the transaction so concurrent writes can't
      // produce a stale reorder.
      const rows = await db.activities.where({ tripId }).toArray();
      const activity = rows.find(a => a.id === activityId);
      if (!activity) return;

      const date = targetDate || activity.date;
      const dayActivities = rows
        .filter(a => a.date === date && a.id !== activityId)
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

      dayActivities.splice(newSortOrder, 0, { ...activity, date, sortOrder: newSortOrder });

      for (let i = 0; i < dayActivities.length; i++) {
        await db.activities.update(dayActivities[i].id!, { sortOrder: i, date: dayActivities[i].date });
      }
      if (targetDate && targetDate !== activity.date) {
        const sourceDayActivities = rows
          .filter(a => a.date === activity.date && a.id !== activityId)
          .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
        for (let i = 0; i < sourceDayActivities.length; i++) {
          await db.activities.update(sourceDayActivities[i].id!, { sortOrder: i });
        }
      }
    });
  };

  const handleOptimizeDay = async (date: string, orderedIds: string[]) => {
    if (!canEdit || !tripId) return;

    // Re-index the whole day atomically in ONE transaction: orderedIds first,
    // then any unlisted rows for (tripId, date) keep their existing order.
    await db.transaction('rw', db.activities, async () => {
      const rows = await db.activities.where({ tripId }).toArray();
      const dayRows = rows.filter(a => a.date === date);
      const byId = new Map(dayRows.map(a => [a.id!, a]));

      const ordered: Activity[] = [];
      for (const id of orderedIds) {
        const row = byId.get(id);
        if (row) {
          ordered.push(row);
          byId.delete(id);
        }
      }
      const rest = [...byId.values()].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
      const finalOrder = [...ordered, ...rest];

      for (let i = 0; i < finalOrder.length; i++) {
        await db.activities.update(finalOrder[i].id!, { sortOrder: i });
      }
    });
  };

  const handleBudgetUpdate = async (newBudget: number) => {
    if (!canEdit) return;
    await db.trips.update(tripId!, { budget: newBudget });
  };

  const handleCurrencyUpdate = async (homeCurrency: string, tripCurrency: string, exchangeRate: number) => {
    if (!canEdit) return;
    await db.trips.update(tripId!, { homeCurrency, currency: tripCurrency, exchangeRate });
  };

  const handleUploadDocument = async (file: File, category: Document['category']) => {
    if (!canEdit) return;
    await db.documents.add({ 
      id: crypto.randomUUID(),
      tripId: tripId!, 
      userId: currentUserId,
      name: file.name, 
      type: file.type, 
      data: file, 
      category 
    });
    showToast('Document uploaded');
  };

  const handleDownloadDocument = (doc: Document) => {
    const url = URL.createObjectURL(doc.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = doc.name;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    // Defer cleanup so the browser has time to start the download.
    setTimeout(() => {
      URL.revokeObjectURL(url);
      a.remove();
    }, 1000);
  };

  const handleDeleteDocument = async (docId: string) => {
    if (!canEdit) return;
    await deleteDocumentWithTombstone(docId, currentUserId);
    showToast('Document deleted');
  };

  const handleTabChange = (tab: string) => {
    setActiveNavTab(tab);
  };

  return (
    <div className="vision-2-container">
      <header className="trip-details-header">
        <button className="back-btn" onClick={() => navigate('/')}>&larr; Back to Trips</button>
        <h1 className="trip-title">{trip.name}</h1>
        <div className="trip-details-actions">
          <button
            className={`share-btn day-mode-btn ${activeNavTab === 'today' ? 'active' : ''}`}
            onClick={() => handleTabChange(activeNavTab === 'today' ? 'itinerary' : 'today')}
            aria-pressed={activeNavTab === 'today'}
            title="Day mode"
            aria-label="Day mode"
          >
            <Sun size={20} />
          </button>
          <button
            className="share-btn"
            onClick={() => setIsShareOpen(true)}
            title="Share trip"
            aria-label={`Share trip ${trip.name}`}
          >
            <Users size={20} />
          </button>
          {canEdit && (
            <button
              className="share-btn"
              onClick={() => setIsRefineOpen(true)}
              title="Refine itinerary with AI"
              aria-label="Refine itinerary with AI"
            >
              <Sparkles size={20} />
            </button>
          )}
          {canEdit && (
            <button 
              className="magic-wand-btn"
              onClick={() => setIsMagicWandOpen(true)}
              title="Generate with AI"
              aria-label="Generate itinerary with AI"
            >
              <Wand2 size={20} />
            </button>
          )}
          {canEdit && (
            <button
              className="share-btn"
              onClick={() => setIsPackingOpen(true)}
              title="Packing list"
              aria-label="Packing list"
            >
              <ClipboardList size={20} />
            </button>
          )}
          <ExportButton
            trip={trip}
            activities={activities || []}
            documents={documents || []}
            mapRef={mapContainerRef}
          />
        </div>
      </header>

      {isViewer && (
        <p className="view-only-banner" role="status">
          You have view-only access to this trip. Ask the owner for edit access.
        </p>
      )}

      <div className="vision-2-layout">
        <aside className="left-pane">
          <div className="pane-scroll-area">
            {activeNavTab === 'itinerary' && (
              <div className="pane-content fade-in">
                <BudgetCard
                  budget={trip.budget || 0}
                  totalSpent={totalSpent}
                  onBudgetUpdate={handleBudgetUpdate}
                  tripCurrency={trip.currency}
                  homeCurrency={trip.homeCurrency}
                  exchangeRate={trip.exchangeRate}
                  readOnly={!canEdit}
                  onEstimate={canEdit ? () => setIsBudgetEstimateOpen(true) : undefined}
                />
                {canEdit && (
                  <CurrencySettings
                    homeCurrency={trip.homeCurrency || 'USD'}
                    tripCurrency={trip.currency || 'USD'}
                    exchangeRate={trip.exchangeRate || 1}
                    onUpdate={handleCurrencyUpdate}
                  />
                )}
                <div className="itinerary-section">
                  {canEdit && (
                    <ActivityForm
                      // Remount per quick-add so the form picks up the new
                      // initial date and opens; prop-driven, no effect sync.
                      key={quickAddDate ?? 'activity-form-idle'}
                      tripStartDate={trip.startDate}
                      tripEndDate={trip.endDate}
                      selectedLocation={selectedLocation}
                      initialDate={quickAddDate}
                      onSubmit={handleAddActivity}
                    />
                  )}
                  <DayTimeline
                    trip={trip}
                    activities={activities || []}
                    onDelete={handleDeleteActivity}
                    onEdit={handleEditActivity}
                    onReorder={handleReorderActivity}
                    onOptimizeDay={handleOptimizeDay}
                    onQuickAdd={canEdit ? setQuickAddDate : undefined}
                    onFocusActivity={(activity) => {
                      if (activity.lat != null && activity.lng != null) {
                        mapViewRef.current?.focusActivity(activity.lat, activity.lng);
                      }
                    }}
                    onToggleComplete={canEdit ? handleToggleComplete : undefined}
                    readOnly={!canEdit}
                  />
                </div>
              </div>
            )}

            {activeNavTab === 'today' && (
              <div className="pane-content fade-in">
                <DayExecution
                  trip={trip}
                  activities={activities || []}
                  canEdit={canEdit}
                  onToggleComplete={handleToggleComplete}
                  onSaveQuickNote={handleSaveQuickNote}
                />
              </div>
            )}

            {activeNavTab === 'documents' && (
              <div className="pane-content fade-in">
                <DocumentPanel
                  documents={documents || []}
                  onUpload={handleUploadDocument}
                  onDownload={handleDownloadDocument}
                  onDelete={handleDeleteDocument}
                  readOnly={!canEdit}
                />
              </div>
            )}
          </div>
        </aside>

        <main className="right-pane" ref={mapContainerRef}>
          <MapView
            ref={mapViewRef}
            activities={activities || []}
            onLocationSelect={(lat, lng) => setSelectedLocation({ lat, lng })}
          />
        </main>
      </div>

      <BottomNav
        activeTab={activeNavTab}
        onTabChange={handleTabChange}
      />

      <EditActivityDialog
        activity={editingActivity}
        tripStartDate={trip.startDate}
        tripEndDate={trip.endDate}
        onSave={handleSaveActivity}
        onClose={() => setEditingActivity(null)}
      />

      <ShareDialog
        open={isShareOpen}
        onClose={() => setIsShareOpen(false)}
        tripId={tripId!}
        tripName={trip.name}
      />

      {isMagicWandOpen && (
        <MagicWandModal 
          tripId={tripId!} 
          onClose={() => setIsMagicWandOpen(false)} 
          onComplete={() => {
            setIsMagicWandOpen(false);
            showToast('AI suggestions imported!');
          }}
        />
      )}

      {isRefineOpen && (
        <RefineModal
          tripId={tripId!}
          trip={trip}
          activities={activities || []}
          onClose={() => setIsRefineOpen(false)}
          onComplete={() => {
            setIsRefineOpen(false);
            showToast('AI suggestions added!');
          }}
        />
      )}

      {isBudgetEstimateOpen && (
        <BudgetEstimateModal
          trip={trip}
          activities={activities || []}
          onClose={() => setIsBudgetEstimateOpen(false)}
          onComplete={() => {
            setIsBudgetEstimateOpen(false);
            showToast('Budget estimates applied!');
          }}
        />
      )}

      {isPackingOpen && (
        <PackingModal
          tripId={tripId!}
          trip={trip}
          activities={activities || []}
          onClose={() => setIsPackingOpen(false)}
        />
      )}
    </div>
  );
};

export default TripDetails;
