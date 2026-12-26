import { GoogleGenAI } from '@google/genai';
import type {
  ChildDevice,
  GeofenceZone,
  MirroredNotification,
  SafetyAlert,
} from '../types/veera';

const GEMINI_MODEL = 'gemini-3.5-flash-lite';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const err = new Error('GEMINI_API_KEY is not configured. Add it in Settings > Secrets.');
    (err as Error & { statusCode?: number }).statusCode = 503;
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: { 'User-Agent': 'aistudio-build' },
      timeout: 20_000,
    },
  });
}

export interface AiBriefingAction {
  label: string;
  actionType: 'lock_device' | 'pause_30m' | 'review_apps' | 'open_location' | 'open_web';
  reason: string;
}

export interface AiSafetyBriefing {
  safetyScore: number;
  statusLabel: 'On Track' | 'Needs Attention' | 'Action Recommended';
  summary: string;
  keySignals: string[];
  recommendedActions: AiBriefingAction[];
  parentConversationTip: string;
  answerToQuestion?: string;
  generatedAt: string;
  model: string;
}

export interface AiMessageRiskAnalysis {
  riskLevel: 'safe' | 'caution' | 'high';
  category: string;
  explanation: string;
  suggestedAction: string;
  analyzedAt: string;
  model: string;
}

function buildCompactDeviceContext(
  device: ChildDevice,
  geofences: GeofenceZone[],
  alerts: SafetyAlert[],
  notifications: MirroredNotification[]
) {
  const currentZones = geofences
    .filter((z) => device.currentZoneIds.includes(z.id))
    .map((z) => z.name);

  const deviceAlerts = alerts
    .filter((a) => a.deviceId === device.id)
    .slice(0, 8)
    .map((a) => ({ kind: a.kind, severity: a.severity, title: a.title }));

  const deviceNotifs = notifications
    .filter((n) => n.deviceId === device.id)
    .slice(0, 6)
    .map((n) => ({
      app: n.appName,
      flagged: n.flagged,
      reason: n.flagReason || null,
      preview: n.preview.slice(0, 120),
    }));

  const topApps = [...device.apps]
    .sort((a, b) => b.usedMinutesToday - a.usedMinutesToday)
    .slice(0, 6)
    .map((a) => ({
      name: a.name,
      category: a.category,
      usedMinutes: a.usedMinutesToday,
      dailyLimit: a.dailyLimitMinutes,
      blocked: a.blocked,
      pendingApproval: Boolean(a.pendingApproval),
    }));

  return {
    childName: device.childName,
    age: device.age,
    deviceName: device.name,
    batteryPercent: device.battery,
    isLocked: device.isLocked,
    paused: Boolean(device.pausedUntil),
    screenTimeUsedMinutes: device.totalUsedMinutesToday,
    dailyScreenLimitMinutes: device.dailyScreenLimitMinutes,
    currentSafeZones: currentZones.length > 0 ? currentZones : ['Outside safe zones'],
    webBlockedToday: device.webCategories.reduce((sum, c) => sum + c.blockedCountToday, 0),
    activeSchedules: device.schedules.filter((s) => s.enabled).map((s) => `${s.name} (${s.startTime}-${s.endTime})`),
    topApps,
    recentAlerts: deviceAlerts,
    recentNotifications: deviceNotifs,
  };
}

