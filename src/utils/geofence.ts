import type { GeofenceZone, GeoPoint } from '../types/veera';

const EARTH_RADIUS_METERS = 6371000;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/**
 * Calculates great-circle distance in meters between two lat/lng points using the Haversine formula.
 */
export function haversineDistanceMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);

  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
  return EARTH_RADIUS_METERS * c;
}

export function isPointInsideGeofence(
  point: { lat: number; lng: number },
  zone: GeofenceZone
): boolean {
  return haversineDistanceMeters(point, { lat: zone.lat, lng: zone.lng }) <= zone.radiusMeters;
}

export interface GeofenceTransition {
  zone: GeofenceZone;
  event: 'enter' | 'exit';
  distanceMeters: number;
}

/**
 * Evaluates which geofence zones currently contain the point and returns enter/exit transitions.
 */
export function evaluateGeofenceTransitions(
  point: Pick<GeoPoint, 'lat' | 'lng'>,
  zones: GeofenceZone[],
  previousZoneIds: string[]
): { currentZoneIds: string[]; transitions: GeofenceTransition[] } {
  const prevSet = new Set(previousZoneIds);
  const currentZoneIds: string[] = [];
  const transitions: GeofenceTransition[] = [];

  for (const zone of zones) {
    const distanceMeters = Math.round(
      haversineDistanceMeters(point, { lat: zone.lat, lng: zone.lng })
    );
    const inside = distanceMeters <= zone.radiusMeters;
    if (inside) {
      currentZoneIds.push(zone.id);
      if (!prevSet.has(zone.id)) {
        transitions.push({ zone, event: 'enter', distanceMeters });
      }
    } else if (prevSet.has(zone.id)) {
      transitions.push({ zone, event: 'exit', distanceMeters });
    }
  }

  return { currentZoneIds, transitions };
}

export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return '0 m';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

export function distanceToNearestZone(
  point: { lat: number; lng: number },
  zones: GeofenceZone[]
): { zone: GeofenceZone; distanceMeters: number; inside: boolean } | null {
  if (zones.length === 0) return null;
  let best = zones[0];
  let bestDist = haversineDistanceMeters(point, { lat: best.lat, lng: best.lng });

  for (let i = 1; i < zones.length; i++) {
    const z = zones[i];
    const d = haversineDistanceMeters(point, { lat: z.lat, lng: z.lng });
    if (d < bestDist) {
      best = z;
      bestDist = d;
    }
  }

  return {
    zone: best,
    distanceMeters: Math.round(bestDist),
    inside: bestDist <= best.radiusMeters,
  };
}
