import { useState } from 'react';
import {
  Brush,
  ChevronRight,
  Cloud,
  Copy,
  Gift,
  Info,
  Lock,
  LogOut,
  Mail,
  Settings,
  Smartphone,
  Star,
  Users,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { Avatar } from '../shared/Avatar';
import { Toggle } from '../shared/Toggle';
import type { GuardianUser } from '../../hooks/useVeeraSync';
import type { ChildDevice, FamilyState, ParentTab } from '../../types/veera';

type ActiveSheet =
  | null
  | 'settings'
  | 'email'
  | 'devices'
  | 'admin_code'
  | 'rate'
  | 'about';

interface ParentMyTabProps {
  state: FamilyState;
  activeDevice: ChildDevice;
  cloudUser: User | null;
  guardianUser?: GuardianUser | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onSelectDevice: (deviceId: string) => void;
  onNavigate: (tab: ParentTab) => void;
  onOpenBind: () => void;
  onAction: (action: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
}

function MyRow({
  icon: Icon,
  label,
  badge,
  meta,
  onClick,
}: {
  icon: typeof Users;
  label: string;
  badge?: React.ReactNode;
  meta?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full px-4 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50 active:bg-slate-100/80 transition-colors cursor-pointer"
    >
      <span className="flex items-center gap-3.5 min-w-0">
        <Icon className="w-5 h-5 text-[#1E2738] shrink-0 stroke-[1.9]" />
        <span className="text-[15px] font-medium text-[#1E2738] truncate">{label}</span>
        {badge}
      </span>
      <span className="flex items-center gap-2 shrink-0">
        {meta && <span className="text-xs font-medium text-[#64748B] tabular-nums">{meta}</span>}
        <ChevronRight className="w-4 h-4 text-[#94A3B8]" />
      </span>
    </button>
  );
}

export function ParentMyTab({
  state,
  activeDevice,
  cloudUser,
  guardianUser,
  onSignIn,
  onSignOut,
  onSelectDevice,
  onNavigate,
  onOpenBind,
  onAction,
}: ParentMyTabProps) {
  const [sheet, setSheet] = useState<ActiveSheet>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pinInput, setPinInput] = useState(state.settings?.adminCode ?? '');
  const [pinError, setPinError] = useState<string | null>(null);
  const [rating, setRating] = useState(5);
  const [ratingSubmitted, setRatingSubmitted] = useState(false);

  const settings = state.settings ?? {
    emailDigestEnabled: true,
    emailDigestFrequency: 'daily' as const,
    adminCode: '',
    appVersion: 'V2.9.1.1',
  };

  const displayName = guardianUser?.displayName || cloudUser?.displayName || state.parentName || 'Family';
  const displayEmail = guardianUser?.email || cloudUser?.email || 'veera.official1997@gmail.com';

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 2600);
  };

  const handleClearCache = () => {
    showNotice('Local display cache cleared.');
  };

  const handleShare = async () => {
    const url = window.location.origin;
    try {
      await navigator.clipboard.writeText(url);
      showNotice('Veera Parental Control link copied.');
    } catch {
      showNotice(`Share link: ${url}`);
    }
  };

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pinInput.trim();
    if (cleaned && !/^\d{4}$/.test(cleaned)) {
      setPinError('Enter exactly 4 digits or leave empty to clear.');
      return;
    }
    const res = await onAction({ type: 'settings:update', adminCode: cleaned });
    if (!res.ok) {
      setPinError(res.error || 'Could not save Admin Code.');
      return;
    }
    setPinError(null);
    setSheet(null);
    showNotice(cleaned ? '4-digit Admin Code updated.' : 'Admin Code cleared.');
  };

  return (
    <div className="min-h-full bg-gradient-to-b from-[#DCE7FF] via-[#EEF3FF] via-30% to-[#F4F6FB] pb-6 relative">
      {/* Subtle decorative sky circles (matches Screenshot 1 celestial header wash) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 right-0 w-44 h-44 rounded-full bg-white/35 blur-2xl"
      />

      <div className="relative z-10 px-3.5 pt-5 space-y-4">
        {/* Profile Card (NO Subscription, NO Renew banner) */}
        <section className="bg-white/95 backdrop-blur-xs rounded-[22px] p-4 shadow-[0_6px_24px_rgba(30,58,138,0.06)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-14 h-14 rounded-full bg-[#DCE4F0] flex items-center justify-center overflow-hidden shrink-0 ring-2 ring-white">
              <Avatar
                src={cloudUser?.photoURL || state.parentAvatarUrl}
                name={displayName}
                size="lg"
              />
            </div>
            <div className="min-w-0">
              <h2 className="text-[19px] font-display font-bold text-[#141C2E] truncate leading-tight">
                {displayName}
              </h2>
              <p className="text-[13px] text-[#64748B] truncate mt-0.5">{displayEmail}</p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Account and cloud sync settings"
            onClick={() => setSheet('settings')}
            className="p-2.5 rounded-full text-[#1E2738] hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
          >
            <Settings className="w-5.5 h-5.5 stroke-[1.9]" />
          </button>
        </section>

        {notice && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium px-3.5 py-2.5 rounded-2xl text-center">
            {notice}
          </div>
        )}

        {/* Group 1 Card */}
        <section className="bg-white rounded-[22px] divide-y divide-slate-100 shadow-[0_4px_18px_rgba(15,23,42,0.04)] overflow-hidden">
          <MyRow
            icon={Users}
            label="Family Members"
            onClick={() => onNavigate('family')}
          />
          <MyRow
            icon={Mail}
            label="Email Reports"
            badge={
              <span className="px-2 py-0.5 rounded-md bg-gradient-to-r from-[#2EC4B6] to-[#6366F1] text-white text-[10px] font-bold tracking-wide shrink-0">
                AI-powered
              </span>
            }
            onClick={() => setSheet('email')}
          />
          <MyRow
            icon={Smartphone}
            label="Child's Devices"
            meta={String(state.devices.length)}
            onClick={() => setSheet('devices')}
          />
          <MyRow
            icon={Lock}
            label="Admin Code"
            meta={settings.adminCode ? 'Set' : undefined}
            onClick={() => {
              setPinInput(settings.adminCode);
              setPinError(null);
              setSheet('admin_code');
            }}
          />
        </section>

        {/* Group 2 Card (NO Redeem a Code) */}
        <section className="bg-white rounded-[22px] divide-y divide-slate-100 shadow-[0_4px_18px_rgba(15,23,42,0.04)] overflow-hidden">
          <MyRow icon={Brush} label="Clear Cache" onClick={handleClearCache} />
          <MyRow icon={Gift} label="Share with Friends" onClick={() => void handleShare()} />
          <MyRow
            icon={Star}
            label="Rate Us"
            onClick={() => {
              setRatingSubmitted(false);
              setSheet('rate');
            }}
          />
          <MyRow
            icon={Info}
            label="About Us"
            meta={settings.appVersion}
            onClick={() => setSheet('about')}
          />
        </section>
      </div>

      {/* Inline Bottom Sheet Modal */}
      {sheet && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-3"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm bg-white rounded-[24px] p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-[#141C2E]">
                {sheet === 'settings' && 'Account & Cloud Sync'}
                {sheet === 'email' && 'AI Email Reports'}
                {sheet === 'devices' && "Child's Devices"}
                {sheet === 'admin_code' && 'Admin Code'}
                {sheet === 'rate' && 'Rate Veera Parental Control'}
                {sheet === 'about' && 'About Veera Parental Control'}
              </h3>
              <button
                type="button"
                aria-label="Close dialog"
                onClick={() => setSheet(null)}
                className="p-1.5 rounded-full text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {sheet === 'settings' && (
              <div className="space-y-3">
                <p className="text-xs text-slate-600">
                  Signed in with your shared Veera Parental Control email account (same view on Windows &amp; Android). No subscriptions required.
                </p>
                {guardianUser || cloudUser ? (
                  <button
                    type="button"
                    onClick={() => {
                      onSignOut();
                      setSheet(null);
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-xs font-semibold rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    Sign Out ({guardianUser?.email || cloudUser?.email})
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      onSignIn();
                      setSheet(null);
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-xs font-semibold rounded-xl bg-[#3662F5] text-white hover:bg-[#2852E5] cursor-pointer"
                  >
                    <Cloud className="w-4 h-4" />
                    Sign In for Cloud Sync
                  </button>
                )}
              </div>
            )}

            {sheet === 'email' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">AI Safety Summary</p>
                    <p className="text-xs text-slate-500">Digest of screen time &amp; alerts</p>
                  </div>
                  <Toggle
                    checked={settings.emailDigestEnabled}
                    label="Enable AI Email Reports"
                    onChange={(next) =>
                      void onAction({ type: 'settings:update', emailDigestEnabled: next })
                    }
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(['daily', 'weekly'] as const).map((freq) => (
                    <button
                      key={freq}
                      type="button"
                      onClick={() =>
                        void onAction({ type: 'settings:update', emailDigestFrequency: freq })
                      }
                      className={`py-2 text-xs font-semibold rounded-xl border capitalize cursor-pointer ${
                        settings.emailDigestFrequency === freq
                          ? 'bg-[#EBF2FF] border-[#3662F5] text-[#2852E5]'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      {freq}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSheet(null);
                    onNavigate('ai');
                  }}
                  className="w-full py-2.5 text-xs font-semibold rounded-xl bg-[#3662F5] text-white hover:bg-[#2852E5] cursor-pointer"
                >
                  Open AI Guard Briefing
                </button>
              </div>
            )}

            {sheet === 'devices' && (
              <div className="space-y-3">
                <div className="space-y-1.5 max-h-56 overflow-y-auto">
                  {state.devices.map((d) => (
                    <div
                      key={d.id}
                      className={`flex items-center gap-2 p-2.5 rounded-xl ${
                        d.id === activeDevice.id ? 'bg-[#EBF2FF]' : 'hover:bg-slate-50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelectDevice(d.id);
                          setSheet(null);
                          onNavigate('overview');
                        }}
                        className="flex items-center gap-3 text-left cursor-pointer min-w-0 flex-1"
                      >
                        <Avatar src={d.avatarUrl} name={d.childName} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-slate-900 truncate">{d.name}</p>
                          <p className="text-[11px] text-slate-500 tabular-nums">
                            {d.battery}% · {d.isLocked ? 'Instant Block ON' : 'Active'}
                          </p>
                        </div>
                      </button>
                      {state.devices.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            void onAction({ type: 'device:unpair', deviceId: d.id });
                          }}
                          className="px-2 py-1 text-[11px] font-semibold text-[#DC2626] hover:bg-red-50 rounded-lg cursor-pointer shrink-0"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSheet(null);
                    onOpenBind();
                  }}
                  className="w-full py-2.5 text-xs font-semibold rounded-xl bg-[#3662F5] text-white hover:bg-[#2852E5] cursor-pointer"
                >
                  Bind New Child Device
                </button>
              </div>
            )}

            {sheet === 'admin_code' && (
              <form onSubmit={handleSavePin} className="space-y-3">
                <p className="text-xs text-slate-600">
                  Set an optional 4-digit PIN to protect sensitive parent controls on this device.
                </p>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={pinInput}
                  onChange={(e) => {
                    setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4));
                    setPinError(null);
                  }}
                  placeholder="4-digit PIN"
                  className="w-full px-3.5 py-2.5 text-center text-lg font-mono tracking-[0.5em] rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#3662F5]/30"
                />
                {pinError && <p className="text-xs text-[#DC2626]">{pinError}</p>}
                <button
                  type="submit"
                  className="w-full py-2.5 text-xs font-semibold rounded-xl bg-[#3662F5] text-white hover:bg-[#2852E5] cursor-pointer"
                >
                  Save Admin Code
                </button>
              </form>
            )}

            {sheet === 'rate' && (
              <div className="space-y-4 text-center">
                {ratingSubmitted ? (
                  <p className="text-sm font-semibold text-[#16A34A] py-4">
                    Thank you for rating Veera Parental Control {rating}/5!
                  </p>
                ) : (
                  <>
                    <div className="flex justify-center gap-2 py-2">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          aria-label={`Rate ${star} stars`}
                          onClick={() => setRating(star)}
                          className="p-1 cursor-pointer"
                        >
                          <Star
                            className={`w-7 h-7 ${
                              star <= rating
                                ? 'fill-amber-400 text-amber-400'
                                : 'text-slate-300'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setRatingSubmitted(true)}
                      className="w-full py-2.5 text-xs font-semibold rounded-xl bg-[#3662F5] text-white hover:bg-[#2852E5] cursor-pointer"
                    >
                      Submit Feedback
                    </button>
                  </>
                )}
              </div>
            )}

            {sheet === 'about' && (
              <div className="space-y-3 text-xs text-slate-600">
                <div className="flex items-center justify-between py-2 border-b border-slate-100">
                  <span className="font-semibold text-slate-800">Version</span>
                  <span className="font-mono">{settings.appVersion}</span>
                </div>
                <p>
                  Veera Parental Control &amp; Veera Kids operate with explicit, revocable guardian
                  consent, real-time encrypted sync, and Google Maps Platform location services.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(window.location.origin);
                    showNotice('App link copied.');
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy App Link
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
