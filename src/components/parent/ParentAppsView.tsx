import { useMemo, useState } from 'react';
import { Search, ShieldBan, Check } from 'lucide-react';
import { Toggle } from '../shared/Toggle';
import { evaluateAppBlockReason, formatBlockReasonLabel, formatMinutes } from '../../utils/rules';
import type { AppCategory, ChildDevice } from '../../types/veera';

const LIMIT_OPTIONS = [
  { label: 'Unlimited', value: 0 },
  { label: '15m / day', value: 15 },
  { label: '30m / day', value: 30 },
  { label: '45m / day', value: 45 },
  { label: '1h / day', value: 60 },
  { label: '1h 30m / day', value: 90 },
  { label: '2h / day', value: 120 },
];

interface ParentAppsViewProps {
  device: ChildDevice;
  onAction: (action: Record<string, unknown>) => Promise<unknown>;
  onCloudSyncPolicy?: (policy: {
    deviceId: string;
    appId: string;
    blocked: boolean;
    alwaysAllowed: boolean;
    dailyLimitMinutes: number;
  }) => void;
}

export function ParentAppsView({
  device,
  onAction,
  onCloudSyncPolicy,
}: ParentAppsViewProps) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'All' | AppCategory>('All');
  const [statusFilter, setStatusFilter] = useState<'all' | 'blocked' | 'allowed'>('all');

  const categories = useMemo(() => {
    const set = new Set<AppCategory>();
    device.apps.forEach((a) => set.add(a.category));
    return ['All', ...Array.from(set)] as ('All' | AppCategory)[];
  }, [device.apps]);

  const filteredApps = useMemo(() => {
    const q = search.trim().toLowerCase();
    return device.apps.filter((app) => {
      if (category !== 'All' && app.category !== category) return false;
      if (statusFilter === 'blocked' && !app.blocked) return false;
      if (statusFilter === 'allowed' && app.blocked) return false;
      if (q && !app.name.toLowerCase().includes(q) && !app.category.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [device.apps, search, category, statusFilter]);

  const pendingApps = device.apps.filter((a) => a.pendingApproval);

  const updatePolicy = async (
    appId: string,
    patch: { blocked?: boolean; alwaysAllowed?: boolean; dailyLimitMinutes?: number }
  ) => {
    const existing = device.apps.find((a) => a.id === appId);
    if (!existing) return;
    await onAction({
      type: 'app:update_policy',
      deviceId: device.id,
      appId,
      ...patch,
    });
    if (onCloudSyncPolicy) {
      onCloudSyncPolicy({
        deviceId: device.id,
        appId,
        blocked: patch.blocked ?? existing.blocked,
        alwaysAllowed: patch.alwaysAllowed ?? existing.alwaysAllowed,
        dailyLimitMinutes: patch.dailyLimitMinutes ?? existing.dailyLimitMinutes,
      });
    }
  };

  return (
    <div className="space-y-5">
      {/* Pending Install Queue */}
      {pendingApps.length > 0 && (
        <section className="bg-blue-50 border border-blue-200 rounded-2xl p-4 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold font-display text-slate-900">
            <ShieldBan className="w-4 h-4 text-[#1E7CF2]" />
            Pending Install Requests ({pendingApps.length})
          </div>
          {pendingApps.map((app) => (
            <div
              key={app.id}
              className="bg-white border border-blue-100 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3">
                <span
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-xs font-bold"
                  style={{ backgroundColor: app.bgTint, color: app.color }}
                >
                  {app.initials}
                </span>
                <div>
                  <p className="text-sm font-semibold text-slate-900">{app.name}</p>
                  <p className="text-xs text-slate-500">
                    {app.category} · Rated {app.ageRating}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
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
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#16A34A] text-white hover:bg-green-700 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  Approve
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
                  className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Decline &amp; Block
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Search & Filter Toolbar */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search apps or categories..."
              aria-label="Search installed apps"
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#1E7CF2]/30"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
            {(
              [
                { id: 'all', label: 'All Apps' },
                { id: 'allowed', label: 'Allowed' },
                { id: 'blocked', label: 'Blocked' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  statusFilter === opt.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3 py-1 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                category === cat
                  ? 'bg-slate-900 border-slate-900 text-white'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </section>

      {/* Apps Table */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 text-xs font-medium text-slate-500 bg-slate-50/60">
                <th className="py-3 px-4">Application</th>
                <th className="py-3 px-4">Used Today</th>
                <th className="py-3 px-4">Daily Limit</th>
                <th className="py-3 px-4">Always Allow</th>
                <th className="py-3 px-4 text-right">Block App</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredApps.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-sm text-slate-500">
                    No apps match your current filter.
                  </td>
                </tr>
              ) : (
                filteredApps.map((app) => {
                  const reason = evaluateAppBlockReason(device, app);
                  return (
                    <tr key={app.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3 min-w-[180px]">
                          <span
                            className="w-9 h-9 rounded-xl flex items-center justify-center text-xs font-bold shrink-0"
                            style={{ backgroundColor: app.bgTint, color: app.color }}
                          >
                            {app.initials}
                          </span>
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate">{app.name}</p>
                            <p
                              className={`text-[11px] truncate ${
                                reason.type !== 'none' ? 'text-[#DC2626]' : 'text-slate-500'
                              }`}
                            >
                              {app.category} · {formatBlockReasonLabel(reason)}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {formatMinutes(app.usedMinutesToday)}
                      </td>
                      <td className="py-3 px-4">
                        <select
                          aria-label={`Daily limit for ${app.name}`}
                          value={app.dailyLimitMinutes}
                          onChange={(e) =>
                            updatePolicy(app.id, { dailyLimitMinutes: Number(e.target.value) })
                          }
                          className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#1E7CF2]/30"
                        >
                          {LIMIT_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-4">
                        <Toggle
                          checked={app.alwaysAllowed}
                          tone="safe"
                          label={`Always allow ${app.name}`}
                          onChange={(next) => updatePolicy(app.id, { alwaysAllowed: next })}
                        />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <span className="text-[11px] font-medium text-slate-500 w-12 text-right">
                            {app.blocked ? 'Blocked' : 'Open'}
                          </span>
                          <Toggle
                            checked={app.blocked}
                            tone="danger"
                            label={`Block ${app.name}`}
                            onChange={(next) => updatePolicy(app.id, { blocked: next })}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
