import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  MessageSquare,
  Pause,
  ShieldCheck,
  Sparkles,
  Loader2,
  ArrowRight,
} from 'lucide-react';
import type { ChildDevice, MirroredNotification, ParentTab } from '../../types/veera';

interface BriefingAction {
  label: string;
  actionType: 'lock_device' | 'pause_30m' | 'review_apps' | 'open_location' | 'open_web';
  reason: string;
}

interface SafetyBriefing {
  safetyScore: number;
  statusLabel: 'On Track' | 'Needs Attention' | 'Action Recommended';
  summary: string;
  keySignals: string[];
  recommendedActions: BriefingAction[];
  parentConversationTip: string;
  answerToQuestion?: string;
  generatedAt: string;
  model: string;
}

interface MessageRiskAnalysis {
  riskLevel: 'safe' | 'caution' | 'high';
  category: string;
  explanation: string;
  suggestedAction: string;
  analyzedAt: string;
  model: string;
}

interface ParentAiGuardViewProps {
  device: ChildDevice;
  notifications: MirroredNotification[];
  authorizedFetch: (input: string, init?: RequestInit) => Promise<Response>;
  onAction: (action: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
  onNavigate: (tab: ParentTab) => void;
}

export function ParentAiGuardView({
  device,
  notifications,
  authorizedFetch,
  onAction,
  onNavigate,
}: ParentAiGuardViewProps) {
  const [question, setQuestion] = useState('');
  const [briefing, setBriefing] = useState<SafetyBriefing | null>(null);
  const [briefingLoading, setBriefingLoading] = useState(false);
  const [briefingError, setBriefingError] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  const [scanText, setScanText] = useState('');
  const [scanResult, setScanResult] = useState<MessageRiskAnalysis | null>(null);
  const [scanLoading, setScanLoading] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  const deviceNotifs = notifications.filter((n) => n.deviceId === device.id).slice(0, 4);

  const handleGenerateBriefing = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setBriefingLoading(true);
    setBriefingError(null);
    setActionFeedback(null);
    try {
      const res = await authorizedFetch('/api/ai/safety-report', {
        method: 'POST',
        body: JSON.stringify({
          deviceId: device.id,
          question: question.trim() || undefined,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; briefing?: SafetyBriefing; error?: string };
      if (!res.ok || !json.briefing) {
        setBriefingError(json.error || 'Could not generate safety briefing.');
        return;
      }
      setBriefing(json.briefing);
    } catch {
      setBriefingError('Network error while contacting the Veera AI safety service.');
    } finally {
      setBriefingLoading(false);
    }
  };

  const handleRecommendedAction = async (rec: BriefingAction) => {
    if (rec.actionType === 'lock_device') {
      await onAction({ type: 'device:toggle_lock', deviceId: device.id, locked: true });
      setActionFeedback(`Locked ${device.name}.`);
    } else if (rec.actionType === 'pause_30m') {
      await onAction({ type: 'device:pause', deviceId: device.id, minutes: 30 });
      setActionFeedback(`Paused ${device.name} for 30 minutes.`);
    } else if (rec.actionType === 'review_apps') {
      onNavigate('apps');
    } else if (rec.actionType === 'open_location') {
      onNavigate('location');
    } else if (rec.actionType === 'open_web') {
      onNavigate('web');
    }
  };

  const handleScanContent = async (overrideText?: string) => {
    const content = (overrideText ?? scanText).trim();
    if (!content) {
      setScanError('Enter a message, notification preview, or website link to inspect.');
      return;
    }
    if (overrideText) {
      setScanText(overrideText);
    }
    setScanLoading(true);
    setScanError(null);
    try {
      const res = await authorizedFetch('/api/ai/analyze-message', {
        method: 'POST',
        body: JSON.stringify({
          deviceId: device.id,
          text: content,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; analysis?: MessageRiskAnalysis; error?: string };
      if (!res.ok || !json.analysis) {
        setScanError(json.error || 'Could not inspect this message.');
        return;
      }
      setScanResult(json.analysis);
    } catch {
      setScanError('Network error while contacting the Veera AI scanner.');
    } finally {
      setScanLoading(false);
    }
  };

  const scoreTone = (score: number) =>
    score >= 80 ? 'text-[#16A34A]' : score >= 55 ? 'text-[#D97706]' : 'text-[#DC2626]';

  const riskBadgeClass = (level: MessageRiskAnalysis['riskLevel']) =>
    level === 'safe'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : level === 'caution'
      ? 'bg-amber-50 text-amber-800 border-amber-200'
      : 'bg-red-50 text-red-700 border-red-200';

  return (
    <div className="space-y-5">
      {/* AI Daily Safety Briefing */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-display font-bold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#1E7CF2]" />
              AI Family Safety Briefing
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Get a clear safety summary and action plan for {device.childName}&apos;s activity today.
            </p>
          </div>
          <button
            type="button"
            disabled={briefingLoading}
            onClick={() => void handleGenerateBriefing()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1E7CF2] rounded-xl hover:bg-[#1562C9] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
          >
            {briefingLoading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Analyzing...
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                Generate Briefing
              </>
            )}
          </button>
        </div>

        <form onSubmit={handleGenerateBriefing} className="flex flex-col sm:flex-row gap-2">
          <label htmlFor="ai-briefing-question" className="sr-only">
            Ask a parenting question about {device.childName}
          </label>
          <input
            id="ai-briefing-question"
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={320}
            placeholder={`Optional question (e.g. Should I adjust ${device.childName}'s evening app limits?)`}
            className="flex-1 px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1E7CF2]/25 focus:border-[#1E7CF2]"
          />
          <button
            type="submit"
            disabled={briefingLoading}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-xl hover:bg-slate-50 disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            Ask AI
          </button>
        </form>

        {briefingError && (
          <div role="alert" className="bg-red-50 border border-red-200 text-red-800 text-xs rounded-xl px-3.5 py-2.5">
            {briefingError}
          </div>
        )}

        {actionFeedback && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl px-3.5 py-2">
            {actionFeedback}
          </div>
        )}

        {briefing && (
          <div className="pt-2 space-y-4 border-t border-slate-100">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="px-4 py-3 rounded-2xl bg-slate-50 border border-slate-200 shrink-0 text-center min-w-[108px]">
                <p className={`text-2xl font-display font-bold tabular-nums ${scoreTone(briefing.safetyScore)}`}>
                  {briefing.safetyScore}
                </p>
                <p className="text-[11px] font-medium text-slate-600">{briefing.statusLabel}</p>
              </div>
              <div className="space-y-1.5 min-w-0">
                <p className="text-sm text-slate-800 leading-relaxed">{briefing.summary}</p>
                {briefing.answerToQuestion && (
                  <p className="text-xs text-[#0B4DA2] bg-blue-50 border border-blue-100 rounded-xl px-3 py-2">
                    <span className="font-semibold">Answer: </span>
                    {briefing.answerToQuestion}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-700">Key Signals</h3>
                <ul className="space-y-1.5">
                  {briefing.keySignals.map((sig, idx) => (
                    <li key={idx} className="text-xs text-slate-600 flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#1E7CF2] shrink-0 mt-0.5" />
                      <span>{sig}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-700">Recommended Actions</h3>
                <div className="space-y-2">
                  {briefing.recommendedActions.map((rec, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => void handleRecommendedAction(rec)}
                      className="w-full text-left flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200 hover:border-[#1E7CF2] hover:bg-blue-50/40 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                          {rec.actionType === 'lock_device' && <Lock className="w-3 h-3 text-[#DC2626]" />}
                          {rec.actionType === 'pause_30m' && <Pause className="w-3 h-3 text-[#D97706]" />}
                          {rec.label}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">{rec.reason}</p>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 flex items-start gap-2.5">
              <MessageSquare className="w-4 h-4 text-[#1E7CF2] shrink-0 mt-0.5" />
              <div>
                <p className="text-[11px] font-semibold text-slate-800">Conversation Starter</p>
                <p className="text-xs text-slate-600 mt-0.5">{briefing.parentConversationTip}</p>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* AI Message & Link Risk Scanner */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div>
          <h2 className="text-base font-display font-bold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#16A34A]" />
            AI Message &amp; Link Risk Scanner
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Inspect a mirrored notification, text message, or website URL for scams, bullying, or age-inappropriate risk.
          </p>
        </div>

        {deviceNotifs.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-slate-500 mr-1">Quick scan:</span>
            {deviceNotifs.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => void handleScanContent(`${n.appName}: ${n.preview}`)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-lg border transition-colors cursor-pointer ${
                  n.flagged
                    ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {n.appName} {n.flagged ? '(Flagged)' : ''}
              </button>
            ))}
          </div>
        )}

        <div className="space-y-2">
          <label htmlFor="ai-scan-input" className="sr-only">
            Message or link to scan
          </label>
          <textarea
            id="ai-scan-input"
            rows={2}
            value={scanText}
            onChange={(e) => setScanText(e.target.value)}
            maxLength={600}
            placeholder="Paste a message, comment, or link to check..."
            className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1E7CF2]/25 focus:border-[#1E7CF2] resize-none"
          />
          <div className="flex justify-end">
            <button
              type="button"
              disabled={scanLoading}
              onClick={() => void handleScanContent()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
            >
              {scanLoading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Scanning...
                </>
              ) : (
                'Scan for Safety Risks'
              )}
            </button>
          </div>
        </div>

        {scanError && (
          <div role="alert" className="bg-red-50 border border-red-200 text-red-800 text-xs rounded-xl px-3.5 py-2.5">
            {scanError}
          </div>
        )}

        {scanResult && (
          <div className="border-t border-slate-100 pt-3 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-lg border ${riskBadgeClass(scanResult.riskLevel)}`}
              >
                {scanResult.riskLevel === 'safe' ? (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5" />
                )}
                {scanResult.riskLevel === 'safe'
                  ? 'Safe'
                  : scanResult.riskLevel === 'caution'
                  ? 'Caution'
                  : 'High Risk'}
              </span>
              <span className="text-xs font-semibold text-slate-800">{scanResult.category}</span>
            </div>
            <p className="text-xs text-slate-700 leading-relaxed">{scanResult.explanation}</p>
            <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
              <span className="font-semibold text-slate-800">Suggested step: </span>
              {scanResult.suggestedAction}
            </p>
          </div>
        )}
      </section>

      {/* Quiet Security Architecture Note */}
      <div className="bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 flex items-start gap-2.5 text-xs text-slate-600">
        <Lock className="w-4 h-4 text-[#1E7CF2] shrink-0 mt-0.5" />
        <p>
          <span className="font-semibold text-slate-800">Protected connection:</span> All live commands, WebSocket video streams, and AI checks require short-lived signed session tokens held only in memory, same-origin verification, rate limiting, and server-side AI processing so credentials never reach the browser.
        </p>
      </div>
    </div>
  );
}
