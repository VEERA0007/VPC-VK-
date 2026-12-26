import {
  Bell,
  Clock,
  Globe,
  LayoutDashboard,
  MapPin,
  MessageSquare,
  Monitor,
  Plus,
  ShieldBan,
  Cloud,
  LogOut,
  Sparkles,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { Avatar } from '../shared/Avatar';
import { ParentOverview } from './ParentOverview';
import { ParentMonitorView } from './ParentMonitorView';
import { ParentLocationView } from './ParentLocationView';
import { ParentAppsView } from './ParentAppsView';
import { ParentScreenTimeView } from './ParentScreenTimeView';
import { ParentWebFilterView } from './ParentWebFilterView';
import { ParentAlertsView, ParentChatView } from './ParentAlertsChatView';
import { ParentAiGuardView } from './ParentAiGuardView';
import type { ChildDevice, FamilyState, ParentTab } from '../../types/veera';
import type { LiveFrameMap } from '../../hooks/useVeeraSync';

const NAV_ITEMS: { id: ParentTab; label: string; shortLabel: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', shortLabel: 'Overview', icon: LayoutDashboard },
  { id: 'monitor', label: 'Live Monitor', shortLabel: 'Monitor', icon: Monitor },
  { id: 'location', label: 'Location', shortLabel: 'Location', icon: MapPin },
  { id: 'apps', label: 'App Blocker', shortLabel: 'Apps', icon: ShieldBan },
  { id: 'screentime', label: 'Screen Time', shortLabel: 'Time', icon: Clock },
  { id: 'web', label: 'Web & Notifs', shortLabel: 'Web', icon: Globe },
  { id: 'alerts', label: 'Alerts', shortLabel: 'Alerts', icon: Bell },
  { id: 'chat', label: 'Family Chat', shortLabel: 'Chat', icon: MessageSquare },
  { id: 'ai', label: 'AI Guard', shortLabel: 'AI Guard', icon: Sparkles },
];

interface ParentAppProps {
  state: FamilyState;
  activeDevice: ChildDevice;
  activeTab: ParentTab;
  onSelectTab: (tab: ParentTab) => void;
  onOpenBind: () => void;
  onAction: (action: Record<string, unknown>) => Promise<{ ok: boolean; error?: string; data?: unknown }>;
  authorizedFetch: (input: string, init?: RequestInit) => Promise<Response>;
  screenFrames: LiveFrameMap;
  cameraFrames: LiveFrameMap;
  quotaExceeded: boolean;
  cloudUser: User | null;
  onSignIn: () => void;
  onSignOut: () => void;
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
  onCloudSyncPolicy?: (policy: {
    deviceId: string;
    appId: string;
    blocked: boolean;
    alwaysAllowed: boolean;
    dailyLimitMinutes: number;
  }) => void;
  compact?: boolean;
}

export function ParentApp({
  state,
  activeDevice,
  activeTab,
  onSelectTab,
  onOpenBind,
  onAction,
  authorizedFetch,
  screenFrames,
  cameraFrames,
  quotaExceeded,
  cloudUser,
  onSignIn,
  onSignOut,
  onCloudSyncZone,
  onCloudSyncPolicy,
  compact = false,
}: ParentAppProps) {
  const unreadAlertsCount = state.alerts.filter((a) => !a.acknowledged).length;

  const renderContent = () => {
    switch (activeTab) {
      case 'overview':
        return (
          <ParentOverview
            device={activeDevice}
            geofences={state.geofences}
            alerts={state.alerts}
            onNavigate={onSelectTab}
            onAction={onAction}
            compact={compact}
          />
        );
      case 'monitor':
        return (
          <ParentMonitorView
            device={activeDevice}
            screenFrames={screenFrames}
            cameraFrames={cameraFrames}
            onAction={onAction}
          />
        );
      case 'location':
        return (
          <ParentLocationView
            device={activeDevice}
            geofences={state.geofences}
            quotaExceeded={quotaExceeded}
            onAction={onAction}
            onCloudSyncZone={onCloudSyncZone}
          />
        );
      case 'apps':
        return (
          <ParentAppsView
            device={activeDevice}
            onAction={onAction}
            onCloudSyncPolicy={onCloudSyncPolicy}
          />
        );
      case 'screentime':
        return <ParentScreenTimeView device={activeDevice} onAction={onAction} />;
      case 'web':
        return (
          <ParentWebFilterView
            device={activeDevice}
            notifications={state.notifications}
            onAction={onAction}
          />
        );
      case 'alerts':
        return <ParentAlertsView alerts={state.alerts} onAction={onAction} />;
      case 'chat':
        return (
          <ParentChatView
            device={activeDevice}
            messages={state.chatMessages}
            onAction={onAction}
          />
        );
      case 'ai':
        return (
          <ParentAiGuardView
            device={activeDevice}
            notifications={state.notifications}
            authorizedFetch={authorizedFetch}
            onAction={onAction}
            onNavigate={onSelectTab}
          />
        );
    }
  };

  if (compact) {
    return (
      <div className="flex flex-col h-full min-w-0">
        {/* Compact Parent Toolbar for Dual View */}
        <div className="bg-white border border-slate-200 rounded-2xl p-3 mb-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 overflow-x-auto">
              <span className="text-xs font-display font-bold text-slate-900 pr-2 border-r border-slate-200 whitespace-nowrap">
                Veera Parental Control
              </span>
              {state.devices.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => onAction({ type: 'device:select', deviceId: d.id })}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    d.id === activeDevice.id
                      ? 'bg-[#1E7CF2]/10 text-[#1562C9]'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Avatar src={d.avatarUrl} name={d.childName} size="xs" />
                  {d.childName}
                </button>
              ))}
            </div>
            <span className="text-[11px] text-slate-500 tabular-nums whitespace-nowrap hidden sm:inline">
              {state.devices.length} devices paired
            </span>
          </div>

          <nav aria-label="Parental control sections" className="flex flex-wrap items-center gap-1 pb-0.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.shortLabel}
                  {item.id === 'alerts' && unreadAlertsCount > 0 && (
                    <span className={`font-mono text-[10px] ${active ? 'text-blue-200' : 'text-[#DC2626]'}`}>
                      {unreadAlertsCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex-1 min-w-0">{renderContent()}</div>
      </div>
    );
  }

  return (
    <div className="flex flex-col lg:flex-row gap-5 items-start">
      {/* Full Dashboard Sidebar */}
      <aside className="w-full lg:w-64 shrink-0 bg-white border border-slate-200 rounded-2xl p-4 lg:sticky lg:top-20 space-y-5">
        <div>
          <p className="text-[11px] font-medium text-slate-500 px-2 mb-2">Managed Devices</p>
          <div className="space-y-1">
            {state.devices.map((d) => {
              const selected = d.id === activeDevice.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => onAction({ type: 'device:select', deviceId: d.id })}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#1E7CF2]/10 text-[#0B4DA2]'
                      : 'hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <Avatar src={d.avatarUrl} name={d.childName} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold truncate">{d.name}</p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      {d.battery}% · {d.isLocked ? 'Locked' : 'Active'}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={onOpenBind}
            className="mt-2.5 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl border border-dashed border-slate-300 text-slate-700 hover:border-[#1E7CF2] hover:text-[#1E7CF2] transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Bind New Device
          </button>
        </div>

        <nav aria-label="Veera Parental Control navigation" className="space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2 text-xs font-medium rounded-xl transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Icon className="w-4 h-4" />
                  {item.label}
                </span>
                {item.id === 'alerts' && unreadAlertsCount > 0 && (
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      active ? 'text-amber-300' : 'text-[#DC2626]'
                    }`}
                  >
                    {unreadAlertsCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="pt-4 border-t border-slate-100">
          {cloudUser ? (
            <div className="space-y-2">
              <div className="flex items-center gap-2 px-1">
                <Avatar src={cloudUser.photoURL || state.parentAvatarUrl} name={cloudUser.displayName || 'Parent'} size="xs" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 truncate">
                    {cloudUser.displayName || 'Parent'}
                  </p>
                  <p className="text-[10px] text-[#16A34A]">Cloud Sync Active</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
            >
              <Cloud className="w-3.5 h-3.5 text-[#1E7CF2]" />
              Sign In for Cloud Sync
            </button>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 w-full">{renderContent()}</main>
    </div>
  );
}
