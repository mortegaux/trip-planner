import React, { useEffect, useMemo, useState, useCallback, useRef, useImperativeHandle, forwardRef } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMapEvents, useMap, Polyline } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import type { Map as LeafletMap } from 'leaflet';
import type { Activity } from './db';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { focusMapOn } from './utils/mapFocus';
import { formatCurrency } from './utils/currency';
import './MapView.css';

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
  /** Optional picked location (e.g. from the location picker) shown as a distinct pin. */
  pickedLocation?: { lat: number; lng: number };
  currency?: string;
  onAddAtLocation?: (lat: number, lng: number) => void;
  onClearPickedLocation?: () => void;
}

/** Imperative handle so the timeline can pan the map to an activity. */
export interface MapViewHandle {
  focusActivity: (lat: number, lng: number) => void;
}

/** Numbered div-icon pin matching the itinerary order (1-based). */
function numberedIcon(index: number): L.DivIcon {
  return L.divIcon({
    className: 'map-pin-wrapper',
    html: `<span class="map-pin">${index + 1}</span>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    popupAnchor: [0, -16],
  });
}

/** Distinct pin for the picked location. */
function pickedIcon(): L.DivIcon {
  return L.divIcon({
    className: 'map-pin-wrapper',
    html: '<span class="map-pin map-pin--picked">+</span>',
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  });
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

/** Floating control that re-fits the map to all visible stops on demand. */
const FitAllControl: React.FC<{ activities: Activity[] }> = ({ activities }) => {
  const map = useMap();

  const handleClick = useCallback(() => {
    const points = activities
      .filter(hasValidCoords)
      .map(a => [a.lat, a.lng] as [number, number]);
    if (points.length === 0) return;
    const bounds = L.latLngBounds(points);
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [48, 48] });
    }
  }, [activities, map]);

  return (
    <button type="button" className="map-fit-btn" onClick={handleClick}>
      Fit all stops
    </button>
  );
};

const MapView = forwardRef<MapViewHandle, MapViewProps>(({
  activities, onLocationSelect, selectedDate, pickedLocation,
  currency, onAddAtLocation, onClearPickedLocation,
}, ref) => {
  const isOnline = useOnlineStatus();
  const [tileErrors, setTileErrors] = useState(false);
  const mapRef = useRef<LeafletMap | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pickedMarkerRef = useRef<L.Marker | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      mapRef.current?.invalidateSize();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (pickedLocation && pickedMarkerRef.current) {
      pickedMarkerRef.current.openPopup();
    }
  }, [pickedLocation]);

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

  // Sorted by itinerary order (date, then sortOrder) so the numbered pins,
  // the Polyline, and the timeline all agree on the same sequence.
  const filteredActivities = useMemo(
    () =>
      (selectedDate
        ? activities.filter(a => a.date === selectedDate && hasValidCoords(a))
        : activities.filter(hasValidCoords))
        .slice()
        .sort((a, b) => a.date.localeCompare(b.date) || (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    [activities, selectedDate],
  );

  return (
    <div ref={containerRef} className="map-container" aria-label="Map showing activity locations" role="region">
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
        {filteredActivities.map((activity, index) => (
          <Marker
            key={activity.id}
            position={[activity.lat!, activity.lng!]}
            icon={numberedIcon(index)}
          >
            <Popup>
              <strong>{activity.title}</strong><br />
              {activity.time && <span>Time: {activity.time}<br /></span>}
              {activity.cost ? <span>Cost: {formatCurrency(activity.cost, currency || 'USD')}</span> : null}
            </Popup>
          </Marker>
        ))}
        {pickedLocation && (
          <Marker
            ref={pickedMarkerRef}
            position={[pickedLocation.lat, pickedLocation.lng]}
            icon={pickedIcon()}
          >
            <Popup>
              <div className="map-picked-popup">
                <strong>Pinned location</strong>
                <span className="map-picked-coords">
                  {pickedLocation.lat.toFixed(4)}, {pickedLocation.lng.toFixed(4)}
                </span>
                {(onAddAtLocation || onClearPickedLocation) && (
                  <div className="map-popup-actions">
                    {onAddAtLocation && (
                      <button
                        type="button"
                        className="map-popup-add-btn"
                        onClick={() => onAddAtLocation(pickedLocation.lat, pickedLocation.lng)}
                      >
                        + Add activity here
                      </button>
                    )}
                    {onClearPickedLocation && (
                      <button
                        type="button"
                        className="map-popup-clear-btn"
                        onClick={onClearPickedLocation}
                      >
                        Clear
                      </button>
                    )}
                  </div>
                )}
              </div>
            </Popup>
          </Marker>
        )}
        {filteredActivities.length >= 2 && (
          <Polyline
            positions={filteredActivities.map(a => [a.lat!, a.lng!] as [number, number])}
            pathOptions={{ color: '#3b82f6', weight: 3, opacity: 0.6, dashArray: '8 4' }}
          />
        )}
        {onLocationSelect && <LocationPicker onSelect={onLocationSelect} />}
        <AutoCenter activities={filteredActivities} />
        {filteredActivities.length > 0 && <FitAllControl activities={filteredActivities} />}
      </MapContainer>
      {pickedLocation ? (
        <div className="map-pin-banner" role="status" aria-live="polite">
          <span className="map-pin-banner-text">
            Pinned: {pickedLocation.lat.toFixed(4)}, {pickedLocation.lng.toFixed(4)}
          </span>
          {onAddAtLocation && (
            <button
              type="button"
              className="map-pin-banner-add"
              onClick={() => onAddAtLocation(pickedLocation.lat, pickedLocation.lng)}
            >
              + Add activity here
            </button>
          )}
          {onClearPickedLocation && (
            <button
              type="button"
              className="map-pin-banner-clear"
              onClick={onClearPickedLocation}
              aria-label="Clear map pin"
            >
              Clear
            </button>
          )}
        </div>
      ) : onLocationSelect ? (
        <p className="map-hint">Click anywhere on the map to pin a new activity</p>
      ) : null}
    </div>
  );
});

MapView.displayName = 'MapView';

export default MapView;