export async function generateSafetyBriefing(
  device: ChildDevice,
  geofences: GeofenceZone[],
  alerts: SafetyAlert[],
  notifications: MirroredNotification[],
  question?: string
): Promise<AiSafetyBriefing> {
  const ai = getGeminiClient();
  const context = buildCompactDeviceContext(device, geofences, alerts, notifications);
  const cleanQuestion = question ? question.trim().slice(0, 320) : '';

  const promptText = [
    'Analyze this child device activity snapshot and produce a calm, supportive parental safety briefing.',
    `Device Snapshot (JSON): ${JSON.stringify(context)}`,
    cleanQuestion ? `Parent question: ${cleanQuestion}` : 'Provide an overall daily safety check-in.',
  ].join('\n\n');

  const interaction = await ai.interactions.create({
    model: GEMINI_MODEL,
    system_instruction:
      'You are a supportive digital wellbeing and child safety advisor inside Veera Parental Control. ' +
      'Ground every insight strictly in the provided snapshot. Never be alarmist; encourage open parent-child communication. ' +
      'Keep summary concise (2-3 sentences), keySignals to 2-4 crisp bullets, and recommendedActions to 1-3 items using only the allowed actionType values.',
    input: promptText,
    generation_config: { thinking_level: 'low' },
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          safetyScore: { type: 'integer', description: 'Score from 0 to 100 based on balance and alerts.' },
          statusLabel: {
            type: 'string',
            enum: ['On Track', 'Needs Attention', 'Action Recommended'],
          },
          summary: { type: 'string' },
          keySignals: {
            type: 'array',
            items: { type: 'string' },
          },
          recommendedActions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                label: { type: 'string' },
                actionType: {
                  type: 'string',
                  enum: ['lock_device', 'pause_30m', 'review_apps', 'open_location', 'open_web'],
                },
                reason: { type: 'string' },
              },
              required: ['label', 'actionType', 'reason'],
            },
          },
          parentConversationTip: { type: 'string' },
          answerToQuestion: { type: 'string' },
        },
        required: [
          'safetyScore',
          'statusLabel',
          'summary',
          'keySignals',
          'recommendedActions',
          'parentConversationTip',
        ],
      },
    },
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('Gemini returned an empty safety briefing.');
  }
  const parsed = JSON.parse(rawText) as Omit<AiSafetyBriefing, 'generatedAt' | 'model'>;
  return {
    safetyScore: Math.min(100, Math.max(0, Math.round(Number(parsed.safetyScore) || 0))),
    statusLabel: parsed.statusLabel,
    summary: String(parsed.summary || ''),
    keySignals: Array.isArray(parsed.keySignals) ? parsed.keySignals.slice(0, 4).map(String) : [],
    recommendedActions: Array.isArray(parsed.recommendedActions)
      ? parsed.recommendedActions.slice(0, 3)
      : [],
    parentConversationTip: String(parsed.parentConversationTip || ''),
    answerToQuestion: cleanQuestion && parsed.answerToQuestion ? String(parsed.answerToQuestion) : undefined,
    generatedAt: new Date().toISOString(),
    model: GEMINI_MODEL,
  };
}

export async function analyzeMessageRisk(
  textToScan: string,
  childAge: number
): Promise<AiMessageRiskAnalysis> {
  const ai = getGeminiClient();
  const cleanText = textToScan.trim().slice(0, 600);

  const interaction = await ai.interactions.create({
    model: GEMINI_MODEL,
    system_instruction:
      'You are a child online safety classifier inside Veera Parental Control. ' +
      'Evaluate the supplied message, notification preview, or URL for a child of the given age. ' +
      'Check for phishing, scams, cyberbullying, grooming, self-harm, or age-inappropriate content. ' +
      'Be accurate and avoid false alarms on ordinary friendly messages. Respond strictly in JSON.',
    input: `Child age: ${childAge}\nContent to inspect:\n"""${cleanText}"""`,
    generation_config: { thinking_level: 'minimal' },
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          riskLevel: {
            type: 'string',
            enum: ['safe', 'caution', 'high'],
          },
          category: { type: 'string', description: 'Short label like Safe chat, Phishing/Scam, Bullying, or Age-restricted.' },
          explanation: { type: 'string' },
          suggestedAction: { type: 'string' },
        },
        required: ['riskLevel', 'category', 'explanation', 'suggestedAction'],
      },
    },
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('Gemini returned an empty safety analysis.');
  }
  const parsed = JSON.parse(rawText) as Omit<AiMessageRiskAnalysis, 'analyzedAt' | 'model'>;
  return {
    riskLevel: parsed.riskLevel,
    category: String(parsed.category || 'Review'),
    explanation: String(parsed.explanation || ''),
    suggestedAction: String(parsed.suggestedAction || ''),
    analyzedAt: new Date().toISOString(),
    model: GEMINI_MODEL,
  };
}
