import { useState } from 'react';
import { Check, CheckCheck, Send, ShieldAlert, X } from 'lucide-react';
import { formatRelativeTime } from '../../utils/rules';
import type { ChatMessage, ChildDevice, SafetyAlert } from '../../types/veera';

interface ParentAlertsViewProps {
  alerts: SafetyAlert[];
  onAction: (action: Record<string, unknown>) => Promise<unknown>;
}

export function ParentAlertsView({ alerts, onAction }: ParentAlertsViewProps) {
  const [filter, setFilter] = useState<'all' | 'unread' | 'critical'>('all');

  const filtered = alerts.filter((a) => {
    if (filter === 'unread') return !a.acknowledged;
    if (filter === 'critical') return a.severity === 'critical' || a.severity === 'warning';
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              { id: 'all', label: 'All Events' },
              { id: 'unread', label: 'Unread' },
              { id: 'critical', label: 'Warnings & SOS' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                filter === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => onAction({ type: 'alert:acknowledge_all' })}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
        >
          <CheckCheck className="w-3.5 h-3.5" />
          Mark All Read
        </button>
      </div>

      <section className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
        {filtered.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500">
            No alerts match this filter.
          </p>
        ) : (
          filtered.map((alert) => (
            <div
              key={alert.id}
              className={`p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 ${
                !alert.acknowledged ? 'bg-slate-50/60' : ''
              }`}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {alert.severity === 'critical' && (
                    <ShieldAlert className="w-4 h-4 text-[#DC2626] shrink-0" />
                  )}
                  <span
                    className={`font-semibold ${
                      alert.severity === 'critical'
                        ? 'text-[#DC2626]'
                        : alert.severity === 'warning'
                        ? 'text-[#D97706]'
                        : 'text-slate-500'
                    }`}
                  >
                    {alert.severity === 'critical'
                      ? 'SOS Critical'
                      : alert.severity === 'warning'
                      ? 'Warning'
                      : 'Info'}
                  </span>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span className="text-slate-600">{alert.deviceName}</span>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span className="text-slate-400 tabular-nums">
                    {formatRelativeTime(alert.timestamp)}
                  </span>
                </div>
                <p className="mt-1 text-sm font-semibold text-slate-900">{alert.title}</p>
                <p className="mt-0.5 text-xs text-slate-600">{alert.detail}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {alert.requestPayload && alert.requestPayload.status === 'pending' && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        onAction({
                          type: 'alert:respond_time_request',
                          alertId: alert.id,
                          approved: true,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-[#16A34A] text-white hover:bg-green-700 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onAction({
                          type: 'alert:respond_time_request',
                          alertId: alert.id,
                          approved: false,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      Deny
                    </button>
                  </>
                )}
                {!alert.acknowledged && (
                  <button
                    type="button"
                    onClick={() => onAction({ type: 'alert:acknowledge', alertId: alert.id })}
                    className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Acknowledge
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </section>
    </div>
  );
}

interface ParentChatViewProps {
  device: ChildDevice;
  messages: ChatMessage[];
  onAction: (action: Record<string, unknown>) => Promise<unknown>;
}

export function ParentChatView({ device, messages, onAction }: ParentChatViewProps) {
  const [text, setText] = useState('');
  const thread = messages.filter((m) => m.deviceId === device.id);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    await onAction({
      type: 'chat:send',
      deviceId: device.id,
      sender: 'parent',
      text: text.trim(),
    });
    setText('');
  };

  return (
    <section className="bg-white border border-slate-200 rounded-2xl flex flex-col h-[520px] overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-100">
        <h2 className="font-display text-sm font-bold text-slate-900">
          Family Chat with {device.childName}
        </h2>
        <p className="text-xs text-slate-500">Messages sync instantly to Veera Kids.</p>
      </div>

      <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-slate-50/50">
        {thread.length === 0 ? (
          <p className="text-center text-xs text-slate-500 py-10">
            Start a conversation with {device.childName}.
          </p>
        ) : (
          thread.map((msg) => {
            const isParent = msg.sender === 'parent';
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isParent ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[78%] rounded-2xl px-3.5 py-2.5 text-sm ${
                    isParent
                      ? 'bg-[#1E7CF2] text-white rounded-br-sm'
                      : 'bg-white border border-slate-200 text-slate-800 rounded-bl-sm'
                  }`}
                >
                  {msg.text}
                </div>
                <span className="mt-1 text-[10px] text-slate-400 tabular-nums">
                  {msg.senderName} · {formatRelativeTime(msg.timestamp)}
                </span>
              </div>
            );
          })
        )}
      </div>

      <form
        onSubmit={handleSend}
        className="p-3 border-t border-slate-100 bg-white flex items-center gap-2"
      >
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={`Message ${device.childName}...`}
          aria-label={`Send message to ${device.childName}`}
          className="flex-1 px-3.5 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#1E7CF2]/30"
        />
        <button
          type="submit"
          aria-label="Send message"
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-xl bg-[#1E7CF2] text-white hover:bg-[#1562C9] cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" />
          Send
        </button>
      </form>
    </section>
  );
}
