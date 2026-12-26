import test from 'node:test';
import assert from 'node:assert/strict';
import {
  distanceToNearestZone,
  evaluateGeofenceTransitions,
  formatDistance,
  haversineDistanceMeters,
  isPointInsideGeofence,
} from './geofence';
import type { GeofenceZone } from '../types/veera';

const homeZone: GeofenceZone = {
  id: 'zone-home',
  name: 'Home',
  address: '412 Maple Street',
  lat: 37.4419,
  lng: -122.143,
  radiusMeters: 250,
  color: '#16A34A',
  notifyEnter: true,
  notifyExit: true,
};

const schoolZone: GeofenceZone = {
  id: 'zone-school',
  name: 'Oakridge School',
  address: '890 Oakridge Ave',
  lat: 37.4478,
  lng: -122.1536,
  radiusMeters: 300,
  color: '#1E7CF2',
  notifyEnter: true,
  notifyExit: true,
};

test('haversineDistanceMeters returns 0 for identical coordinates', () => {
  const dist = haversineDistanceMeters(homeZone, homeZone);
  assert.equal(dist, 0);
});

test('haversineDistanceMeters computes accurate distance between Home and School', () => {
  const dist = haversineDistanceMeters(homeZone, schoolZone);
  assert.ok(dist > 1000 && dist < 1300, `Expected ~1140m, got ${dist}`);
});

test('isPointInsideGeofence accurately detects inside and outside points', () => {
  assert.equal(isPointInsideGeofence({ lat: 37.4419, lng: -122.143 }, homeZone), true);
  assert.equal(isPointInsideGeofence({ lat: 37.4478, lng: -122.1536 }, homeZone), false);
});

test('evaluateGeofenceTransitions detects simultaneous exit and enter transitions', () => {
  const result = evaluateGeofenceTransitions(
    { lat: schoolZone.lat, lng: schoolZone.lng },
    [homeZone, schoolZone],
    ['zone-home']
  );

  assert.deepEqual(result.currentZoneIds, ['zone-school']);
  assert.equal(result.transitions.length, 2);
  const exit = result.transitions.find((t) => t.zone.id === 'zone-home');
  const enter = result.transitions.find((t) => t.zone.id === 'zone-school');
  assert.equal(exit?.event, 'exit');
  assert.equal(enter?.event, 'enter');
});

test('formatDistance formats meters and kilometers cleanly', () => {
  assert.equal(formatDistance(145.6), '146 m');
  assert.equal(formatDistance(1540), '1.5 km');
});

test('distanceToNearestZone returns closest zone and inside flag', () => {
  const nearest = distanceToNearestZone(
    { lat: 37.4488, lng: -122.1649 },
    [homeZone, schoolZone]
  );
  assert.ok(nearest !== null);
  assert.equal(nearest.zone.id, 'zone-school');
  assert.equal(nearest.inside, false);
});
