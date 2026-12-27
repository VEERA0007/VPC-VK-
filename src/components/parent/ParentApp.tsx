import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Home,
  Lightbulb,
  MapPin,
  Smartphone,
  User as UserIcon,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { ParentDeviceHome } from './ParentDeviceHome';
import { ParentMonitorView } from './ParentMonitorView';
import { ParentLocationView } from './ParentLocationView';
import { ParentAppsView } from './ParentAppsView';
import { ParentScreenTimeView } from './ParentScreenTimeView';
import { ParentWebFilterView } from './ParentWebFilterView';
import { ParentAlertsView, ParentChatView } from './ParentAlertsChatView';
import { ParentAiGuardView } from './ParentAiGuardView';
import {
  BrowsingHistoryView,
  CallsSmsView,
  DrivingDetectionView,
  PermissionsChecklistView,
  SnapshotsGalleryView,
  SosSettingsView,
} from './ParentFeatureSheets';
import { ParentFamilyTab } from './ParentFamilyTab';
import { ParentMyTab } from './ParentMyTab';
import type { ChildDevice, FamilyState, ParentNavTab, ParentTab } from '../../types/veera';
import type { GuardianUser, LiveFrameMap } from '../../hooks/useVeeraSync';

const SUB_VIEW_TITLES: Partial<Record<ParentTab, string>> = {
  monitor: 'Remote Monitoring',
  apps: 'App Management',
  screentime: 'Screen Time & Downtime',
  web: 'Website & Notification Rules',
  alerts: 'Device Alerts',
  chat: 'Family Chat',
  ai: 'Social Content & AI Guard',
  calls_sms: 'Calls & SMS Monitoring',
  browsing_history: 'Browsing History',
  snapshots: 'Screen & Camera Snapshots',
  driving: 'Driving Detection',
  sos_settings: 'SOS Settings',
  permissions: 'Required Permissions',
};

