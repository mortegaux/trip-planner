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

interface GeoActivity {
  id: number;
  lat: number;
  lng: number;
}

export function optimizeRoute(activities: GeoActivity[]): number[] {
  if (activities.length <= 1) return activities.map(a => a.id);

  const visited = new Set<number>();
  const order: number[] = [];
  let current = activities[0];
  visited.add(current.id);
  order.push(current.id);

  while (visited.size < activities.length) {
    let nearest: GeoActivity | null = null;
    let nearestDist = Infinity;

    for (const a of activities) {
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
    }
  }

  return order;
}
