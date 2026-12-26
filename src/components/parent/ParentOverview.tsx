import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import {
  Battery,
  BatteryCharging,
  Bell,
  Camera,
  Check,
  Clock,
  Lock,
  MapPin,
  Mic,
  Monitor,
  Pause,
  Play,
  ShieldAlert,
  Unlock,
  Wifi,
  X,
} from 'lucide-react';
import { Avatar } from '../shared/Avatar';
import { evaluateAppBlockReason, formatMinutes, formatRelativeTime } from '../../utils/rules';
import { distanceToNearestZone, formatDistance } from '../../utils/geofence';
import type {
  ChildDevice,
  GeofenceZone,
  ParentTab,
  SafetyAlert,
} from '../../types/veera';

interface ParentOverviewProps {
  device: ChildDevice;
  geofences: GeofenceZone[];
  alerts: SafetyAlert[];
  onNavigate: (tab: ParentTab) => void;
  onAction: (action: Record<string, unknown>) => Promise<unknown>;
  compact?: boolean;
}

export function ParentOverview({
  device,
  geofences,
  alerts,
  onNavigate,
  onAction,
  compact = false,
}: ParentOverviewProps) {
  const blockedAppsCount = device.apps.filter(
    (a) => evaluateAppBlockReason(device, a).type !== 'none'
  ).length;
  const openAlerts = alerts.filter((a) => !a.acknowledged);
  const deviceAlerts = alerts.filter((a) => a.deviceId === device.id).slice(0, 5);
  const pendingInstalls = device.apps.filter((a) => a.pendingApproval);
  const pendingTimeRequests = alerts.filter(
    (a) =>
      a.deviceId === device.id &&
      a.kind === 'time_request' &&
      a.requestPayload?.status === 'pending'
  );

  const isPaused =
    device.pausedUntil !== null && new Date(device.pausedUntil).getTime() > Date.now();
  const limitPct =
    device.dailyScreenLimitMinutes > 0
      ? Math.min(100, Math.round((device.totalUsedMinutesToday / device.dailyScreenLimitMinutes) * 100))
      : 0;

  const activeZones = geofences.filter((z) => device.currentZoneIds.includes(z.id));
  const nearest = distanceToNearestZone(device.location, geofences);
  const topApps = [...device.apps]
    .sort((a, b) => b.usedMinutesToday - a.usedMinutesToday)
    .slice(0, 4);

  return (
    <div className="space-y-6">
      {/* Device Hero Status Bar */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-5">
        <div className="flex items-center gap-4 min-w-0">
          <Avatar src={device.avatarUrl} name={device.childName} size="lg" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-bold text-slate-900 truncate">
                {device.name}
              </h2>
              <span className="text-xs text-slate-500">
                {device.online ? 'Connected' : 'Offline'}
              </span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 tabular-nums">
              <span className="inline-flex items-center gap-1">
                {device.charging ? (
                  <BatteryCharging className="w-3.5 h-3.5 text-[#16A34A]" />
                ) : (
                  <Battery className="w-3.5 h-3.5 text-slate-500" />
                )}
                {device.battery}%
              </span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="inline-flex items-center gap-1">
                <Wifi className="w-3.5 h-3.5 text-slate-500" />
                {device.network}
              </span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="inline-flex items-center gap-1 truncate max-w-[260px]">
                <MapPin className="w-3.5 h-3.5 text-[#1E7CF2] shrink-0" />
                {device.location.address}
              </span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="text-slate-500">{formatRelativeTime(device.lastSeen)}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              onAction({
                type: 'device:pause',
                deviceId: device.id,
                minutes: isPaused ? 0 : 30,
              })
            }
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
              isPaused
                ? 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            {isPaused ? 'Resume Access' : 'Pause 30m'}
          </button>

          <button
            type="button"
            onClick={() =>
              onAction({
                type: 'device:toggle_lock',
                deviceId: device.id,
                locked: !device.isLocked,
              })
            }
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              device.isLocked
                ? 'bg-[#DC2626] text-white hover:bg-red-700'
                : 'bg-[#0F172A] text-white hover:bg-slate-800'
            }`}
          >
            {device.isLocked ? (
              <Unlock className="w-3.5 h-3.5" />
            ) : (
              <Lock className="w-3.5 h-3.5" />
            )}
            {device.isLocked ? 'Unlock Device' : 'Lock Device'}
          </button>
        </div>
      </section>

      {/* Pending Actionable Requests (Time Extensions / New App Approvals) */}
      {(pendingTimeRequests.length > 0 || pendingInstalls.length > 0) && (
        <section className="space-y-2.5">
          {pendingTimeRequests.map((req) => (
            <div
              key={req.id}
              className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-2.5">
                <Clock className="w-4 h-4 text-[#D97706] mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-amber-950">{req.title}</p>
                  <p className="text-xs text-amber-800">{req.detail}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    onAction({
                      type: 'alert:respond_time_request',
                      alertId: req.id,
                      approved: true,
                    })
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#16A34A] text-white hover:bg-green-700 cursor-pointer whitespace-nowrap"
                >
                  <Check className="w-3.5 h-3.5" />
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onAction({
                      type: 'alert:respond_time_request',
                      alertId: req.id,
                      approved: false,
                    })
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-amber-300 text-amber-900 bg-white hover:bg-amber-100 cursor-pointer whitespace-nowrap"
                >
                  <X className="w-3.5 h-3.5" />
                  Deny
                </button>
              </div>
            </div>
          ))}

          {pendingInstalls.map((app) => (
            <div
              key={app.id}
              className="bg-blue-50 border border-blue-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3">
                <span
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold shrink-0"
                  style={{ backgroundColor: app.bgTint, color: app.color }}
                >
                  {app.initials}
                </span>
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    New app request: {app.name}
                  </p>
                  <p className="text-xs text-slate-600">
                    {app.category} · Rated {app.ageRating} · Waiting for parent approval
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    onAction({
                      type: 'app:approve_install',
                      deviceId: device.id,
                      appId: app.id,
                      approved: true,
                    })
                  }
                  className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#1E7CF2] text-white hover:bg-[#1562C9] cursor-pointer whitespace-nowrap"
                >
                  Allow App
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onAction({
                      type: 'app:approve_install',
                      deviceId: device.id,
                      appId: app.id,
                      approved: false,
                    })
                  }
                  className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  Block
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* 4-Column KPI Row */}
      <section className={`grid grid-cols-2 ${compact ? 'lg:grid-cols-2' : 'lg:grid-cols-4'} gap-4`}>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Screen time today</p>
          <p className="mt-1.5 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {formatMinutes(device.totalUsedMinutesToday)}
          </p>
          <div className="mt-2.5 h-1.5 rounded-full bg-slate-100 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                limitPct >= 90 ? 'bg-[#DC2626]' : limitPct >= 75 ? 'bg-[#D97706]' : 'bg-[#1E7CF2]'
              }`}
              style={{ width: `${limitPct}%` }}
            />
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500 tabular-nums">
            {device.dailyScreenLimitMinutes > 0
              ? `of ${formatMinutes(device.dailyScreenLimitMinutes)} daily limit`
              : 'No daily cap set'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('apps')}
          className="text-left bg-white border border-slate-200 rounded-xl p-4 hover:border-slate-300 transition-colors cursor-pointer"
        >
          <p className="text-xs text-slate-500">Blocked apps</p>
          <p className="mt-1.5 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {blockedAppsCount}
          </p>
          <p className="mt-2 text-[11px] text-slate-500 tabular-nums">
            {device.apps.length} total apps monitored
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('location')}
          className="text-left bg-white border border-slate-200 rounded-xl p-4 hover:border-slate-300 transition-colors cursor-pointer"
        >
          <p className="text-xs text-slate-500">Safe zone status</p>
          <p className="mt-1.5 font-display text-xl font-bold text-slate-900 truncate">
            {activeZones.length > 0 ? activeZones[0].name : 'Outside Zones'}
          </p>
          <p
            className={`mt-2 text-[11px] font-medium tabular-nums ${
              activeZones.length > 0 ? 'text-[#16A34A]' : 'text-[#D97706]'
            }`}
          >
            {activeZones.length > 0
              ? `Inside · ${geofences.length} zones active`
              : nearest
              ? `${formatDistance(nearest.distanceMeters)} from ${nearest.zone.name}`
              : 'No zones configured'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('alerts')}
          className="text-left bg-white border border-slate-200 rounded-xl p-4 hover:border-slate-300 transition-colors cursor-pointer"
        >
          <p className="text-xs text-slate-500">Unread safety alerts</p>
          <p
            className={`mt-1.5 font-display text-2xl font-bold tabular-nums ${
              openAlerts.some((a) => a.severity === 'critical')
                ? 'text-[#DC2626]'
                : 'text-slate-900'
            }`}
          >
            {openAlerts.length}
          </p>
          <p className="mt-2 text-[11px] text-slate-500 tabular-nums">
            {device.permissions.locationTracking ? 'GPS active' : 'GPS paused'}
          </p>
        </button>
      </section>

      {/* AirDroid-style Remote Control Quick Actions */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5">
        <h3 className="font-display text-sm font-bold text-slate-900">Remote Safety Tools</h3>
        <div className={`mt-3.5 grid grid-cols-2 sm:grid-cols-3 ${compact ? '' : 'lg:grid-cols-6'} gap-2.5`}>
          <button
            type="button"
            onClick={() => onNavigate('monitor')}
            className="flex flex-col items-start gap-2 p-3.5 rounded-xl border border-slate-200 hover:border-[#1E7CF2]/50 hover:bg-blue-50/40 transition-colors cursor-pointer text-left"
          >
            <Monitor className="w-4 h-4 text-[#1E7CF2]" />
            <span className="text-xs font-semibold text-slate-800 whitespace-nowrap">
              Screen Mirror
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              onAction({ type: 'monitor:set', deviceId: device.id, cameraActive: true });
              onNavigate('monitor');
            }}
            className="flex flex-col items-start gap-2 p-3.5 rounded-xl border border-slate-200 hover:border-[#1E7CF2]/50 hover:bg-blue-50/40 transition-colors cursor-pointer text-left"
          >
            <Camera className="w-4 h-4 text-[#0D9488]" />
            <span className="text-xs font-semibold text-slate-800 whitespace-nowrap">
              Remote Camera
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              onAction({ type: 'monitor:set', deviceId: device.id, audioActive: !device.monitoring.audioActive });
              onNavigate('monitor');
            }}
            className="flex flex-col items-start gap-2 p-3.5 rounded-xl border border-slate-200 hover:border-[#1E7CF2]/50 hover:bg-blue-50/40 transition-colors cursor-pointer text-left"
          >
            <Mic className="w-4 h-4 text-[#4F46E5]" />
            <span className="text-xs font-semibold text-slate-800 whitespace-nowrap">
              One-Way Audio
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('location')}
            className="flex flex-col items-start gap-2 p-3.5 rounded-xl border border-slate-200 hover:border-[#1E7CF2]/50 hover:bg-blue-50/40 transition-colors cursor-pointer text-left"
          >
            <MapPin className="w-4 h-4 text-[#16A34A]" />
            <span className="text-xs font-semibold text-slate-800 whitespace-nowrap">
              Live Location
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('apps')}
            className="flex flex-col items-start gap-2 p-3.5 rounded-xl border border-slate-200 hover:border-[#1E7CF2]/50 hover:bg-blue-50/40 transition-colors cursor-pointer text-left"
          >
            <ShieldAlert className="w-4 h-4 text-[#DC2626]" />
            <span className="text-xs font-semibold text-slate-800 whitespace-nowrap">
              App Blocker
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              onAction({
                type: 'monitor:set',
                deviceId: device.id,
                ringing: !device.monitoring.ringing,
              })
            }
            className={`flex flex-col items-start gap-2 p-3.5 rounded-xl border transition-colors cursor-pointer text-left ${
              device.monitoring.ringing
                ? 'border-amber-300 bg-amber-50'
                : 'border-slate-200 hover:border-[#1E7CF2]/50 hover:bg-blue-50/40'
            }`}
          >
            <Bell className="w-4 h-4 text-[#D97706]" />
            <span className="text-xs font-semibold text-slate-800 whitespace-nowrap">
              {device.monitoring.ringing ? 'Stop Ringing' : 'Ring Device'}
            </span>
          </button>
        </div>
      </section>

      {/* Usage Chart & Top Apps */}
      <div className={`grid grid-cols-1 ${compact ? '' : 'lg:grid-cols-12'} gap-5`}>
        <section className={`${compact ? '' : 'lg:col-span-7'} bg-white border border-slate-200 rounded-2xl p-5`}>
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900">
                Hourly Screen Time
              </h3>
              <p className="text-xs text-slate-500">Minutes used per hour today</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('screentime')}
              className="text-xs font-medium text-[#1E7CF2] hover:underline cursor-pointer"
            >
              Manage Limits
            </button>
          </div>
          <div className="mt-4 h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={device.hourlyUsage} margin={{ top: 8, right: 4, left: -24, bottom: 0 }}>
                <XAxis
                  dataKey="hour"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#64748B', fontSize: 11 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#64748B', fontSize: 11 }}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(30, 124, 242, 0.06)' }}
                  contentStyle={{
                    borderRadius: 10,
                    border: '1px solid #E2E8F0',
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="minutes" radius={[6, 6, 0, 0]} maxBarSize={28}>
                  {device.hourlyUsage.map((entry) => (
                    <Cell
                      key={entry.hour}
                      fill={entry.minutes >= entry.limit ? '#D97706' : '#1E7CF2'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className={`${compact ? '' : 'lg:col-span-5'} bg-white border border-slate-200 rounded-2xl p-5 flex flex-col`}>
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-slate-900">Most Used Apps</h3>
            <button
              type="button"
              onClick={() => onNavigate('apps')}
              className="text-xs font-medium text-[#1E7CF2] hover:underline cursor-pointer"
            >
              View All
            </button>
          </div>
          <div className="mt-3 divide-y divide-slate-100">
            {topApps.map((app) => (
              <div key={app.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold shrink-0"
                    style={{ backgroundColor: app.bgTint, color: app.color }}
                  >
                    {app.initials}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{app.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {app.blocked ? 'Blocked' : app.category}
                    </p>
                  </div>
                </div>
                <span className="font-mono text-xs font-medium text-slate-700 tabular-nums shrink-0">
                  {formatMinutes(app.usedMinutesToday)}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Recent Activity Log */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-bold text-slate-900">Recent Safety Events</h3>
          <button
            type="button"
            onClick={() => onNavigate('alerts')}
            className="text-xs font-medium text-[#1E7CF2] hover:underline cursor-pointer"
          >
            All Alerts
          </button>
        </div>
        <div className="mt-3 divide-y divide-slate-100">
          {deviceAlerts.length === 0 ? (
            <p className="py-6 text-sm text-slate-500 text-center">
              No recent alerts for {device.childName}.
            </p>
          ) : (
            deviceAlerts.map((alert) => (
              <div key={alert.id} className="py-3 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900">
                    {alert.title}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">{alert.detail}</p>
                </div>
                <div className="text-right shrink-0">
                  <span
                    className={`text-[11px] font-medium ${
                      alert.severity === 'critical'
                        ? 'text-[#DC2626]'
                        : alert.severity === 'warning'
                        ? 'text-[#D97706]'
                        : 'text-slate-500'
                    }`}
                  >
                    {alert.severity === 'critical'
                      ? 'Critical'
                      : alert.severity === 'warning'
                      ? 'Warning'
                      : 'Info'}
                  </span>
                  <p className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                    {formatRelativeTime(alert.timestamp)}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
