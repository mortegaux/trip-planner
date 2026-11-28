import { useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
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
import './TripDetails.css';

const TripDetails: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const tripId = Number(id);

  const trip = useLiveQuery(() => db.trips.get(tripId), [tripId]);
  const activities = useLiveQuery(() => db.activities.where({ tripId }).toArray(), [tripId]);
  const documents = useLiveQuery(() => db.documents.where({ tripId }).toArray(), [tripId]);

  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [activeNavTab, setActiveNavTab] = useState('itinerary');
  const [selectedLocation, setSelectedLocation] = useState<{ lat: number; lng: number } | undefined>();
  const [editingActivity, setEditingActivity] = useState<Activity | null>(null);
  const { showToast } = useToast();
  const budgetRef = useRef<HTMLElement>(null);
  const documentsRef = useRef<HTMLElement>(null);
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
      tripId, 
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

  const handleSaveActivity = async (id: number, updates: Partial<Activity>) => {
    await db.activities.update(id, updates);
    showToast('Activity updated');
    setEditingActivity(null);
  };

  const handleDeleteActivity = async (activityId: number) => {
    await db.activities.delete(activityId);
    showToast('Activity deleted');
  };

  const handleReorderActivity = async (activityId: number, newSortOrder: number, targetDate?: string) => {
    const activity = activities?.find(a => a.id === activityId);
    if (!activity) return;

    const date = targetDate || activity.date;

    // Get activities for the target day, excluding the moved one
    const dayActivities = (activities || [])
      .filter(a => a.date === date && a.id !== activityId)
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

    // Insert at new position
    dayActivities.splice(newSortOrder, 0, { ...activity, date, sortOrder: newSortOrder });

    // Batch update all sortOrders for the day
    await db.transaction('rw', db.activities, async () => {
      for (let i = 0; i < dayActivities.length; i++) {
        await db.activities.update(dayActivities[i].id!, { sortOrder: i, date: dayActivities[i].date });
      }
      // If cross-day, also reindex the source day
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
    await db.trips.update(tripId, { budget: newBudget });
  };

  const handleCurrencyUpdate = async (homeCurrency: string, tripCurrency: string, exchangeRate: number) => {
    await db.trips.update(tripId, { homeCurrency, currency: tripCurrency, exchangeRate });
  };

  const handleUploadDocument = async (file: File, category: Document['category']) => {
    await db.documents.add({ tripId, name: file.name, type: file.type, data: file, category });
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

  const handleDeleteDocument = async (docId: number) => {
    await db.documents.delete(docId);
    showToast('Document deleted');
  };

  const handleTabChange = (tab: string) => {
    setActiveNavTab(tab);
    if (tab === 'map') {
      setViewMode('map');
      return;
    }
    setViewMode('list');
    if (tab === 'budget') {
      budgetRef.current?.scrollIntoView({ behavior: 'smooth' });
    } else if (tab === 'documents') {
      documentsRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div className="dashboard-container">
      <header className="trip-details-header">
        <button className="back-btn" onClick={() => navigate('/')}>&larr; Back to Trips</button>
        <h1>{trip.name}</h1>
        <div className="trip-details-actions">
          <ExportButton
            trip={trip}
            activities={activities || []}
            documents={documents || []}
            mapRef={mapContainerRef}
          />
          <div className="view-toggle" role="group" aria-label="View mode">
            <button className={viewMode === 'list' ? 'active' : 'inactive'} onClick={() => setViewMode('list')} aria-pressed={viewMode === 'list'}>List</button>
            <button className={viewMode === 'map' ? 'active' : 'inactive'} onClick={() => setViewMode('map')} aria-pressed={viewMode === 'map'}>Map</button>
          </div>
        </div>
      </header>

      <section aria-label="Budget" ref={budgetRef}>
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
      </section>

      <div className="trip-details-layout">
        <section aria-label="Itinerary">
          <div ref={mapContainerRef}>
            {viewMode === 'map' && (
              <MapView
                activities={activities || []}
                onLocationSelect={(lat, lng) => setSelectedLocation({ lat, lng })}
              />
            )}
          </div>
          <ActivityForm
            tripStartDate={trip.startDate}
            tripEndDate={trip.endDate}
            selectedLocation={selectedLocation}
            onSubmit={handleAddActivity}
          />
          {viewMode === 'list' && (
            <ItineraryList
              activities={activities || []}
              onDelete={handleDeleteActivity}
              onEdit={handleEditActivity}
              onReorder={handleReorderActivity}
            />
          )}
        </section>
        <section aria-label="Documents" ref={documentsRef}>
          <DocumentPanel
            documents={documents || []}
            onUpload={handleUploadDocument}
            onDownload={handleDownloadDocument}
            onDelete={handleDeleteDocument}
          />
        </section>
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
    </div>
  );
};

export default TripDetails;
