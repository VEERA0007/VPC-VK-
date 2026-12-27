import type {
  BlockReason,
  ChildDevice,
  InstalledApp,
  ScreenTimeSchedule,
} from '../types/veera';

/**
 * Checks whether a given wall-clock time (day 0-6, minutes since midnight 0-1439)
 * falls inside a schedule window, including overnight windows (e.g., 21:00 -> 07:00).
 */
export function isScheduleActiveAt(
  schedule: ScreenTimeSchedule,
  now: Date
): boolean {
  if (!schedule.enabled) return false;
  const [startH, startM] = schedule.startTime.split(':').map(Number);
  const [endH, endM] = schedule.endTime.split(':').map(Number);
  if (
    Number.isNaN(startH) ||
    Number.isNaN(startM) ||
    Number.isNaN(endH) ||
    Number.isNaN(endM)
  ) {
    return false;
  }

  const startMins = startH * 60 + startM;
  const endMins = endH * 60 + endM;
  const currentMins = now.getHours() * 60 + now.getMinutes();
  const day = now.getDay();

  if (startMins === endMins) return false;

  if (startMins < endMins) {
    return schedule.days.includes(day) && currentMins >= startMins && currentMins < endMins;
  }

  // Overnight window (e.g., 21:00 to 07:00)
  const prevDay = (day + 6) % 7;
  if (currentMins >= startMins) {
    return schedule.days.includes(day);
  }
  if (currentMins < endMins) {
    return schedule.days.includes(prevDay);
  }
  return false;
}

/**
 * Evaluates whether a specific app on a child device should currently be blocked,
 * returning the highest-priority reason.
 */
export function evaluateAppBlockReason(
  device: Pick<
    ChildDevice,
    'isLocked' | 'pausedUntil' | 'dailyScreenLimitMinutes' | 'totalUsedMinutesToday' | 'schedules'
  >,
  app: InstalledApp,
  now: Date = new Date()
): BlockReason {
  if (device.isLocked && !app.alwaysAllowed) {
    return { type: 'device_locked' };
  }

  if (device.pausedUntil) {
    const untilMs = new Date(device.pausedUntil).getTime();
    if (Number.isFinite(untilMs) && untilMs > now.getTime() && !app.alwaysAllowed) {
      return { type: 'paused', until: device.pausedUntil };
    }
  }

  if (app.blocked) {
    return { type: 'app_blocked' };
  }

  if (app.alwaysAllowed) {
    return { type: 'none' };
  }

  for (const schedule of device.schedules) {
    if (isScheduleActiveAt(schedule, now) && !schedule.allowedAppIds.includes(app.id)) {
      return { type: 'schedule', scheduleName: schedule.name };
    }
  }

  if (app.dailyLimitMinutes > 0 && app.usedMinutesToday >= app.dailyLimitMinutes) {
    return { type: 'app_limit_reached', limitMinutes: app.dailyLimitMinutes };
  }

  if (
    device.dailyScreenLimitMinutes > 0 &&
    device.totalUsedMinutesToday >= device.dailyScreenLimitMinutes
  ) {
    return { type: 'daily_limit_reached', limitMinutes: device.dailyScreenLimitMinutes };
  }

  return { type: 'none' };
}

export function formatBlockReasonLabel(reason: BlockReason): string {
  switch (reason.type) {
    case 'none':
      return 'Allowed';
    case 'device_locked':
      return 'Device locked by parent';
    case 'paused':
      return 'Device paused for a break';
    case 'schedule':
      return `Blocked by ${reason.scheduleName}`;
    case 'app_blocked':
      return 'Blocked by parent';
    case 'app_limit_reached':
      return `Daily limit reached (${formatMinutes(reason.limitMinutes)})`;
    case 'daily_limit_reached':
      return `Total screen time used (${formatMinutes(reason.limitMinutes)})`;
  }
}

export function formatMinutes(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  if (safe === 0) return '0m';
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function normalizePairingCode(input: string): string {
  return input.replace(/\D/g, '').slice(0, 9);
}

export function formatPairingCode(code: string): string {
  const digits = normalizePairingCode(code);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)} ${digits.slice(3)}`;
  return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
}

export function isValidPairingCode(code: string): boolean {
  return /^[0-9]{9}$/.test(normalizePairingCode(code));
}

export function generatePairingCode(): string {
  let out = '';
  for (let i = 0; i < 9; i++) {
    out += Math.floor(Math.random() * 10).toString();
  }
  return out;
}

export function formatRelativeTime(isoString: string, nowMs: number = Date.now()): string {
  const ts = new Date(isoString).getTime();
  if (!Number.isFinite(ts)) return 'Just now';
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 15) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

export function sanitizeDomain(input: string): string | null {
  const trimmed = input.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0];
  if (!trimmed || trimmed.length > 100) return null;
  if (!/^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$/.test(trimmed)) return null;
  return trimmed;
}

const RISK_PATTERNS: Array<{ reason: string; regex: RegExp }> = [
  {
    reason: 'Possible self-harm or crisis language',
    regex: /\b(hurt myself|kill myself|end my life|suicide|want to disappear)\b/i,
  },
  {
    reason: 'Possible grooming or stranger contact',
    regex: /\b(don'?t tell your parents|keep this secret|send a pic|meet me alone|home alone)\b/i,
  },
  {
    reason: 'Possible bullying or harassment',
    regex: /\b(nobody likes you|hate you|you'?re ugly|loser|kill yourself|go away forever)\b/i,
  },
  {
    reason: 'Possible phishing or account risk',
    regex: /\b(free robux|verify your password|bank code|gift card code|claim your prize)\b/i,
  },
];

export function classifyNotificationRisk(
  appName: string,
  sender: string,
  preview: string
): { flagged: boolean; flagReason?: string } {
  const combined = `${appName} ${sender} ${preview}`.trim();
  if (!combined) return { flagged: false };
  for (const rule of RISK_PATTERNS) {
    if (rule.regex.test(combined)) {
      return { flagged: true, flagReason: rule.reason };
    }
  }
  return { flagged: false };
}
