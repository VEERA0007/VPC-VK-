import { useState } from 'react';
import {
  BatteryCharging,
  BatteryMedium,
  Bell,
  Binoculars,
  Box,
  Camera,
  ChevronDown,
  ChevronRight,
  Clock,
  Eye,
  FileSearch,
  Globe,
  Headphones,
  History,
  Hourglass,
  Image as ImageIcon,
  Lightbulb,
  Lock,
  MessageSquareMore,
  MessageSquareWarning,
  Navigation,
  PhoneCall,
  Plus,
  Shield,
  Signal,
  Smartphone,
  Upload,
} from 'lucide-react';
import { Avatar } from '../shared/Avatar';
import { Toggle } from '../shared/Toggle';
import { formatMinutes } from '../../utils/rules';
import type { ChildDevice, FamilyState, ParentTab, SafetyAlert } from '../../types/veera';

interface ParentDeviceHomeProps {
  state: FamilyState;
  device: ChildDevice;
  alerts: SafetyAlert[];
  onNavigate: (tab: ParentTab) => void;
  onOpenBind: () => void;
  onAction: (action: Record<string, unknown>) => Promise<{ ok: boolean; error?: string; data?: unknown }>;
  onOpenCheckUpdates: () => void;
  onOpenHiddenKidsHelp: () => void;
}

function SectionHeading({
  title,
  rightAction,
}: {
  title: string;
  rightAction?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between px-1 mb-2.5">
      <div className="flex items-center gap-2">
        <span className="w-1 h-4 rounded-full bg-[#3662F5]" aria-hidden="true" />
        <h3 className="text-[15px] font-display font-bold text-[#141C2E]">{title}</h3>
      </div>
      {rightAction}
    </div>
  );
}

