import React from 'react';
import './ActivityForm.css'; // Reuse some base styles or define new ones in TripDashboard.css

interface SampleTripCardProps {
  title: string;
  description: string;
  emoji: string;
  onClick: () => void;
}

export const SampleTripCard: React.FC<SampleTripCardProps> = ({ title, description, emoji, onClick }) => {
  return (
    <div className="sample-trip-card" onClick={onClick}>
      <div className="sample-trip-emoji">{emoji}</div>
      <div className="sample-trip-info">
        <h3>{title}</h3>
        <p>{description}</p>
      </div>
    </div>
  );
};
