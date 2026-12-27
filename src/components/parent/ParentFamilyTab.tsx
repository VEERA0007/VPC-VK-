import { Bell, ChevronRight, MapPin, Plus, ShieldCheck, Smartphone, Sparkles } from 'lucide-react';
import type { User } from 'firebase/auth';
import { Avatar } from '../shared/Avatar';
import { ParentChatView } from './ParentAlertsChatView';
import type { GuardianUser } from '../../hooks/useVeeraSync';
import type { ChildDevice, FamilyState, ParentTab } from '../../types/veera';

interface ParentFamilyTabProps {
  state: FamilyState;
  activeDevice: ChildDevice;
  cloudUser: User | null;
  guardianUser?: GuardianUser | null;
  onSelectDevice: (deviceId: string) => void;
  onNavigate: (tab: ParentTab) => void;
  onOpenBind: () => void;
  onAction: (action: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
}

export function ParentFamilyTab({
  state,
  activeDevice,
  cloudUser,
  guardianUser,
  onSelectDevice,
  onNavigate,
  onOpenBind,
  onAction,
}: ParentFamilyTabProps) {
  const guardianName = guardianUser?.displayName || cloudUser?.displayName || state.parentName || 'Family Guardian';
  const guardianEmail = guardianUser?.email || cloudUser?.email || 'veera.official1997@gmail.com';

  return (
    <div className="bg-[#F4F6FB] pb-5 space-y-4">
      {/* Header */}
      <div className="bg-gradient-to-b from-[#DCE7FF] via-[#EEF3FF] to-[#F4F6FB] px-4 pt-5 pb-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-display font-bold text-[#141C2E]">Family</h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              {state.devices.length + 1} members · Synced live
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenBind}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-full bg-[#3662F5] text-white hover:bg-[#2852E5] shadow-sm cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Bind Device
          </button>
        </div>
      </div>

      <div className="px-3.5 space-y-4">
        {/* Family Members Card */}
        <section className="bg-white rounded-[22px] shadow-[0_4px_18px_rgba(15,23,42,0.04)] divide-y divide-slate-100 overflow-hidden">
          {/* Guardian */}
          <div className="p-4 flex items-center gap-3">
            <Avatar
              src={cloudUser?.photoURL || state.parentAvatarUrl}
              name={guardianName}
              size="md"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <p className="text-sm font-bold text-[#141C2E] truncate">{guardianName}</p>
                <span className="px-2 py-0.5 rounded-full bg-[#EBF2FF] text-[#335CF2] text-[10px] font-semibold">
                  Admin
                </span>
              </div>
              <p className="text-xs text-[#64748B] truncate">{guardianEmail}</p>
            </div>
            <ShieldCheck className="w-5 h-5 text-[#16A34A] shrink-0" />
          </div>

          {/* Paired Child Devices */}
          {state.devices.map((device) => {
            const isSelected = device.id === activeDevice.id;
            const insideZones = state.geofences.filter((z) => device.currentZoneIds.includes(z.id));
            return (
              <div
                key={device.id}
                className={`p-4 flex items-center justify-between gap-3 ${
                  isSelected ? 'bg-[#F5F8FF]' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectDevice(device.id)}
                  className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                >
                  <Avatar src={device.avatarUrl} name={device.childName} size="md" />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#141C2E] truncate">
                      {device.childName}
                      {isSelected && (
                        <span className="ml-2 text-[10px] font-semibold text-[#335CF2]">Active</span>
                      )}
                    </p>
                    <p className="text-[11.5px] text-[#64748B] tabular-nums truncate">
                      {device.battery}% · {device.isLocked ? 'Blocked' : insideZones[0]?.name || 'Moving'}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    aria-label={`Open ${device.childName} device dashboard`}
                    onClick={() => {
                      onSelectDevice(device.id);
                      onNavigate('overview');
                    }}
                    className="p-2 rounded-xl bg-white border border-slate-200 text-[#1E2738] hover:border-[#3662F5] hover:text-[#3662F5] cursor-pointer"
                  >
                    <Smartphone className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={`View ${device.childName} on map`}
                    onClick={() => {
                      onSelectDevice(device.id);
                      onNavigate('location');
                    }}
                    className="p-2 rounded-xl bg-white border border-slate-200 text-[#1E2738] hover:border-[#3662F5] hover:text-[#3662F5] cursor-pointer"
                  >
                    <MapPin className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </section>

        {/* Quick Links: AI Guard & Alerts */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('ai')}
            className="bg-white rounded-[20px] p-3.5 shadow-[0_4px_18px_rgba(15,23,42,0.04)] flex items-center justify-between gap-2 text-left hover:bg-slate-50 cursor-pointer"
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-[#EEF2FF] text-[#4F46E5] flex items-center justify-center shrink-0">
                <Sparkles className="w-4.5 h-4.5" />
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-bold text-[#141C2E] truncate">AI Guard</span>
                <span className="block text-[10.5px] text-[#64748B] truncate">Safety briefing</span>
              </span>
            </span>
            <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('alerts')}
            className="bg-white rounded-[20px] p-3.5 shadow-[0_4px_18px_rgba(15,23,42,0.04)] flex items-center justify-between gap-2 text-left hover:bg-slate-50 cursor-pointer"
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-amber-50 text-[#D97706] flex items-center justify-center shrink-0">
                <Bell className="w-4.5 h-4.5" />
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-bold text-[#141C2E] truncate">Alerts</span>
                <span className="block text-[10.5px] text-[#64748B] truncate">
                  {state.alerts.filter((a) => !a.acknowledged).length} unread
                </span>
              </span>
            </span>
            <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" />
          </button>
        </div>

        {/* Embedded Live Family Chat */}
        <ParentChatView
          device={activeDevice}
          messages={state.chatMessages}
          onAction={onAction}
        />
      </div>
    </div>
  );
}
