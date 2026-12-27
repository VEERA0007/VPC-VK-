import { useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Globe,
  Monitor,
  Navigation,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { Toggle } from '../shared/Toggle';
import { formatRelativeTime } from '../../utils/rules';
import type { ChildDevice } from '../../types/veera';
import type { LiveFrameMap } from '../../hooks/useVeeraSync';

interface FeatureProps {
  device: ChildDevice;
  onAction: (action: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
}

export function CallsSmsView({ device }: FeatureProps) {
  const [filter, setFilter] = useState<'all' | 'flagged'>('all');
  const logs = (device.callsAndSms ?? []).filter((item) =>
    filter === 'flagged' ? item.flagged : true
  );

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-2 flex items-center gap-1">
        {(
          [
            { id: 'all', label: 'All Calls & SMS' },
            { id: 'flagged', label: 'Flagged Only' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`flex-1 py-2 text-xs font-semibold rounded-xl transition-colors cursor-pointer ${
              filter === tab.id ? 'bg-[#EBF2FF] text-[#2852E5]' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <section className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
        {logs.length === 0 ? (
          <p className="p-8 text-center text-xs text-slate-500">No entries match this filter.</p>
        ) : (
          logs.map((entry) => {
            const DirIcon =
              entry.direction === 'missed'
                ? PhoneMissed
                : entry.direction === 'out'
                ? PhoneOutgoing
                : PhoneIncoming;
            return (
              <div key={entry.id} className="p-4 flex items-start gap-3">
                <span
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    entry.flagged
                      ? 'bg-red-50 text-[#DC2626]'
                      : 'bg-[#EBF2FF] text-[#2852E5]'
                  }`}
                >
                  <DirIcon className="w-4 h-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900 truncate">{entry.contact}</p>
                    <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                      {formatRelativeTime(entry.timestamp)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5">{entry.summary}</p>
                  {entry.flagged && (
                    <span className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#DC2626]">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Flagged suspicious link
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}

export function BrowsingHistoryView({ device, onAction }: FeatureProps) {
  const [notice, setNotice] = useState<string | null>(null);
  const history = device.browsingHistory ?? [];

  const handleBlock = async (domain: string) => {
    const res = await onAction({
      type: 'web:add_domain',
      deviceId: device.id,
      list: 'blocked',
      domain,
    });
    if (res.ok) {
      setNotice(`Added ${domain} to blocked websites.`);
      setTimeout(() => setNotice(null), 2500);
    }
  };

  return (
    <div className="space-y-4">
      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs px-3.5 py-2 rounded-xl">
          {notice}
        </div>
      )}
      <section className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
        {history.length === 0 ? (
          <p className="p-8 text-center text-xs text-slate-500">No browsing history recorded today.</p>
        ) : (
          history.map((item) => {
            const alreadyBlocked = item.blocked || device.blockedDomains.includes(item.domain);
            return (
              <div key={item.id} className="p-4 flex items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <span
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      alreadyBlocked ? 'bg-red-50 text-[#DC2626]' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    <Globe className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">{item.title}</p>
                    <p className="text-xs text-slate-500 truncate">
                      {item.domain} · {formatRelativeTime(item.timestamp)}
                    </p>
                  </div>
                </div>
                {alreadyBlocked ? (
                  <span className="text-[11px] font-semibold text-[#DC2626] shrink-0">Blocked</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleBlock(item.domain)}
                    className="px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 text-slate-700 hover:border-[#DC2626] hover:text-[#DC2626] cursor-pointer shrink-0"
                  >
                    Block
                  </button>
                )}
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}

export function SnapshotsGalleryView({
  device,
  screenFrames,
  cameraFrames,
  onAction,
}: FeatureProps & { screenFrames: LiveFrameMap; cameraFrames: LiveFrameMap }) {
  const [feedback, setFeedback] = useState<string | null>(null);
  const snapshots = device.snapshots ?? [];

  const capture = async (kind: 'screen' | 'camera') => {
    const liveUrl =
      kind === 'screen'
        ? screenFrames[device.id]?.dataUrl
        : cameraFrames[device.id]?.dataUrl;
    const res = await onAction({
      type: 'snapshot:add',
      deviceId: device.id,
      kind,
      caption: `Live ${kind} snapshot captured`,
      dataUrl: liveUrl,
    });
    if (res.ok) {
      setFeedback(`Captured ${kind} snapshot for ${device.childName}.`);
      setTimeout(() => setFeedback(null), 2500);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => void capture('screen')}
          className="inline-flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold text-white bg-[#3662F5] rounded-2xl hover:bg-[#2852E5] cursor-pointer"
        >
          <Monitor className="w-4 h-4" />
          Capture Screen
        </button>
        <button
          type="button"
          onClick={() => void capture('camera')}
          className="inline-flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold text-[#1E2738] bg-white border border-slate-200 rounded-2xl hover:bg-slate-50 cursor-pointer"
        >
          <Camera className="w-4 h-4 text-[#16A34A]" />
          Capture Camera
        </button>
      </div>

      {feedback && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs px-3.5 py-2 rounded-xl">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {snapshots.map((snap) => (
          <div key={snap.id} className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            {snap.dataUrl ? (
              <img
                src={snap.dataUrl}
                alt={snap.caption}
                className="w-full h-36 object-cover bg-slate-100"
              />
            ) : (
              <div className="w-full h-28 bg-gradient-to-br from-[#EEF3FF] to-[#F8FAFC] flex flex-col items-center justify-center gap-1.5 text-[#3662F5]">
                {snap.kind === 'camera' ? (
                  <Camera className="w-6 h-6" />
                ) : (
                  <Monitor className="w-6 h-6" />
                )}
                <span className="text-[11px] font-medium capitalize">{snap.kind} snapshot</span>
              </div>
            )}
            <div className="p-3">
              <p className="text-xs font-semibold text-slate-900 truncate">{snap.caption}</p>
              <p className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                {formatRelativeTime(snap.timestamp)}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DrivingDetectionView({ device, onAction }: FeatureProps) {
  const dd = device.features?.drivingDetection ?? {
    enabled: true,
    speedLimitKmh: 90,
    alertHardBraking: true,
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#EBF2FF] text-[#3662F5] flex items-center justify-center">
              <Navigation className="w-5 h-5" />
            </span>
            <div>
              <p className="text-sm font-bold text-slate-900">Driving Detection</p>
              <p className="text-xs text-slate-500">Alert on overspeeding &amp; sudden stops</p>
            </div>
          </div>
          <Toggle
            checked={dd.enabled}
            label="Enable Driving Detection"
            onChange={(next) =>
              void onAction({ type: 'driving:update', deviceId: device.id, enabled: next })
            }
          />
        </div>

        <div className="pt-2 border-t border-slate-100 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-700">Speed Alert Threshold</span>
            <span className="font-mono font-bold text-[#3662F5] tabular-nums">{dd.speedLimitKmh} km/h</span>
          </div>
          <input
            type="range"
            min={40}
            max={130}
            step={5}
            value={dd.speedLimitKmh}
            onChange={(e) =>
              void onAction({
                type: 'driving:update',
                deviceId: device.id,
                speedLimitKmh: Number(e.target.value),
              })
            }
            className="w-full accent-[#3662F5]"
          />
        </div>

        <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-slate-800">Hard Braking Alerts</p>
            <p className="text-[11px] text-slate-500">Notify immediately on sudden deceleration</p>
          </div>
          <Toggle
            checked={dd.alertHardBraking}
            label="Hard braking alerts"
            onChange={(next) =>
              void onAction({
                type: 'driving:update',
                deviceId: device.id,
                alertHardBraking: next,
              })
            }
          />
        </div>
      </div>
    </div>
  );
}

export function SosSettingsView({ device, onAction }: FeatureProps) {
  const sos = device.features?.sosSettings ?? {
    autoRecordAudio: true,
    ringOnSos: true,
    emergencyContacts: [],
  };
  const [newContact, setNewContact] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newContact.trim();
    if (!cleaned) return;
    await onAction({
      type: 'sos_settings:update',
      deviceId: device.id,
      emergencyContacts: [...sos.emergencyContacts, cleaned],
    });
    setNewContact('');
  };

  const handleRemove = async (idx: number) => {
    await onAction({
      type: 'sos_settings:update',
      deviceId: device.id,
      emergencyContacts: sos.emergencyContacts.filter((_, i) => i !== idx),
    });
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-slate-900">Auto-Record Audio on SOS</p>
            <p className="text-xs text-slate-500">Request guardian-consented ambient check</p>
          </div>
          <Toggle
            checked={sos.autoRecordAudio}
            label="Auto-record audio on SOS"
            onChange={(next) =>
              void onAction({
                type: 'sos_settings:update',
                deviceId: device.id,
                autoRecordAudio: next,
              })
            }
          />
        </div>

        <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-slate-900">Loud Guardian Ring on SOS</p>
            <p className="text-xs text-slate-500">Sound urgent alert even when muted</p>
          </div>
          <Toggle
            checked={sos.ringOnSos}
            label="Loud ring on SOS"
            onChange={(next) =>
              void onAction({ type: 'sos_settings:update', deviceId: device.id, ringOnSos: next })
            }
          />
        </div>

        <div className="pt-2 border-t border-slate-100 space-y-2.5">
          <p className="text-xs font-bold text-slate-800">Emergency Contacts</p>
          <div className="space-y-1.5">
            {sos.emergencyContacts.map((contact, idx) => (
              <div
                key={`${contact}-${idx}`}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 text-xs text-slate-800"
              >
                <span className="truncate">{contact}</span>
                <button
                  type="button"
                  aria-label={`Remove ${contact}`}
                  onClick={() => void handleRemove(idx)}
                  className="text-slate-400 hover:text-[#DC2626] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
          <form onSubmit={handleAddContact} className="flex gap-2">
            <input
              type="text"
              value={newContact}
              onChange={(e) => setNewContact(e.target.value)}
              placeholder="Add name & phone..."
              className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#3662F5]/25"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold rounded-xl bg-[#3662F5] text-white cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
          </form>
        </div>

        <button
          type="button"
          onClick={async () => {
            await onAction({ type: 'kids:sos', deviceId: device.id });
            setFeedback('Test SOS alert sent to top emergency banner.');
          }}
          className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-xs font-semibold text-white bg-[#DC2626] rounded-xl hover:bg-red-700 cursor-pointer"
        >
          <ShieldAlert className="w-4 h-4" />
          Send Test SOS Alert
        </button>
        {feedback && <p className="text-xs text-emerald-700 text-center">{feedback}</p>}
      </div>
    </div>
  );
}

export function PermissionsChecklistView({ device, onAction }: FeatureProps) {
  const items: {
    key: keyof ChildDevice['permissions'];
    title: string;
    desc: string;
  }[] = [
    { key: 'screenCapture', title: 'Screen Mirroring', desc: 'Allows live viewing when requested' },
    { key: 'locationTracking', title: 'Location Tracking', desc: 'GPS coordinates & geofence alerts' },
    { key: 'appUsageAccess', title: 'App Usage Access', desc: 'Enforces daily limits & instant block' },
    { key: 'notificationMirror', title: 'Notification Sync', desc: 'Mirrors alerts for safety review' },
    { key: 'cameraAccess', title: 'Remote Camera', desc: 'Guardian-consented safety camera view' },
    { key: 'micAccess', title: 'One-Way Audio', desc: 'Ambient check-in when needed' },
  ];

  const grantedCount = Object.values(device.permissions).filter(Boolean).length;

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center gap-3">
        {grantedCount === items.length ? (
          <CheckCircle2 className="w-6 h-6 text-[#16A34A] shrink-0" />
        ) : (
          <ShieldCheck className="w-6 h-6 text-[#D97706] shrink-0" />
        )}
        <div>
          <p className="text-sm font-bold text-slate-900">
            {grantedCount} of {items.length} permissions enabled
          </p>
          <p className="text-xs text-slate-500">Changes sync directly to Veera Kids.</p>
        </div>
      </div>

      <section className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
        {items.map((item) => (
          <div key={item.key} className="p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900">{item.title}</p>
              <p className="text-xs text-slate-500">{item.desc}</p>
            </div>
            <Toggle
              checked={device.permissions[item.key]}
              tone="safe"
              label={item.title}
              onChange={(next) =>
                void onAction({
                  type: 'permissions:update',
                  deviceId: device.id,
                  permission: item.key,
                  enabled: next,
                })
              }
            />
          </div>
        ))}
      </section>
    </div>
  );
}
