import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { SAMPLE_TRIPS, type SampleTrip } from '../data/samples';
import { SampleTripCard } from './SampleTripCard';
import { importTrip } from '../utils/importTrip';

export const WelcomeOverlay: React.FC = () => {
  const [isVisible, setIsVisible] = useState(() => {
    try {
      if (typeof localStorage !== 'undefined') {
        return !localStorage.getItem('fre_completed');
      }
    } catch {
      // Fallback
    }
    return false;
  });
  const [view, setView] = useState<'intro' | 'samples'>('intro');
  const navigate = useNavigate();

  if (!isVisible) return null;

  const handleStartPlanning = () => {
    localStorage.setItem('fre_completed', 'true');
    setIsVisible(false);
  };

  const handleImportSample = async (sample: SampleTrip) => {
    try {
      const tripId = await importTrip(sample.data);
      localStorage.setItem('fre_completed', 'true');
      setIsVisible(false);
      navigate(`/trip/${tripId}`);
    } catch (error) {
      console.error('Failed to import sample trip:', error);
    }
  };

  return (
    <dialog open className="fre-overlay">
      <div className="fre-backdrop" onClick={() => setIsVisible(false)} />
      <div className="fre-content">
        {view === 'intro' ? (
          <div className="fre-intro">
            <h1>Welcome to Trip Planner ✈️</h1>
            <p>Your all-in-one, offline-first travel companion. Plan itineraries, track budgets, and store documents without needing Wi-Fi.</p>
            <div className="fre-actions">
              <button className="btn-primary" onClick={handleStartPlanning}>Start Planning</button>
              <button className="btn-secondary" onClick={() => setView('samples')}>Explore Samples</button>
            </div>
          </div>
        ) : (
          <div className="fre-samples">
            <h2>Explore Sample Trips</h2>
            <p>Pick a trip to see how Trip Planner works!</p>
            <div className="sample-grid">
              {SAMPLE_TRIPS.map(sample => (
                <SampleTripCard 
                  key={sample.id} 
                  title={sample.title} 
                  description={sample.description} 
                  emoji={sample.emoji} 
                  onClick={() => handleImportSample(sample)} 
                />
              ))}
            </div>
            <button className="btn-text" onClick={() => setView('intro')}>← Back</button>
          </div>
        )}
      </div>
    </dialog>
  );
};
