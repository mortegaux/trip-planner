import React, { useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMapEvents, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import type { Activity } from './db';

// Fix for default marker icons in Leaflet with React
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

const DefaultIcon = L.icon({
    iconUrl: markerIcon,
    shadowUrl: markerShadow,
    iconSize: [25, 41],
    iconAnchor: [12, 41]
});

L.Marker.prototype.options.icon = DefaultIcon;

interface MapViewProps {
  activities: Activity[];
  onLocationSelect?: (lat: number, lng: number) => void;
  selectedDate?: string;
}

const LocationPicker: React.FC<{ onSelect: (lat: number, lng: number) => void }> = ({ onSelect }) => {
  useMapEvents({
    click(e) {
      onSelect(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
};

const AutoCenter: React.FC<{ activities: Activity[] }> = ({ activities }) => {
  const map = useMap();
  useEffect(() => {
    if (activities.length > 0) {
      const bounds = L.latLngBounds(activities.filter(a => a.lat && a.lng).map(a => [a.lat!, a.lng!] as [number, number]));
      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [50, 50] });
      }
    }
  }, [activities, map]);
  return null;
};

const MapView: React.FC<MapViewProps> = ({ activities, onLocationSelect, selectedDate }) => {
  const filteredActivities = selectedDate 
    ? activities.filter(a => a.date === selectedDate && a.lat && a.lng)
    : activities.filter(a => a.lat && a.lng);

  return (
    <div style={{ height: '400px', width: '100%', borderRadius: '12px', overflow: 'hidden', border: '1px solid var(--border-color)', marginBottom: '1.5rem' }}>
      <MapContainer center={[20, 0]} zoom={2} style={{ height: '100%', width: '100%' }}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {filteredActivities.map((activity) => (
          <Marker key={activity.id} position={[activity.lat!, activity.lng!]}>
            <Popup>
              <strong>{activity.title}</strong><br />
              {activity.time && <span>Time: {activity.time}<br /></span>}
              {activity.cost ? <span>Cost: ${activity.cost}</span> : null}
            </Popup>
          </Marker>
        ))}
        {onLocationSelect && <LocationPicker onSelect={onLocationSelect} />}
        <AutoCenter activities={filteredActivities} />
      </MapContainer>
      {onLocationSelect && <p style={{ fontSize: '0.8rem', opacity: 0.7, marginTop: '0.5rem' }}>Click on the map to set location for new activity</p>}
    </div>
  );
};

export default MapView;
