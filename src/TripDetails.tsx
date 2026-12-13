import { useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Wand2 } from 'lucide-react';
import { db, deleteActivityWithTombstone, deleteDocumentWithTombstone, getCurrentUserId, getScopedActivities, getScopedDocuments } from './db';
import type { Activity, Document, ActivityCategory } from './db';
import { useToast } from './context/ToastContext';
import BudgetCard from './components/BudgetCard';
import CurrencySettings from './components/CurrencySettings';
import ActivityForm from './components/ActivityForm';
import ItineraryList from './components/ItineraryList';
import DocumentPanel from './components/DocumentPanel';
import MapView from './MapView';
import BottomNav from './components/BottomNav';
import ExportButton from './components/ExportButton';
import EditActivityDialog from './components/EditActivityDialog';
import { MagicWandModal } from './components/MagicWandModal';
import './TripDetails.css';

const TripDetails: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const tripId = id;
  const currentUserId = getCurrentUserId();

  const trip = useLiveQuery(async () => {
    if (!tripId) return undefined;
    const t = await db.trips.get(tripId);
    if (t && t.userId && t.userId !== currentUserId && currentUserId !== 'default-user') {
      return undefined;
    }
    return t;
  }, [tripId, currentUserId]);

  const activities = useLiveQuery(
    () => (tripId ? getScopedActivities(tripId, currentUserId) : Promise.resolve([])),
    [tripId, currentUserId]
  );
  const documents = useLiveQuery(
    () => (tripId ? getScopedDocuments(tripId, currentUserId) : Promise.resolve([])),
    [tripId, currentUserId]
  );

  const [activeNavTab, setActiveNavTab] = useState('itinerary');
  const [selectedLocation, setSelectedLocation] = useState<{ lat: number; lng: number } | undefined>();
  const [editingActivity, setEditingActivity] = useState<Activity | null>(null);
  const [isMagicWandOpen, setIsMagicWandOpen] = useState(false);
  const { showToast } = useToast();
  const mapContainerRef = useRef<HTMLDivElement>(null);

  const totalSpent = activities?.reduce((sum, act) => sum + (Number(act.cost) || 0), 0) || 0;

  if (!trip) {
    return (
      <div className="dashboard-container">
        <h1>Trip not found</h1>
        <button onClick={() => navigate('/')}>Back</button>
      </div>
    );
  }

  const handleAddActivity = async (data: { title: string; date: string; time: string; cost: number; lat?: number; lng?: number; location: string; notes: string; duration: number; category: ActivityCategory }) => {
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
  };

  const handleEditActivity = (activity: Activity) => {
    setEditingActivity(activity);
  };

  const handleSaveActivity = async (id: string, updates: Partial<Activity>) => {
    await db.activities.update(id, updates);
    showToast('Activity updated');
    setEditingActivity(null);
  };

  const handleDeleteActivity = async (activityId: string) => {
    await deleteActivityWithTombstone(activityId, currentUserId);
    showToast('Activity deleted');
  };

  const handleReorderActivity = async (activityId: string, newSortOrder: number, targetDate?: string) => {
    const activity = activities?.find(a => a.id === activityId);
    if (!activity) return;

    const date = targetDate || activity.date;
    const dayActivities = (activities || [])
      .filter(a => a.date === date && a.id !== activityId)
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

    dayActivities.splice(newSortOrder, 0, { ...activity, date, sortOrder: newSortOrder });

    await db.transaction('rw', db.activities, async () => {
      for (let i = 0; i < dayActivities.length; i++) {
        await db.activities.update(dayActivities[i].id!, { sortOrder: i, date: dayActivities[i].date });
      }
      if (targetDate && targetDate !== activity.date) {
        const sourceDayActivities = (activities || [])
          .filter(a => a.date === activity.date && a.id !== activityId)
          .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
        for (let i = 0; i < sourceDayActivities.length; i++) {
          await db.activities.update(sourceDayActivities[i].id!, { sortOrder: i });
        }
      }
    });
  };

  const handleBudgetUpdate = async (newBudget: number) => {
    await db.trips.update(tripId!, { budget: newBudget });
  };

  const handleCurrencyUpdate = async (homeCurrency: string, tripCurrency: string, exchangeRate: number) => {
    await db.trips.update(tripId!, { homeCurrency, currency: tripCurrency, exchangeRate });
  };

  const handleUploadDocument = async (file: File, category: Document['category']) => {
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
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDeleteDocument = async (docId: string) => {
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
            className="magic-wand-btn"
            onClick={() => setIsMagicWandOpen(true)}
            title="Generate with AI"
            aria-label="Generate itinerary with AI"
          >
            <Wand2 size={20} />
          </button>
          <ExportButton
            trip={trip}
            activities={activities || []}
            documents={documents || []}
            mapRef={mapContainerRef}
          />
        </div>
      </header>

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
                />
                {trip?.budget && (
                  <CurrencySettings
                    homeCurrency={trip.homeCurrency || 'USD'}
                    tripCurrency={trip.currency || 'USD'}
                    exchangeRate={trip.exchangeRate || 1}
                    onUpdate={handleCurrencyUpdate}
                  />
                )}
                <div className="itinerary-section">
                  <ActivityForm
                    tripStartDate={trip.startDate}
                    tripEndDate={trip.endDate}
                    selectedLocation={selectedLocation}
                    onSubmit={handleAddActivity}
                  />
                  <ItineraryList
                    activities={activities || []}
                    onDelete={handleDeleteActivity}
                    onEdit={handleEditActivity}
                    onReorder={handleReorderActivity}
                  />
                </div>
              </div>
            )}

            {activeNavTab === 'documents' && (
              <div className="pane-content fade-in">
                <DocumentPanel
                  documents={documents || []}
                  onUpload={handleUploadDocument}
                  onDownload={handleDownloadDocument}
                  onDelete={handleDeleteDocument}
                />
              </div>
            )}
          </div>
        </aside>

        <main className="right-pane" ref={mapContainerRef}>
          <MapView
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
    </div>
  );
};

export default TripDetails;
