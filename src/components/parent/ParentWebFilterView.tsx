import { useState } from 'react';
import { Globe, Plus, Trash2, AlertTriangle, Check } from 'lucide-react';
import { Toggle } from '../shared/Toggle';
import { formatRelativeTime } from '../../utils/rules';
import type { ChildDevice, MirroredNotification } from '../../types/veera';

interface ParentWebFilterViewProps {
  device: ChildDevice;
  notifications: MirroredNotification[];
  onAction: (action: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
}

export function ParentWebFilterView({
  device,
  notifications,
  onAction,
}: ParentWebFilterViewProps) {
  const [newDomain, setNewDomain] = useState('');
  const [targetList, setTargetList] = useState<'blocked' | 'allowed'>('blocked');
  const [domainError, setDomainError] = useState<string | null>(null);

  const deviceNotifications = notifications.filter((n) => n.deviceId === device.id);

  const handleAddDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await onAction({
      type: 'web:add_domain',
      deviceId: device.id,
      domain: newDomain,
      list: targetList,
    });
    if (!res.ok) {
      setDomainError(res.error || 'Enter a valid website domain.');
      return;
    }
    setNewDomain('');
    setDomainError(null);
  };

  return (
    <div className="space-y-5">
      {/* Web Categories */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5">
        <div className="flex items-center gap-2">
          <Globe className="w-4 h-4 text-[#1E7CF2]" />
          <h2 className="font-display text-base font-bold text-slate-900">
            Web Safety Categories
          </h2>
        </div>
        <div className="mt-3 divide-y divide-slate-100">
          {device.webCategories.map((cat) => (
            <div key={cat.id} className="py-3 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900">{cat.name}</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  {cat.description}
                  {cat.blockedCountToday > 0 && (
                    <span className="text-[#D97706] font-medium">
                      {' · '}
                      {cat.blockedCountToday} blocked today
                    </span>
                  )}
                </p>
              </div>
              <Toggle
                checked={cat.blocked}
                tone="danger"
                label={`Block ${cat.name}`}
                onChange={(next) =>
                  onAction({
                    type: 'web:toggle_category',
                    deviceId: device.id,
                    categoryId: cat.id,
                    blocked: next,
                  })
                }
              />
            </div>
          ))}
        </div>
      </section>

      {/* Custom Domain Blocklist & Allowlist */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <h3 className="font-display text-sm font-bold text-slate-900">
          Custom Website Rules
        </h3>
        <form onSubmit={handleAddDomain} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={newDomain}
            onChange={(e) => {
              setNewDomain(e.target.value);
              setDomainError(null);
            }}
            placeholder="example.com"
            aria-label="Website domain"
            className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#1E7CF2]/30"
          />
          <select
            aria-label="Rule type"
            value={targetList}
            onChange={(e) => setTargetList(e.target.value as 'blocked' | 'allowed')}
            className="px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white"
          >
            <option value="blocked">Block site</option>
            <option value="allowed">Always allow</option>
          </select>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#1E7CF2] text-white hover:bg-[#1562C9] cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Rule
          </button>
        </form>
        {domainError && <p className="text-xs text-[#DC2626]">{domainError}</p>}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
          <div className="rounded-xl border border-slate-200 p-3.5">
            <p className="text-xs font-semibold text-[#DC2626] mb-2">
              Blocked Sites ({device.blockedDomains.length})
            </p>
            <div className="divide-y divide-slate-100">
              {device.blockedDomains.map((d) => (
                <div key={d} className="py-1.5 flex items-center justify-between text-xs">
                  <span className="font-mono text-slate-700 truncate">{d}</span>
                  <button
                    type="button"
                    aria-label={`Remove blocked domain ${d}`}
                    onClick={() =>
                      onAction({
                        type: 'web:remove_domain',
                        deviceId: device.id,
                        domain: d,
                        list: 'blocked',
                      })
                    }
                    className="p-1 text-slate-400 hover:text-[#DC2626] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 p-3.5">
            <p className="text-xs font-semibold text-[#16A34A] mb-2">
              Allowed Sites ({device.allowedDomains.length})
            </p>
            <div className="divide-y divide-slate-100">
              {device.allowedDomains.map((d) => (
                <div key={d} className="py-1.5 flex items-center justify-between text-xs">
                  <span className="font-mono text-slate-700 truncate">{d}</span>
                  <button
                    type="button"
                    aria-label={`Remove allowed domain ${d}`}
                    onClick={() =>
                      onAction({
                        type: 'web:remove_domain',
                        deviceId: device.id,
                        domain: d,
                        list: 'allowed',
                      })
                    }
                    className="p-1 text-slate-400 hover:text-[#DC2626] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Mirrored App Notifications */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5">
        <h3 className="font-display text-sm font-bold text-slate-900">
          Mirrored Device Notifications
        </h3>
        <div className="mt-3 divide-y divide-slate-100">
          {deviceNotifications.length === 0 ? (
            <p className="py-6 text-xs text-slate-500 text-center">
              No notifications mirrored from {device.childName}&apos;s device yet.
            </p>
          ) : (
            deviceNotifications.map((nt) => (
              <div key={nt.id} className="py-3 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-slate-900">{nt.appName}</span>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span className="text-slate-600">{nt.sender}</span>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span className="text-slate-400 tabular-nums">
                      {formatRelativeTime(nt.timestamp)}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-700">{nt.preview}</p>
                  {nt.flagged && nt.flagReason && (
                    <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-[#D97706] font-medium">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      {nt.flagReason}
                    </p>
                  )}
                </div>
                {!nt.read && (
                  <button
                    type="button"
                    onClick={() =>
                      onAction({ type: 'notification:mark_read', notificationId: nt.id })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer shrink-0"
                  >
                    <Check className="w-3 h-3" />
                    Read
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