const BOTTOM_TABS: { id: ParentNavTab; label: string; target: ParentTab; icon: typeof Smartphone }[] = [
  { id: 'device', label: 'Device', target: 'overview', icon: Smartphone },
  { id: 'location', label: 'Location', target: 'location', icon: MapPin },
  { id: 'family', label: 'Family', target: 'family', icon: Home },
  { id: 'my', label: 'My', target: 'my', icon: UserIcon },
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
  audioLevels?: Record<string, { level: number; timestamp: string }>;
  quotaExceeded: boolean;
  cloudUser: User | null;
  guardianUser?: GuardianUser | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onSwitchToKids?: () => void;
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
  audioLevels,
  quotaExceeded,
  cloudUser,
  guardianUser,
  onSignIn,
  onSignOut,
  onSwitchToKids,
  onCloudSyncZone,
  onCloudSyncPolicy,
  compact = false,
}: ParentAppProps) {
  const [helperModal, setHelperModal] = useState<'none' | 'updates' | 'hidden_kids'>('none');
  const mainRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeTab]);

  const isTopTab =
    activeTab === 'overview' ||
    activeTab === 'location' ||
    activeTab === 'family' ||
    activeTab === 'my';

  const activeNav: ParentNavTab =
    activeTab === 'location'
      ? 'location'
      : activeTab === 'family'
      ? 'family'
      : activeTab === 'my'
      ? 'my'
      : 'device';

  const renderContent = () => {
    switch (activeTab) {
      case 'overview':
        return (
          <ParentDeviceHome
            state={state}
            device={activeDevice}
            alerts={state.alerts}
            onNavigate={onSelectTab}
            onOpenBind={onOpenBind}
            onAction={onAction}
            onOpenCheckUpdates={() => setHelperModal('updates')}
            onOpenHiddenKidsHelp={() => setHelperModal('hidden_kids')}
          />
        );
      case 'location':
        return (
          <ParentLocationView
            device={activeDevice}
            geofences={state.geofences}
            quotaExceeded={quotaExceeded}
            fullBleed
            onNavigateDriving={() => onSelectTab('driving')}
            onAction={onAction}
            onCloudSyncZone={onCloudSyncZone}
          />
        );
      case 'family':
        return (
          <ParentFamilyTab
            state={state}
            activeDevice={activeDevice}
            cloudUser={cloudUser}
            guardianUser={guardianUser}
            onSelectDevice={(id) => void onAction({ type: 'device:select', deviceId: id })}
            onNavigate={onSelectTab}
            onOpenBind={onOpenBind}
            onAction={onAction}
          />
        );
      case 'my':
        return (
          <ParentMyTab
            state={state}
            activeDevice={activeDevice}
            cloudUser={cloudUser}
            guardianUser={guardianUser}
            onSignIn={onSignIn}
            onSignOut={onSignOut}
            onSelectDevice={(id) => void onAction({ type: 'device:select', deviceId: id })}
            onNavigate={onSelectTab}
            onOpenBind={onOpenBind}
            onAction={onAction}
          />
        );
      case 'monitor':
        return (
          <ParentMonitorView
            device={activeDevice}
            screenFrames={screenFrames}
            cameraFrames={cameraFrames}
            audioLevels={audioLevels}
            onAction={onAction}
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
      case 'calls_sms':
        return <CallsSmsView device={activeDevice} onAction={onAction} />;
      case 'browsing_history':
        return <BrowsingHistoryView device={activeDevice} onAction={onAction} />;
      case 'snapshots':
        return (
          <SnapshotsGalleryView
            device={activeDevice}
            screenFrames={screenFrames}
            cameraFrames={cameraFrames}
            onAction={onAction}
          />
        );
      case 'driving':
        return <DrivingDetectionView device={activeDevice} onAction={onAction} />;
      case 'sos_settings':
        return <SosSettingsView device={activeDevice} onAction={onAction} />;
      case 'permissions':
        return <PermissionsChecklistView device={activeDevice} onAction={onAction} />;
    }
  };

  return (
    <div
      className={`w-full mx-auto bg-[#F4F6FB] border border-slate-200/90 rounded-[34px] shadow-[0_18px_50px_rgba(15,23,42,0.10)] overflow-hidden flex flex-col ${
        compact ? 'max-w-[440px] h-[720px] lg:h-[750px]' : 'max-w-[480px] h-[760px]'
      }`}
    >
      {/* Back Header for Sub-Views */}
      {!isTopTab && (
        <div className="bg-white border-b border-slate-100 px-3 py-3 flex items-center gap-2 shrink-0 sticky top-0 z-30">
          <button
            type="button"
            aria-label="Back to Device dashboard"
            onClick={() => onSelectTab('overview')}
            className="w-9 h-9 rounded-full hover:bg-slate-100 text-[#141C2E] flex items-center justify-center cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h2 className="text-[15px] font-display font-bold text-[#141C2E] truncate">
              {SUB_VIEW_TITLES[activeTab] || 'Veera Parental Control'}
            </h2>
            <p className="text-[11px] text-[#64748B] truncate">{activeDevice.name}</p>
          </div>
        </div>
      )}

      {/* Main Scrollable Screen Area */}
      <main
        ref={mainRef}
        className={`flex-1 min-w-0 min-h-0 flex flex-col ${activeTab === 'location' ? 'overflow-hidden' : 'overflow-y-auto'}`}
      >
        {isTopTab ? renderContent() : <div className="p-3.5">{renderContent()}</div>}
      </main>

      {/* Bottom 4-Tab Navigation Bar (exact match to all 4 screenshots) */}
      <nav
        aria-label="Veera Parental Control tabs"
        className="bg-white border-t border-slate-100 px-2 pt-2 pb-2.5 grid grid-cols-4 gap-1 shrink-0 sticky bottom-0 z-30"
      >
        {BOTTOM_TABS.map((item) => {
          const Icon = item.icon;
          const active = activeNav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.target)}
              className="flex flex-col items-center gap-1 cursor-pointer group"
            >
              <span
                className={`px-4 py-1.5 rounded-full transition-colors ${
                  active ? 'bg-[#EBF2FF] text-[#335CF2]' : 'text-[#8C98A9] group-hover:text-[#475569]'
                }`}
              >
                <Icon className="w-5 h-5 stroke-[2]" />
              </span>
              <span
                className={`text-[11px] font-medium ${
                  active ? 'text-[#335CF2] font-semibold' : 'text-[#8C98A9]'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Lightweight Helper Modals for Check Updates & Open Hidden Veera Kids */}
      {helperModal !== 'none' && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xs bg-white rounded-[24px] p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#141C2E]">
                {helperModal === 'updates' ? 'Software Updates' : 'Open Veera Kids'}
              </h3>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setHelperModal('none')}
                className="p-1 rounded-full text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {helperModal === 'updates' ? (
              <div className="flex flex-col items-center text-center gap-2 py-2">
                <CheckCircle2 className="w-10 h-10 text-[#16A34A]" />
                <p className="text-sm font-bold text-[#141C2E]">
                  {state.settings?.appVersion || 'V2.9.1.1'} — Up to date
                </p>
                <p className="text-xs text-[#64748B]">
                  All protection rules and live sync services are running the latest version.
                </p>
              </div>
            ) : (
              <div className="space-y-3 text-xs text-slate-600">
                <div className="flex items-center gap-2 text-[#3662F5] font-semibold">
                  <Lightbulb className="w-4 h-4 shrink-0" />
                  <span>Personal APK setup checklist</span>
                </div>
                <p>
                  Install the <strong>Veera Kids</strong> APK on the Android phone, enter your HTTPS
                  server URL and 9-digit pairing code, then enable Usage Access, Accessibility,
                  Notification Access, Location, Camera, Microphone, and optional Device Admin.
                </p>
                {onSwitchToKids && (
                  <button
                    type="button"
                    onClick={() => {
                      setHelperModal('none');
                      onSwitchToKids();
                    }}
                    className="w-full py-2.5 rounded-xl bg-[#3662F5] text-white font-semibold cursor-pointer"
                  >
                    Open Veera Kids View
                  </button>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => setHelperModal('none')}
              className="w-full py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
