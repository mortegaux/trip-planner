/**
 * Map focus helper (itinerary-planning T3). Pure + structurally typed so it
 * is unit-testable without a Leaflet instance or jsdom map plumbing.
 */
export interface MapFocusTarget {
  setView(center: [number, number], zoom: number, options?: { animate?: boolean }): unknown;
  getZoom(): number;
}

/**
 * Pan/zoom the map to a point. Never zooms out past the current view below
 * `minZoom` - focusing an activity should bring you closer, not farther.
 */
export function focusMapOn(map: MapFocusTarget, lat: number, lng: number, minZoom = 14): void {
  map.setView([lat, lng], Math.max(map.getZoom(), minZoom), { animate: true });
}