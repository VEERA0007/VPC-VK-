import { useState } from 'react';
import { Clock, Moon, BookOpen, Plus, Pause, Play } from 'lucide-react';
import { Toggle } from '../shared/Toggle';
import { formatMinutes } from '../../utils/rules';
import type { ChildDevice } from '../../types/veera';

const DAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

interface ParentScreenTimeViewProps {
  device: ChildDevice;
  onAction: (action: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
}

export function ParentScreenTimeView({ device, onAction }: ParentScreenTimeViewProps) {
  const [showAdd, setShowAdd] = useState(false);
  const [schName, setSchName] = useState('');
  const [schStart, setSchStart] = useState('16:00');
  const [schEnd, setSchEnd] = useState('17:30');
  const [formError, setFormError] = useState<string | null>(null);

  const isPaused =
    device.pausedUntil !== null && new Date(device.pausedUntil).getTime() > Date.now();

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schName.trim()) {
      setFormError('Enter a name for this schedule.');
      return;
    }
    const res = await onAction({
      type: 'schedule:add',
      deviceId: device.id,
      name: schName.trim(),
      startTime: schStart,
      endTime: schEnd,
      days: [1, 2, 3, 4, 5],
    });
    if (!res.ok) {
      setFormError(res.error || 'Could not add schedule.');
      return;
    }
    setSchName('');
    setFormError(null);
    setShowAdd(false);
  };

  return (
    <div className="space-y-5">
      {/* Daily Screen Limit Card */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Daily Screen Time Budget
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              Used today: {formatMinutes(device.totalUsedMinutesToday)} · Current cap:{' '}
              {device.dailyScreenLimitMinutes > 0
                ? formatMinutes(device.dailyScreenLimitMinutes)
                : 'Unlimited'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isPaused ? (
              <button
                type="button"
                onClick={() => onAction({ type: 'device:pause', deviceId: device.id, minutes: 0 })}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#16A34A] text-white hover:bg-green-700 cursor-pointer whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" />
                Resume Device
              </button>
            ) : (
              [15, 30, 60].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onAction({ type: 'device:pause', deviceId: device.id, minutes: m })}
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  <Pause className="w-3 h-3" />
                  Pause {m}m
                </button>
              ))
            )}
          </div>
        </div>

        <div className="mt-5">
          <div className="flex items-center justify-between text-xs text-slate-600 mb-2 tabular-nums">
            <span>Daily cap</span>
            <span className="font-mono font-semibold text-slate-900">
              {device.dailyScreenLimitMinutes === 0
                ? 'Unlimited'
                : formatMinutes(device.dailyScreenLimitMinutes)}
            </span>
          </div>
          <input
            type="range"
            aria-label="Daily screen time limit in minutes"
            min={0}
            max={480}
            step={15}
            value={device.dailyScreenLimitMinutes}
            onChange={(e) =>
              onAction({
                type: 'device:set_daily_limit',
                deviceId: device.id,
                minutes: Number(e.target.value),
              })
            }
            className="w-full accent-[#1E7CF2]"
          />
          <div className="mt-1 flex justify-between text-[11px] text-slate-400 tabular-nums">
            <span>Off</span>
            <span>2h</span>
            <span>4h</span>
            <span>6h</span>
            <span>8h</span>
          </div>
        </div>
      </section>

      {/* Schedules */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display text-sm font-bold text-slate-900">
              Downtime &amp; Focus Schedules
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Only always-allowed apps work during active schedules.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#1E7CF2] text-white hover:bg-[#1562C9] cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Schedule
          </button>
        </div>

        {showAdd && (
          <form
            onSubmit={handleAdd}
            className="mt-4 p-4 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
          >
            <div className="sm:col-span-5">
              <label htmlFor="sch-name" className="block text-xs font-medium text-slate-700 mb-1">
                Schedule name
              </label>
              <input
                id="sch-name"
                type="text"
                value={schName}
                onChange={(e) => {
                  setSchName(e.target.value);
                  setFormError(null);
                }}
                placeholder="e.g., Dinner Table"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="sch-start" className="block text-xs font-medium text-slate-700 mb-1">
                Start
              </label>
              <input
                id="sch-start"
                type="time"
                value={schStart}
                onChange={(e) => setSchStart(e.target.value)}
                className="w-full px-2 py-2 text-sm rounded-lg border border-slate-200 bg-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="sch-end" className="block text-xs font-medium text-slate-700 mb-1">
                End
              </label>
              <input
                id="sch-end"
                type="time"
                value={schEnd}
                onChange={(e) => setSchEnd(e.target.value)}
                className="w-full px-2 py-2 text-sm rounded-lg border border-slate-200 bg-white"
              />
            </div>
            <div className="sm:col-span-3">
              <button
                type="submit"
                className="w-full px-3 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 cursor-pointer"
              >
                Save Schedule
              </button>
            </div>
            {formError && <p className="sm:col-span-12 text-xs text-[#DC2626]">{formError}</p>}
          </form>
        )}

        <div className="mt-4 divide-y divide-slate-100">
          {device.schedules.map((sch) => (
            <div
              key={sch.id}
              className="py-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center shrink-0 mt-0.5">
                  {sch.type === 'downtime' ? (
                    <Moon className="w-4 h-4 text-[#4F46E5]" />
                  ) : sch.type === 'school' ? (
                    <BookOpen className="w-4 h-4 text-[#1E7CF2]" />
                  ) : (
                    <Clock className="w-4 h-4 text-[#0D9488]" />
                  )}
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900">{sch.name}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
                    <input
                      type="time"
                      aria-label={`Start time for ${sch.name}`}
                      value={sch.startTime}
                      onChange={(e) =>
                        onAction({
                          type: 'schedule:update',
                          deviceId: device.id,
                          scheduleId: sch.id,
                          startTime: e.target.value,
                        })
                      }
                      className="px-2 py-0.5 rounded border border-slate-200 bg-white text-slate-700"
                    />
                    <span>to</span>
                    <input
                      type="time"
                      aria-label={`End time for ${sch.name}`}
                      value={sch.endTime}
                      onChange={(e) =>
                        onAction({
                          type: 'schedule:update',
                          deviceId: device.id,
                          scheduleId: sch.id,
                          endTime: e.target.value,
                        })
                      }
                      className="px-2 py-0.5 rounded border border-slate-200 bg-white text-slate-700"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between md:justify-end gap-4">
                <div className="flex items-center gap-1">
                  {DAY_LABELS.map((lbl, idx) => {
                    const active = sch.days.includes(idx);
                    return (
                      <button
                        key={idx}
                        type="button"
                        aria-label={`Toggle day ${lbl} for ${sch.name}`}
                        onClick={() => {
                          const nextDays = active
                            ? sch.days.filter((d) => d !== idx)
                            : [...sch.days, idx].sort();
                          onAction({
                            type: 'schedule:update',
                            deviceId: device.id,
                            scheduleId: sch.id,
                            days: nextDays,
                          });
                        }}
                        className={`w-7 h-7 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#1E7CF2] text-white'
                            : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                        }`}
                      >
                        {lbl}
                      </button>
                    );
                  })}
                </div>
                <Toggle
                  checked={sch.enabled}
                  label={`Enable ${sch.name}`}
                  onChange={(next) =>
                    onAction({
                      type: 'schedule:toggle',
                      deviceId: device.id,
                      scheduleId: sch.id,
                      enabled: next,
                    })
                  }
                />
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
