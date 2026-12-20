import React, { useEffect, useMemo, useState, useCallback, useRef, useImperativeHandle, forwardRef } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMapEvents, useMap, Polyline } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import type { Map as LeafletMap } from 'leaflet';
import type { Activity } from './db';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { focusMapOn } from './utils/mapFocus';
import { formatCurrency } from './utils/currency';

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

/**
 * Type guard for activities with usable coordinates. Uses `typeof` checks so
 * valid `(0, 0)` equator/prime-meridian coordinates are NOT dropped (the old
 * truthiness check `a.lat && a.lng` silently discarded them).
 */
function hasValidCoords(a: Activity): a is Activity & { lat: number; lng: number } {
  return (
    typeof a.lat === 'number' &&
    typeof a.lng === 'number' &&
    Number.isFinite(a.lat) &&
    Number.isFinite(a.lng)
  );
}

const AutoCenter: React.FC<{ activities: Activity[] }> = ({ activities }) => {
  const map = useMap();

  // Stable string key of the geocoded points. `fitBounds` fires ONLY when the
  // actual coordinates change — never on unrelated re-renders, so it never
  // fights user clicks/pans.
  const coordsKey = useMemo(
    () =>
      activities
        .filter(hasValidCoords)
        .map(a => `${a.id}:${a.lat},${a.lng}`)
        .join('|'),
    [activities],
  );

  // Points are derived from the stable key, so the effect below depends only
  // on primitives ([coordsKey, map]) and satisfies exhaustive-deps/refs rules.
  const points = useMemo(() => {
    if (!coordsKey) return [];
    return coordsKey.split('|').map(entry => {
      const sep = entry.indexOf(':');
      const [latStr, lngStr] = entry.slice(sep + 1).split(',');
      return [Number(latStr), Number(lngStr)] as [number, number];
    });
  }, [coordsKey]);

  useEffect(() => {
    if (points.length > 0) {
      const bounds = L.latLngBounds(points);
      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [50, 50] });
      }
    }
  }, [coordsKey, points, map]);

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
    ? activities.filter(a => a.date === selectedDate && hasValidCoords(a))
    : activities.filter(hasValidCoords);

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
              {activity.cost ? <span>Cost: {formatCurrency(activity.cost, 'USD')}</span> : null}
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