function MenuRow({
  icon: Icon,
  label,
  badgeCount,
  dotOnly,
  trailing,
  onClick,
}: {
  icon: typeof Lock;
  label: string;
  badgeCount?: number;
  dotOnly?: boolean;
  trailing?: React.ReactNode;
  onClick?: () => void;
}) {
  const content = (
    <>
      <span className="flex items-center gap-3.5 min-w-0">
        <Icon className="w-5 h-5 text-[#1E2738] shrink-0 stroke-[1.9]" />
        <span className="text-[15px] font-medium text-[#1E2738] truncate">{label}</span>
      </span>
      <span className="flex items-center gap-2 shrink-0">
        {typeof badgeCount === 'number' && badgeCount > 0 && (
          <span className="min-w-[22px] h-[22px] px-1.5 rounded-full bg-[#E63946] text-white text-[11px] font-bold flex items-center justify-center tabular-nums">
            {badgeCount}
          </span>
        )}
        {dotOnly && (
          <span className="w-2.5 h-2.5 rounded-full bg-[#E63946]" aria-label="Status update" />
        )}
        {trailing ?? <ChevronRight className="w-4 h-4 text-[#94A3B8]" />}
      </span>
    </>
  );

  if (!onClick) {
    return (
      <div className="w-full px-4 py-3.5 flex items-center justify-between gap-3">
        {content}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50/90 active:bg-slate-100/80 transition-colors cursor-pointer"
    >
      {content}
    </button>
  );
}

export function ParentDeviceHome({
  state,
  device,
  alerts,
  onNavigate,
  onOpenBind,
  onAction,
  onOpenCheckUpdates,
  onOpenHiddenKidsHelp,
}: ParentDeviceHomeProps) {
  const [pickerOpen, setPickerOpen] = useState(false);

  const unreadAlerts = alerts.filter((a) => !a.acknowledged);
  const latestAlert = unreadAlerts[0] || alerts[0];
  const unreadNotifCount = state.notifications.filter(
    (n) => n.deviceId === device.id && !n.read
  ).length;
  const missingPermissionsCount = Object.values(device.permissions).filter((v) => !v).length;

  const limitMinutes = Math.max(1, device.dailyScreenLimitMinutes || 180);
  const usagePct = Math.min(100, Math.round((device.totalUsedMinutesToday / limitMinutes) * 100));
  const topApps = [...device.apps]
    .sort((a, b) => b.usedMinutesToday - a.usedMinutesToday)
    .slice(0, 3);

  const features = device.features;
  const augmentedOn = Boolean(features?.augmentedSupervisionMode);

  const handleOpenRemote = async (mode: 'camera' | 'screen' | 'audio') => {
    if (mode === 'camera') {
      await onAction({ type: 'monitor:set', deviceId: device.id, cameraActive: true });
    } else if (mode === 'screen') {
      await onAction({ type: 'monitor:set', deviceId: device.id, screenMirrorActive: true });
    } else {
      await onAction({ type: 'monitor:set', deviceId: device.id, audioActive: true });
    }
    onNavigate('monitor');
  };

  return (
    <div className="bg-[#F4F6FB] pb-5">
      {/* Curved Royal-Blue Header (matches Screenshots 2 & 3) */}
      <div className="relative bg-gradient-to-b from-[#335CF2] via-[#3E68F6] to-[#4E78FA] px-4 pt-4 pb-16 rounded-b-[28px]">
        <div className="flex items-center justify-between gap-3">
          {/* Device Switcher */}
          <div className="relative min-w-0">
            <button
              type="button"
              onClick={() => setPickerOpen((o) => !o)}
              aria-expanded={pickerOpen}
              aria-label={`Switch managed device, currently ${device.childName}`}
              className="flex items-center gap-3 text-left cursor-pointer group"
            >
              <div className="w-11 h-11 rounded-full ring-2 ring-white/80 overflow-hidden bg-white shrink-0 shadow-sm">
                <Avatar src={device.avatarUrl} name={device.childName} size="md" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-base font-display font-bold text-white uppercase tracking-wide truncate max-w-[140px]">
                    {device.childName}
                  </span>
                  <ChevronDown className="w-4 h-4 text-white/90 shrink-0" />
                </div>
                <div className="mt-1 inline-flex items-center gap-2 px-2 py-0.5 rounded-full bg-white/20 backdrop-blur-xs text-[11px] font-medium text-white tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    {device.charging ? (
                      <BatteryCharging className="w-3.5 h-3.5 text-emerald-300" />
                    ) : (
                      <BatteryMedium className="w-3.5 h-3.5 text-emerald-200" />
                    )}
                    {device.battery}%
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Signal className="w-3 h-3" />
                    {device.network}
                  </span>
                </div>
              </div>
            </button>

            {pickerOpen && (
              <div className="absolute left-0 top-14 z-30 w-56 bg-white border border-slate-200 rounded-2xl shadow-xl p-1.5">
                {state.devices.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      setPickerOpen(false);
                      void onAction({ type: 'device:select', deviceId: d.id });
                    }}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left text-xs cursor-pointer ${
                      d.id === device.id ? 'bg-[#EBF2FF] text-[#2852E5] font-semibold' : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Avatar src={d.avatarUrl} name={d.childName} size="xs" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate">{d.childName}</p>
                      <p className="text-[10px] text-slate-500 tabular-nums">{d.battery}% · {d.isLocked ? 'Blocked' : 'Active'}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right Header Icons: Alerts Bell + Bind (+) */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('alerts')}
              aria-label={`Open alerts (${unreadAlerts.length} unread)`}
              className="relative p-2 rounded-full text-white hover:bg-white/15 transition-colors cursor-pointer"
            >
              <Bell className="w-5 h-5 stroke-[2]" />
              {unreadAlerts.length > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-[#FF3B30] ring-2 ring-[#3E68F6]" />
              )}
            </button>
            <button
              type="button"
              onClick={onOpenBind}
              aria-label="Bind new child device"
              className="p-2 rounded-full text-white hover:bg-white/15 transition-colors cursor-pointer"
            >
              <Plus className="w-5 h-5 stroke-[2.2]" />
            </button>
          </div>
        </div>
      </div>

      {/* Overlapping Main Cards */}
      <div className="px-3.5 -mt-11 relative z-10 space-y-4">
        {/* Card 1: Today's Event */}
        <button
          type="button"
          onClick={() => onNavigate('screentime')}
          className="w-full text-left bg-white rounded-[22px] p-4 shadow-[0_6px_24px_rgba(15,23,42,0.06)] hover:shadow-[0_8px_28px_rgba(15,23,42,0.09)] transition-shadow cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-semibold text-[#1E2738]">Today&apos;s Event</span>
            <ChevronRight className="w-4 h-4 text-[#94A3B8]" />
          </div>
          <p className="mt-1.5 text-[24px] font-display font-bold text-[#141C2E] tabular-nums tracking-tight">
            {formatMinutes(device.totalUsedMinutesToday)}
          </p>
          <div className="mt-2 h-1.5 w-full bg-[#EEF2F7] rounded-full overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${usagePct}%`,
                backgroundColor: usagePct >= 95 ? '#DC2626' : '#2CC84D',
              }}
            />
          </div>
          <div className="mt-3.5 grid grid-cols-3 gap-2">
            {topApps.map((app) => (
              <div key={app.id} className="flex items-center gap-1.5 min-w-0">
                <span
                  className="w-6 h-6 rounded-lg flex items-center justify-center text-[10px] font-bold shrink-0"
                  style={{ backgroundColor: app.bgTint, color: app.color }}
                >
                  {app.initials}
                </span>
                <span className="text-xs font-medium text-[#475569] tabular-nums truncate">
                  {formatMinutes(app.usedMinutesToday)}
                </span>
              </div>
            ))}
          </div>
        </button>

        {/* Card 2: Quick Remote Monitoring Trio */}
        <section className="bg-white rounded-[22px] p-4 shadow-[0_4px_18px_rgba(15,23,42,0.04)] grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => void handleOpenRemote('camera')}
            className="flex flex-col items-center gap-2 py-1.5 rounded-2xl hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <span className="w-12 h-12 rounded-2xl bg-[#E9F9EE] text-[#16A34A] flex items-center justify-center">
              <Camera className="w-6 h-6 stroke-[1.9]" />
            </span>
            <span className="text-[11.5px] font-medium text-[#1E2738] text-center leading-tight">
              Remote Camera
            </span>
          </button>

          <button
            type="button"
            onClick={() => void handleOpenRemote('screen')}
            className="flex flex-col items-center gap-2 py-1.5 rounded-2xl hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <span className="w-12 h-12 rounded-2xl bg-[#FFF6E5] text-[#E68A00] flex items-center justify-center">
              <Binoculars className="w-6 h-6 stroke-[1.9]" />
            </span>
            <span className="text-[11.5px] font-medium text-[#1E2738] text-center leading-tight">
              Screen Mirroring
            </span>
          </button>

          <button
            type="button"
            onClick={() => void handleOpenRemote('audio')}
            className="flex flex-col items-center gap-2 py-1.5 rounded-2xl hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <span className="w-12 h-12 rounded-2xl bg-[#ECFDF5] text-[#059669] flex items-center justify-center">
              <Headphones className="w-6 h-6 stroke-[1.9]" />
            </span>
            <span className="text-[11.5px] font-medium text-[#1E2738] text-center leading-tight">
              One-Way Audio
            </span>
          </button>
        </section>

        {/* Card 3: Device Alerts */}
        <button
          type="button"
          onClick={() => onNavigate('alerts')}
          className="w-full text-left bg-white rounded-[22px] p-4 shadow-[0_4px_18px_rgba(15,23,42,0.04)] hover:bg-slate-50/70 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <span className="text-[14px] font-display font-bold text-[#141C2E]">Device Alerts</span>
            {unreadAlerts.length > 0 && (
              <span className="w-2 h-2 rounded-full bg-[#E63946]" aria-hidden="true" />
            )}
          </div>
          {latestAlert ? (
            <div className="mt-2.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[13.5px] font-medium text-[#475569] flex items-center gap-2 truncate">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      latestAlert.severity === 'critical'
                        ? 'bg-[#DC2626]'
                        : latestAlert.severity === 'warning'
                        ? 'bg-[#F59E0B]'
                        : 'bg-[#16A34A]'
                    }`}
                  />
                  {latestAlert.title}
                </p>
                <p className="mt-0.5 text-xs text-[#94A3B8] truncate pl-4">{latestAlert.detail}</p>
              </div>
              {unreadAlerts.length > 0 && (
                <span className="min-w-[22px] h-[22px] px-1.5 rounded-full bg-[#E63946] text-white text-[11px] font-bold flex items-center justify-center tabular-nums shrink-0">
                  {unreadAlerts.length}
                </span>
              )}
            </div>
          ) : (
            <p className="mt-2 text-xs text-[#94A3B8]">All quiet on {device.name}.</p>
          )}
        </button>

        {/* Section: Screen Time & Apps */}
        <section>
          <SectionHeading
            title="Screen Time & Apps"
            rightAction={
              <button
                type="button"
                onClick={() => onNavigate('screentime')}
                className="inline-flex items-center gap-0.5 text-xs font-medium text-[#64748B] hover:text-[#1E2738] cursor-pointer"
              >
                Plan
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            }
          />
          <div className="bg-white rounded-[22px] divide-y divide-slate-100 shadow-[0_4px_18px_rgba(15,23,42,0.04)] overflow-hidden">
            <MenuRow
              icon={Lock}
              label="Instant Block"
              trailing={
                <Toggle
                  checked={device.isLocked}
                  tone="danger"
                  label={`Instant Block for ${device.childName}`}
                  onChange={(next) =>
                    void onAction({ type: 'device:toggle_lock', deviceId: device.id, locked: next })
                  }
                />
              }
            />
            <MenuRow icon={Hourglass} label="Downtime" onClick={() => onNavigate('screentime')} />
            <MenuRow icon={Box} label="App Management" onClick={() => onNavigate('apps')} />
          </div>
        </section>

        {/* Section: Content Safety */}
        <section>
          <SectionHeading title="Content Safety" />
          <div className="bg-white rounded-[22px] divide-y divide-slate-100 shadow-[0_4px_18px_rgba(15,23,42,0.04)] overflow-hidden">
            <MenuRow
              icon={MessageSquareMore}
              label="Notification Monitoring"
              badgeCount={unreadNotifCount}
              onClick={() => onNavigate('web')}
            />
            <MenuRow
              icon={Eye}
              label="Social Content Detection"
              onClick={() => onNavigate('ai')}
            />
            <MenuRow
              icon={ImageIcon}
              label="Inappropriate Image Detection"
              trailing={
                <Toggle
                  checked={Boolean(features?.inappropriateImageDetection ?? true)}
                  tone="blue"
                  label="Inappropriate Image Detection"
                  onChange={(next) =>
                    void onAction({
                      type: 'feature:toggle',
                      deviceId: device.id,
                      feature: 'inappropriateImageDetection',
                      enabled: next,
                    })
                  }
                />
              }
            />
            <MenuRow
              icon={Camera}
              label="Screen & Camera Snapshots"
              onClick={() => onNavigate('snapshots')}
            />
            <MenuRow
              icon={PhoneCall}
              label="Calls & SMS Monitoring"
              onClick={() => onNavigate('calls_sms')}
            />
          </div>
        </section>

        {/* Section: Safe Browsing */}
        <section>
          <SectionHeading title="Safe Browsing" />
          <div className="bg-white rounded-[22px] divide-y divide-slate-100 shadow-[0_4px_18px_rgba(15,23,42,0.04)] overflow-hidden">
            <MenuRow icon={Globe} label="Website Restrictions" onClick={() => onNavigate('web')} />
            <MenuRow
              icon={History}
              label="Browsing History"
              onClick={() => onNavigate('browsing_history')}
            />
          </div>
        </section>

        {/* Section: Location & Safety */}
        <section>
          <SectionHeading title="Location & Safety" />
          <div className="bg-white rounded-[22px] divide-y divide-slate-100 shadow-[0_4px_18px_rgba(15,23,42,0.04)] overflow-hidden">
            <MenuRow
              icon={Navigation}
              label="Driving Detection"
              onClick={() => onNavigate('driving')}
            />
            <MenuRow
              icon={MessageSquareWarning}
              label="SOS Settings"
              onClick={() => onNavigate('sos_settings')}
            />
          </div>
        </section>

        {/* Section: Devices & Support */}
        <section>
          <SectionHeading title="Devices & Support" />
          <div className="bg-white rounded-[22px] divide-y divide-slate-100 shadow-[0_4px_18px_rgba(15,23,42,0.04)] overflow-hidden">
            <MenuRow
              icon={FileSearch}
              label="Check the Required Permissions"
              badgeCount={missingPermissionsCount}
              onClick={() => onNavigate('permissions')}
            />
            <MenuRow
              icon={Upload}
              label="Check Updates"
              dotOnly
              onClick={onOpenCheckUpdates}
            />
            <MenuRow
              icon={Shield}
              label="Enable Augmented Supervision Mode"
              trailing={
                <Toggle
                  checked={augmentedOn}
                  tone="safe"
                  label="Augmented Supervision Mode"
                  onChange={(next) =>
                    void onAction({
                      type: 'feature:toggle',
                      deviceId: device.id,
                      feature: 'augmentedSupervisionMode',
                      enabled: next,
                    })
                  }
                />
              }
            />
            <MenuRow
              icon={Lightbulb}
              label="Veera Kids Setup & Permissions Guide"
              onClick={onOpenHiddenKidsHelp}
            />
          </div>
        </section>

        {/* Subtle Refresh/Status helper links */}
        <div className="pt-1 flex items-center justify-center gap-4 text-[11px] text-[#94A3B8]">
          <span className="inline-flex items-center gap-1">
            <Smartphone className="w-3.5 h-3.5" />
            {device.model}
          </span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" />
            Synced live
          </span>
        </div>
      </div>
    </div>
  );
}
