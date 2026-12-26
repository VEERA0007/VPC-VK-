import { useEffect, useRef, useState } from 'react';
import {
  APIProvider,
  Map as GoogleMap,
  AdvancedMarker,
  useMap,
} from '@vis.gl/react-google-maps';
import {
  MapPin,
  Navigation,
  Plus,
  ShieldCheck,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import { LOCATION_PRESETS } from '../../data/seed';
import {
  distanceToNearestZone,
  formatDistance,
  haversineDistanceMeters,
} from '../../utils/geofence';
import { formatRelativeTime } from '../../utils/rules';
import { Toggle } from '../shared/Toggle';
import type { ChildDevice, GeofenceZone } from '../../types/veera';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();

interface MapOverlaysProps {
  device: ChildDevice;
  geofences: GeofenceZone[];
  focusTarget: { lat: number; lng: number } | null;
}

interface MapOverlayHandle {
  setMap: (map: unknown | null) => void;
}

interface GoogleMapsRuntime {
  maps?: {
    Circle: new (opts: Record<string, unknown>) => MapOverlayHandle;
    Polyline: new (opts: Record<string, unknown>) => MapOverlayHandle;
  };
}

function ImperativeOverlays({ device, geofences, focusTarget }: MapOverlaysProps) {
  const map = useMap();
  const circlesRef = useRef<MapOverlayHandle[]>([]);
  const polylineRef = useRef<MapOverlayHandle | null>(null);

  useEffect(() => {
    const g = (window as unknown as { google?: GoogleMapsRuntime }).google;
    if (!map || !g?.maps) return;

    // Clear previous circles
    circlesRef.current.forEach((c) => c.setMap(null));
    circlesRef.current = geofences.map(
      (z) =>
        new g.maps!.Circle({
          map,
          center: { lat: z.lat, lng: z.lng },
          radius: z.radiusMeters,
          fillColor: z.color,
          fillOpacity: 0.14,
          strokeColor: z.color,
          strokeOpacity: 0.85,
          strokeWeight: 2,
          clickable: false,
        })
    );

    if (polylineRef.current) {
      polylineRef.current.setMap(null);
      polylineRef.current = null;
    }

    if (device.locationHistory.length > 1) {
      polylineRef.current = new g.maps.Polyline({
        map,
        path: device.locationHistory.map((p) => ({ lat: p.lat, lng: p.lng })),
        geodesic: true,
        strokeColor: '#1E7CF2',
        strokeOpacity: 0.8,
        strokeWeight: 3,
      });
    }

    return () => {
      circlesRef.current.forEach((c) => c.setMap(null));
      circlesRef.current = [];
      if (polylineRef.current) {
        polylineRef.current.setMap(null);
        polylineRef.current = null;
      }
    };
  }, [map, geofences, device.locationHistory]);

  useEffect(() => {
    if (map && focusTarget) {
      map.panTo(focusTarget);
      map.setZoom(15);
    }
  }, [map, focusTarget]);

  return null;
}

function FallbackTacticalMap({
  device,
  geofences,
}: {
  device: ChildDevice;
  geofences: GeofenceZone[];
}) {
  // Deterministic equirectangular projection inside Palo Alto bounds
  const minLat = 37.43;
  const maxLat = 37.454;
  const minLng = -122.171;
  const maxLng = -122.126;

  const project = (lat: number, lng: number) => ({
    x: ((lng - minLng) / (maxLng - minLng)) * 100,
    y: (1 - (lat - minLat) / (maxLat - minLat)) * 100,
  });

  const childPos = project(device.location.lat, device.location.lng);
  const pathPoints = device.locationHistory
    .map((p) => {
      const pt = project(p.lat, p.lng);
      return `${pt.x},${pt.y}`;
    })
    .join(' ');

  return (
    <div className="w-full h-full relative bg-[#EEF2F7] overflow-hidden select-none">
      {/* Subtle architectural map grid */}
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-full">
        <defs>
          <pattern id="veera-map-grid" width="8" height="8" patternUnits="userSpaceOnUse">
            <path d="M 8 0 L 0 0 0 8" fill="none" stroke="#DDE4EE" strokeWidth="0.3" />
          </pattern>
        </defs>
        <rect width="100" height="100" fill="url(#veera-map-grid)" />
        {/* Stylized road arteries */}
        <path d="M0,45 Q35,40 100,56" stroke="#FFFFFF" strokeWidth="1.6" fill="none" />
        <path d="M22,0 L48,100" stroke="#FFFFFF" strokeWidth="1.4" fill="none" />
        <path d="M68,0 L61,100" stroke="#FFFFFF" strokeWidth="1.1" fill="none" />
        <path d="M0,76 Q55,70 100,66" stroke="#FFFFFF" strokeWidth="1.2" fill="none" />

        {/* Geofence circles */}
        {geofences.map((z) => {
          const pt = project(z.lat, z.lng);
          const r = Math.max(4, Math.min(18, z.radiusMeters / 35));
          return (
            <g key={z.id}>
              <circle
                cx={pt.x}
                cy={pt.y}
                r={r}
                fill={z.color}
                fillOpacity="0.14"
                stroke={z.color}
                strokeWidth="0.45"
              />
              <text
                x={pt.x}
                y={pt.y - r - 1.2}
                textAnchor="middle"
                fontSize="2.7"
                fill="#334155"
                fontWeight="600"
              >
                {z.name}
              </text>
            </g>
          );
        })}

        {/* Breadcrumb trail */}
        {pathPoints && (
          <polyline
            points={pathPoints}
            fill="none"
            stroke="#1E7CF2"
            strokeWidth="0.7"
            strokeDasharray="1.8 1.2"
          />
        )}
      </svg>

      {/* Live Child Marker */}
      <div
        className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center pointer-events-none"
        style={{
          left: `${Math.max(8, Math.min(92, childPos.x))}%`,
          top: `${Math.max(10, Math.min(90, childPos.y))}%`,
        }}
      >
        <div className="px-2 py-0.5 rounded-full bg-slate-900 text-white text-[10px] font-semibold whitespace-nowrap shadow">
          {device.childName}
        </div>
        <div className="mt-1 w-4 h-4 rounded-full bg-[#1E7CF2] border-2 border-white shadow-md" />
      </div>

      <div className="absolute bottom-3 left-3 bg-white/95 border border-slate-200 rounded-lg px-3 py-1.5 text-[11px] text-slate-600 shadow-sm">
        Interactive geofence view · {device.location.lat.toFixed(4)}, {device.location.lng.toFixed(4)}
      </div>
    </div>
  );
}

interface ParentLocationViewProps {
  device: ChildDevice;
  geofences: GeofenceZone[];
  quotaExceeded: boolean;
  onAction: (action: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
  onCloudSyncZone?: (zone: {
    id: string;
    name: string;
    address: string;
    lat: number;
    lng: number;
    radiusMeters: number;
    notifyEnter: boolean;
    notifyExit: boolean;
  }) => void;
}

export function ParentLocationView({
  device,
  geofences,
  quotaExceeded,
  onAction,
  onCloudSyncZone,
}: ParentLocationViewProps) {
  const [focusTarget, setFocusTarget] = useState<{ lat: number; lng: number } | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [zoneName, setZoneName] = useState('');
  const [zonePreset, setZonePreset] = useState(LOCATION_PRESETS[2].id);
  const [zoneRadius, setZoneRadius] = useState(250);
  const [formError, setFormError] = useState<string | null>(null);

  const insideZones = geofences.filter((z) => device.currentZoneIds.includes(z.id));
  const nearest = distanceToNearestZone(device.location, geofences);
  const canUseGoogleMaps = Boolean(MAPS_API_KEY) && !quotaExceeded;

  const handleAddZone = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = zoneName.trim();
    if (!trimmed) {
      setFormError('Please enter a name for the safe zone.');
      return;
    }
    const preset = LOCATION_PRESETS.find((p) => p.id === zonePreset) || LOCATION_PRESETS[0];
    const res = await onAction({
      type: 'geofence:add',
      name: trimmed,
      address: preset.address,
      lat: preset.lat,
      lng: preset.lng,
      radiusMeters: zoneRadius,
      notifyEnter: true,
      notifyExit: true,
    });
    if (!res.ok) {
      setFormError(res.error || 'Could not create safe zone.');
      return;
    }
    if (onCloudSyncZone) {
      onCloudSyncZone({
        id: `zone-${Date.now()}`,
        name: trimmed,
        address: preset.address,
        lat: preset.lat,
        lng: preset.lng,
        radiusMeters: zoneRadius,
        notifyEnter: true,
        notifyExit: true,
      });
    }
    setZoneName('');
    setFormError(null);
    setShowAddForm(false);
    setFocusTarget({ lat: preset.lat, lng: preset.lng });
  };

  return (
    <div className="space-y-5">
      {/* Live Location Header */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-base font-bold text-slate-900">
              Live GPS &amp; Geofences — {device.childName}
            </h2>
            <span
              className={`text-xs font-medium ${
                insideZones.length > 0 ? 'text-[#16A34A]' : 'text-[#D97706]'
              }`}
            >
              {insideZones.length > 0
                ? `Inside ${insideZones.map((z) => z.name).join(', ')}`
                : 'Outside safe zones'}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums truncate">
            {device.location.address} · {device.location.lat.toFixed(4)}, {device.location.lng.toFixed(4)} · Updated {formatRelativeTime(device.location.timestamp)}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setFocusTarget({ lat: device.location.lat, lng: device.location.lng })}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Navigation className="w-3.5 h-3.5 text-[#1E7CF2]" />
            Center on Kid
          </button>
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#1E7CF2] text-white hover:bg-[#1562C9] cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Safe Zone
          </button>
        </div>
      </section>

      {showAddForm && (
        <form
          onSubmit={handleAddZone}
          className="bg-white border border-slate-200 rounded-2xl p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
        >
          <div className="md:col-span-4">
            <label htmlFor="zone-name" className="block text-xs font-medium text-slate-700 mb-1">
              Safe zone name
            </label>
            <input
              id="zone-name"
              type="text"
              value={zoneName}
              onChange={(e) => {
                setZoneName(e.target.value);
                setFormError(null);
              }}
              placeholder="e.g., Piano Studio"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#1E7CF2]/30"
            />
          </div>
          <div className="md:col-span-4">
            <label htmlFor="zone-place" className="block text-xs font-medium text-slate-700 mb-1">
              Location preset
            </label>
            <select
              id="zone-place"
              value={zonePreset}
              onChange={(e) => setZonePreset(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#1E7CF2]/30"
            >
              {LOCATION_PRESETS.filter((p) => p.id !== 'outside').map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label} — {p.address}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <label htmlFor="zone-radius" className="block text-xs font-medium text-slate-700 mb-1 tabular-nums">
              Radius ({zoneRadius}m)
            </label>
            <input
              id="zone-radius"
              type="range"
              min={100}
              max={1000}
              step={50}
              value={zoneRadius}
              onChange={(e) => setZoneRadius(Number(e.target.value))}
              className="w-full accent-[#1E7CF2]"
            />
          </div>
          <div className="md:col-span-2 flex gap-2">
            <button
              type="submit"
              className="flex-1 px-3 py-2 text-xs font-medium rounded-lg bg-[#1E7CF2] text-white hover:bg-[#1562C9] cursor-pointer"
            >
              Save Zone
            </button>
          </div>
          {formError && (
            <p className="md:col-span-12 text-xs text-[#DC2626]">{formError}</p>
          )}
        </form>
      )}

      {/* Map Container + Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl overflow-hidden h-[440px] relative">
          {canUseGoogleMaps ? (
            <APIProvider apiKey={MAPS_API_KEY} language="en" region="US">
              <GoogleMap
                defaultCenter={{ lat: device.location.lat, lng: device.location.lng }}
                defaultZoom={14}
                mapId="DEMO_MAP_ID"
                gestureHandling="greedy"
                disableDefaultUI={false}
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                className="w-full h-full"
              >
                <ImperativeOverlays
                  device={device}
                  geofences={geofences}
                  focusTarget={focusTarget}
                />
                <AdvancedMarker
                  position={{ lat: device.location.lat, lng: device.location.lng }}
                  zIndex={30}
                >
                  <div className="flex flex-col items-center -translate-y-4">
                    <div className="px-2.5 py-0.5 rounded-full bg-slate-900 text-white text-[11px] font-semibold shadow-md whitespace-nowrap">
                      {device.childName} · {device.battery}%
                    </div>
                    <div className="mt-1 w-4 h-4 rounded-full bg-[#1E7CF2] border-2 border-white shadow-md" />
                  </div>
                </AdvancedMarker>
                {geofences.map((zone) => (
                  <AdvancedMarker
                    key={zone.id}
                    position={{ lat: zone.lat, lng: zone.lng }}
                    zIndex={10}
                  >
                    <div
                      className="translate-y-5 px-2 py-0.5 rounded bg-white/95 border text-[10px] font-semibold shadow-sm whitespace-nowrap"
                      style={{ borderColor: zone.color, color: zone.color }}
                    >
                      {zone.name}
                    </div>
                  </AdvancedMarker>
                ))}
              </GoogleMap>
            </APIProvider>
          ) : (
            <FallbackTacticalMap device={device} geofences={geofences} />
          )}
        </section>

        {/* Safe Zones & Route History */}
        <section className="lg:col-span-4 space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-4">
            <h3 className="font-display text-sm font-bold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#16A34A]" />
              Geofence Safe Zones ({geofences.length})
            </h3>
            <div className="mt-3 divide-y divide-slate-100 max-h-[240px] overflow-y-auto pr-1">
              {geofences.map((zone) => {
                const dist = haversineDistanceMeters(device.location, zone);
                const inside = dist <= zone.radiusMeters;
                return (
                  <div key={zone.id} className="py-2.5 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setFocusTarget({ lat: zone.lat, lng: zone.lng })}
                        className="text-left min-w-0 cursor-pointer"
                      >
                        <p className="text-sm font-semibold text-slate-900 truncate flex items-center gap-1.5">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: zone.color }}
                          />
                          {zone.name}
                        </p>
                        <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                          {inside ? 'Inside zone' : `${formatDistance(dist)} away`} · {zone.radiusMeters}m radius
                        </p>
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${zone.name} safe zone`}
                        onClick={() => onAction({ type: 'geofence:delete', zoneId: zone.id })}
                        className="p-1.5 text-slate-400 hover:text-[#DC2626] hover:bg-red-50 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-600">
                      <span>Exit alert</span>
                      <Toggle
                        checked={zone.notifyExit}
                        label={`Exit alert for ${zone.name}`}
                        onChange={(next) =>
                          onAction({ type: 'geofence:update', zoneId: zone.id, notifyExit: next })
                        }
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-4">
            <h3 className="font-display text-sm font-bold text-slate-900 flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#1E7CF2]" />
              Today&apos;s Route History
            </h3>
            <div className="mt-2.5 divide-y divide-slate-100 max-h-[156px] overflow-y-auto pr-1">
              {[...device.locationHistory].reverse().map((pt, idx) => (
                <div key={`${pt.timestamp}-${idx}`} className="py-2 flex items-start justify-between gap-3">
                  <p className="text-xs text-slate-700 truncate">{pt.address}</p>
                  <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                    {formatRelativeTime(pt.timestamp)}
                  </span>
                </div>
              ))}
            </div>
            {insideZones.length === 0 && nearest && (
              <div className="mt-3 flex items-center gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {formatDistance(nearest.distanceMeters)} outside {nearest.zone.name}
                </span>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
