export function haversineDistance(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export interface GeoActivity {
  id: string;
  lat: number;
  lng: number;
}

/**
 * Orders activities via nearest-neighbor starting from the first valid stop.
 * Filters out non-finite coordinates (0 is a valid coordinate!) and
 * deduplicates by id (first occurrence wins) so the loop always terminates.
 */
export function optimizeRoute(activities: GeoActivity[]): string[] {
  const seen = new Set<string>();
  const valid: GeoActivity[] = [];
  for (const a of activities) {
    if (!a || a.id == null) continue;
    if (!Number.isFinite(a.lat) || !Number.isFinite(a.lng)) continue;
    if (seen.has(a.id)) continue;
    seen.add(a.id);
    valid.push(a);
  }

  if (valid.length <= 1) return valid.map(a => a.id);

  const visited = new Set<string>();
  const order: string[] = [];
  let current = valid[0];
  visited.add(current.id);
  order.push(current.id);

  while (visited.size < valid.length) {
    let nearest: GeoActivity | null = null;
    let nearestDist = Infinity;

    for (const a of valid) {
      if (visited.has(a.id)) continue;
      const dist = haversineDistance(current.lat, current.lng, a.lat, a.lng);
      if (dist < nearestDist) {
        nearestDist = dist;
        nearest = a;
      }
    }

    if (nearest) {
      visited.add(nearest.id);
      order.push(nearest.id);
      current = nearest;
    } else {
      break;
    }
  }

  return order;
}

/**
 * Sums haversine distances between consecutive stops that have finite
 * lat/lng coordinates.
 */
export function calculateRouteDistance(stops: Array<{ lat?: number; lng?: number }>): number {
  const valid = stops.filter(
    s => s && Number.isFinite(s.lat) && Number.isFinite(s.lng),
  ) as Array<{ lat: number; lng: number }>;

  let total = 0;
  for (let i = 0; i < valid.length - 1; i++) {
    total += haversineDistance(valid[i].lat, valid[i].lng, valid[i + 1].lat, valid[i + 1].lng);
  }
  return total;
}