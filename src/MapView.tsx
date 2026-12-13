import React, { useEffect, useState, useCallback, useRef, useImperativeHandle, forwardRef } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMapEvents, useMap, Polyline } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import type { Map as LeafletMap } from 'leaflet';
import type { Activity } from './db';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { focusMapOn } from './utils/mapFocus';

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

/** Imperative handle so the timeline can pan the map to an activity. */
export interface MapViewHandle {
  focusActivity: (lat: number, lng: number) => void;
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

const MapView = forwardRef<MapViewHandle, MapViewProps>(({ activities, onLocationSelect, selectedDate }, ref) => {
  const isOnline = useOnlineStatus();
  const [tileErrors, setTileErrors] = useState(false);
  const mapRef = useRef<LeafletMap | null>(null);

  useImperativeHandle(
    ref,
    () => ({
      focusActivity: (lat: number, lng: number) => {
        if (mapRef.current) focusMapOn(mapRef.current, lat, lng);
      },
    }),
    []
  );

  const handleTileError = useCallback(() => {
    setTileErrors(true);
  }, []);

  const handleTileLoad = useCallback(() => {
    setTileErrors(false);
  }, []);

  const filteredActivities = selectedDate
    ? activities.filter(a => a.date === selectedDate && a.lat && a.lng)
    : activities.filter(a => a.lat && a.lng);

  return (
    <div className="map-container" aria-label="Map showing activity locations" role="region">
      {(!isOnline && tileErrors) && (
        <div className="map-offline-overlay" role="status" aria-live="polite">
          Some map tiles unavailable offline
        </div>
      )}
      <MapContainer ref={mapRef} center={[20, 0]} zoom={2} style={{ height: '100%', width: '100%' }}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          eventHandlers={{
            tileerror: handleTileError,
            tileload: handleTileLoad,
          }}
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
        {filteredActivities.length >= 2 && (
          <Polyline
            positions={[...filteredActivities]
              .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
              .map(a => [a.lat!, a.lng!] as [number, number])}
            pathOptions={{ color: '#3b82f6', weight: 3, opacity: 0.6, dashArray: '8 4' }}
          />
        )}
        {onLocationSelect && <LocationPicker onSelect={onLocationSelect} />}
        <AutoCenter activities={filteredActivities} />
      </MapContainer>
      {onLocationSelect && <p className="map-hint">Click on the map to set location for new activity</p>}
    </div>
  );
});

MapView.displayName = 'MapView';

export default MapView;
