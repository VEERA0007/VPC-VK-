import 'dotenv/config';
import crypto from 'node:crypto';
import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { WebSocketServer, WebSocket } from 'ws';
import { createInitialFamilyState, LOCATION_PRESETS } from './src/data/seed';
import { evaluateGeofenceTransitions } from './src/utils/geofence';
import {
  classifyNotificationRisk,
  generatePairingCode,
  normalizePairingCode,
  sanitizeDomain,
} from './src/utils/rules';
import {
  createSlidingWindowLimiter,
  extractBearerToken,
  hashPassword,
  isSameOriginRequest,
  isValidAudioChunk,
  isValidImageDataUrl,
  normalizeEmail,
  signSessionToken,
  timingSafeStringEqual,
  verifyPassword,
  verifySessionToken,
} from './src/utils/security';
import { analyzeMessageRisk, generateSafetyBriefing } from './src/server/gemini';
import type {
  ChildDevice,
  FamilyState,
  SafetyAlert,
  WsServerMessage,
} from './src/types/veera';

const PORT = Number(process.env.PORT) || 3000;
const SESSION_SECRET =
  process.env.VEERA_SESSION_SECRET && process.env.VEERA_SESSION_SECRET.length >= 16
    ? process.env.VEERA_SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');
const DATA_DIR = path.resolve(process.cwd(), 'data');
const STATE_FILE = path.join(DATA_DIR, 'veera-state.json');
const USERS_FILE = path.join(DATA_DIR, 'veera-users.json');

interface GuardianAccount {
  id: string;
  email: string;
  displayName: string;
  passwordHash: string;
  createdAt: string;
}

function loadUsers(): GuardianAccount[] {
  try {
    if (fs.existsSync(USERS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(USERS_FILE, 'utf-8')) as GuardianAccount[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (err) {
    console.warn('Could not read saved guardian accounts:', err);
  }
  return [];
}

function saveUsers(list: GuardianAccount[]): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(USERS_FILE, JSON.stringify(list, null, 2), 'utf-8');
}

let users: GuardianAccount[] = loadUsers();

const authLimiter = createSlidingWindowLimiter(30, 60_000);
const actionLimiter = createSlidingWindowLimiter(120, 60_000);
const aiLimiter = createSlidingWindowLimiter(20, 60_000);
const wsFrameLimiter = createSlidingWindowLimiter(300, 10_000);

function ensureDefaults(loaded: FamilyState): FamilyState {
  if (!loaded.settings) {
    loaded.settings = {
      emailDigestEnabled: true,
      emailDigestFrequency: 'daily',
      adminCode: '',
      appVersion: 'V2.9.1.1',
    };
  }
  loaded.devices = loaded.devices.map((d) => ({
    ...d,
    features: d.features ?? {
      socialContentDetection: true,
      inappropriateImageDetection: true,
      augmentedSupervisionMode: false,
      drivingDetection: { enabled: true, speedLimitKmh: 90, alertHardBraking: true },
      sosSettings: { autoRecordAudio: true, ringOnSos: true, emergencyContacts: ['Meera Patel (+1 650-555-0142)'] },
    },
    snapshots: d.snapshots ?? [],
    callsAndSms: d.callsAndSms ?? [],
    browsingHistory: d.browsingHistory ?? [],
  }));
  return loaded;
}

function loadState(): FamilyState {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const raw = fs.readFileSync(STATE_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as FamilyState;
      if (parsed && Array.isArray(parsed.devices) && parsed.devices.length > 0) {
        return ensureDefaults(parsed);
      }
    }
  } catch (err) {
    console.warn('Could not load saved Veera state, creating fresh seed:', err);
  }
  return ensureDefaults(createInitialFamilyState());
}

let state: FamilyState = loadState();
let persistTimer: ReturnType<typeof setTimeout> | null = null;

function persistStateSoon(): void {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const snapshot: FamilyState = {
        ...state,
        devices: state.devices.map((d) => ({
          ...d,
          monitoring: {
            ...d.monitoring,
            // Don't bloat disk with base64 frames
            lastFrameDataUrl: null,
          },
        })),
      };
      fs.writeFileSync(STATE_FILE, JSON.stringify(snapshot, null, 2), 'utf-8');
    } catch (err) {
      console.error('Failed to persist Veera state:', err);
    }
  }, 400);
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// Hardened HTTP security headers (iframe-safe: intentionally omits X-Frame-Options)
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Permissions-Policy',
    'camera=(self), microphone=(self), geolocation=(self), display-capture=(self)'
  );
  if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

app.use(express.json({ limit: '256kb' }));

function getClientKey(req: express.Request): string {
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return fwd || req.socket.remoteAddress || 'unknown';
}

function requireSession(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  if (
    !isSameOriginRequest(
      req.headers.origin,
      req.headers.host,
      req.headers['x-forwarded-host'] as string | undefined
    )
  ) {
    res.status(403).json({ ok: false, error: 'Cross-origin request denied.' });
    return;
  }
  const token = extractBearerToken(req.headers.authorization);
  const verified = verifySessionToken(token, SESSION_SECRET);
  if (!verified) {
    res.status(401).json({ ok: false, error: 'Valid session token required.' });
    return;
  }
  next();
}

const server = http.createServer(app);
const wss = new WebSocketServer({
  server,
  path: '/ws',
  maxPayload: 512_000,
  verifyClient: ({ req }, done) => {
    if (
      !isSameOriginRequest(
        req.headers.origin,
        req.headers.host,
        req.headers['x-forwarded-host'] as string | undefined
      )
    ) {
      done(false, 403, 'Forbidden origin');
      return;
    }
    try {
      const reqUrl = new URL(req.url || '/ws', 'http://localhost');
      const token = reqUrl.searchParams.get('token');
      const verified = verifySessionToken(token, SESSION_SECRET);
      if (!verified) {
        done(false, 401, 'Unauthorized');
        return;
      }
      done(true);
    } catch {
      done(false, 400, 'Invalid WebSocket upgrade request');
    }
  },
});

function broadcast(msg: WsServerMessage): void {
  const payload = JSON.stringify(msg);
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(payload);
    }
  }
}

function broadcastState(): void {
  state.updatedAt = new Date().toISOString();
  persistStateSoon();
  broadcast({ type: 'state:sync', payload: state });
}

function pushAlert(alert: Omit<SafetyAlert, 'id' | 'timestamp' | 'acknowledged'>): SafetyAlert {
  const created: SafetyAlert = {
    ...alert,
    id: `al-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    timestamp: new Date().toISOString(),
    acknowledged: false,
  };
  state.alerts = [created, ...state.alerts].slice(0, 60);
  return created;
}

function getDevice(deviceId: string): ChildDevice | undefined {
  return state.devices.find((d) => d.id === deviceId);
}

function updateDeviceLocation(
  device: ChildDevice,
  lat: number,
  lng: number,
  address: string,
  speedKmh = 0
): void {
  const nowIso = new Date().toISOString();
  const safeSpeed = Number.isFinite(speedKmh) ? Math.max(0, Math.min(240, Math.round(speedKmh))) : 0;
  device.location = { lat, lng, address, timestamp: nowIso, speedKmh: safeSpeed };
  device.lastSeen = nowIso;
  device.locationHistory = [
    ...device.locationHistory,
    { lat, lng, address, timestamp: nowIso, speedKmh: safeSpeed },
  ].slice(-40);

  const dd = device.features?.drivingDetection;
  if (dd?.enabled && safeSpeed > dd.speedLimitKmh) {
    pushAlert({
      deviceId: device.id,
      deviceName: device.name,
      kind: 'system',
      severity: 'warning',
      title: `Speed alert: ${safeSpeed} km/h`,
      detail: `${device.childName}'s device exceeded the ${dd.speedLimitKmh} km/h driving limit at ${address}.`,
    });
  }

  const { currentZoneIds, transitions } = evaluateGeofenceTransitions(
    { lat, lng },
    state.geofences,
    device.currentZoneIds
  );
  device.currentZoneIds = currentZoneIds;

  for (const t of transitions) {
    if (t.event === 'enter' && t.zone.notifyEnter) {
      pushAlert({
        deviceId: device.id,
        deviceName: device.name,
        kind: 'geofence',
        severity: 'info',
        title: `Entered ${t.zone.name}`,
        detail: `${device.childName} entered the ${t.zone.name} safe zone (${t.zone.address}).`,
      });
    } else if (t.event === 'exit' && t.zone.notifyExit) {
      pushAlert({
        deviceId: device.id,
        deviceName: device.name,
        kind: 'geofence',
        severity: 'warning',
        title: `Left ${t.zone.name}`,
        detail: `${device.childName} exited the ${t.zone.name} safe zone (${t.distanceMeters}m from center).`,
      });
    }
  }
}

function handleAction(action: Record<string, unknown>): {
  ok: boolean;
  error?: string;
  data?: unknown;
} {
  const type = String(action.type || '');
  const deviceId = String(action.deviceId || state.activeDeviceId);
  const device = getDevice(deviceId);

  switch (type) {
    case 'device:select': {
      if (!device) return { ok: false, error: 'Device not found' };
      state.activeDeviceId = device.id;
      broadcastState();
      return { ok: true };
    }

    case 'device:toggle_lock': {
      if (!device) return { ok: false, error: 'Device not found' };
      const locked = Boolean(action.locked);
      device.isLocked = locked;
      if (locked) {
        device.pausedUntil = null;
      }
      pushAlert({
        deviceId: device.id,
        deviceName: device.name,
        kind: 'system',
        severity: locked ? 'warning' : 'info',
        title: locked ? 'Device locked remotely' : 'Device unlocked',
        detail: locked
          ? `Parent locked ${device.name}. Only always-allowed apps can open.`
          : `Parent unlocked ${device.name}.`,
      });
      broadcastState();
      return { ok: true };
    }

    case 'device:pause': {
      if (!device) return { ok: false, error: 'Device not found' };
      const minutes = Number(action.minutes || 0);
      if (minutes <= 0) {
        device.pausedUntil = null;
        pushAlert({
          deviceId: device.id,
          deviceName: device.name,
          kind: 'system',
          severity: 'info',
          title: 'Device pause ended',
          detail: `${device.name} resumed normal access.`,
        });
      } else {
        const clamped = Math.min(720, Math.max(5, Math.round(minutes)));
        device.pausedUntil = new Date(Date.now() + clamped * 60_000).toISOString();
        pushAlert({
          deviceId: device.id,
          deviceName: device.name,
          kind: 'system',
          severity: 'warning',
          title: `Paused for ${clamped} minutes`,
          detail: `Non-essential apps paused on ${device.name}.`,
        });
      }
      broadcastState();
      return { ok: true };
    }

    case 'device:set_daily_limit': {
      if (!device) return { ok: false, error: 'Device not found' };
      const minutes = Math.min(1440, Math.max(0, Math.round(Number(action.minutes || 0))));
      device.dailyScreenLimitMinutes = minutes;
      broadcastState();
      return { ok: true };
    }

    case 'app:update_policy': {
      if (!device) return { ok: false, error: 'Device not found' };
      const appId = String(action.appId || '');
      const targetApp = device.apps.find((a) => a.id === appId);
      if (!targetApp) return { ok: false, error: 'App not found' };

      if (typeof action.blocked === 'boolean') {
        targetApp.blocked = action.blocked;
        if (action.blocked) targetApp.alwaysAllowed = false;
        pushAlert({
          deviceId: device.id,
          deviceName: device.name,
          kind: 'app_block',
          severity: action.blocked ? 'warning' : 'info',
          title: action.blocked
            ? `Blocked ${targetApp.name}`
            : `Unblocked ${targetApp.name}`,
          detail: action.blocked
            ? `${targetApp.name} is now blocked on ${device.name}.`
            : `${targetApp.name} is available again on ${device.name}.`,
        });
      }
      if (typeof action.alwaysAllowed === 'boolean') {
        targetApp.alwaysAllowed = action.alwaysAllowed;
        if (action.alwaysAllowed) targetApp.blocked = false;
      }
      if (typeof action.dailyLimitMinutes === 'number') {
        targetApp.dailyLimitMinutes = Math.min(
          1440,
          Math.max(0, Math.round(action.dailyLimitMinutes))
        );
      }
      broadcastState();
      return { ok: true };
    }

    case 'app:approve_install': {
      if (!device) return { ok: false, error: 'Device not found' };
      const appId = String(action.appId || '');
      const approved = Boolean(action.approved);
      const targetApp = device.apps.find((a) => a.id === appId);
      if (!targetApp) return { ok: false, error: 'App not found' };
      targetApp.pendingApproval = false;
      targetApp.blocked = !approved;
      pushAlert({
        deviceId: device.id,
        deviceName: device.name,
        kind: 'new_app',
        severity: approved ? 'info' : 'warning',
        title: approved
          ? `Approved ${targetApp.name}`
          : `Declined ${targetApp.name}`,
        detail: approved
          ? `${targetApp.name} is now allowed on ${device.name}.`
          : `${targetApp.name} remains blocked on ${device.name}.`,
      });
      broadcastState();
      return { ok: true };
    }

    case 'schedule:toggle': {
      if (!device) return { ok: false, error: 'Device not found' };
      const schedule = device.schedules.find((s) => s.id === String(action.scheduleId || ''));
      if (!schedule) return { ok: false, error: 'Schedule not found' };
      schedule.enabled = Boolean(action.enabled);
      broadcastState();
      return { ok: true };
    }

    case 'schedule:update': {
      if (!device) return { ok: false, error: 'Device not found' };
      const schedule = device.schedules.find((s) => s.id === String(action.scheduleId || ''));
      if (!schedule) return { ok: false, error: 'Schedule not found' };
      if (typeof action.startTime === 'string' && /^\d{2}:\d{2}$/.test(action.startTime)) {
        schedule.startTime = action.startTime;
      }
      if (typeof action.endTime === 'string' && /^\d{2}:\d{2}$/.test(action.endTime)) {
        schedule.endTime = action.endTime;
      }
      if (Array.isArray(action.days)) {
        schedule.days = action.days
          .map((d) => Number(d))
          .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
      }
      broadcastState();
      return { ok: true };
    }

    case 'schedule:add': {
      if (!device) return { ok: false, error: 'Device not found' };
      const name = String(action.name || '').trim().slice(0, 48);
      if (!name) return { ok: false, error: 'Schedule name is required' };
      device.schedules.push({
        id: `sch-${Date.now()}`,
        name,
        type: 'custom',
        startTime: String(action.startTime || '16:00').slice(0, 5),
        endTime: String(action.endTime || '17:30').slice(0, 5),
        days: Array.isArray(action.days) ? action.days.map(Number) : [1, 2, 3, 4, 5],
        enabled: true,
        allowedAppIds: ['messages', 'khan'],
      });
      broadcastState();
      return { ok: true };
    }

    case 'web:toggle_category': {
      if (!device) return { ok: false, error: 'Device not found' };
      const cat = device.webCategories.find((c) => c.id === String(action.categoryId || ''));
      if (!cat) return { ok: false, error: 'Category not found' };
      cat.blocked = Boolean(action.blocked);
      broadcastState();
      return { ok: true };
    }

    case 'web:add_domain': {
      if (!device) return { ok: false, error: 'Device not found' };
      const domain = sanitizeDomain(String(action.domain || ''));
      if (!domain) return { ok: false, error: 'Enter a valid domain like example.com' };
      const list = action.list === 'allowed' ? device.allowedDomains : device.blockedDomains;
      if (!list.includes(domain)) {
        list.unshift(domain);
      }
      broadcastState();
      return { ok: true };
    }

    case 'web:remove_domain': {
      if (!device) return { ok: false, error: 'Device not found' };
      const domain = String(action.domain || '');
      if (action.list === 'allowed') {
        device.allowedDomains = device.allowedDomains.filter((d) => d !== domain);
      } else {
        device.blockedDomains = device.blockedDomains.filter((d) => d !== domain);
      }
      broadcastState();
      return { ok: true };
    }

    case 'geofence:add': {
      const name = String(action.name || '').trim().slice(0, 60);
      const address = String(action.address || 'Custom safe zone').trim().slice(0, 140);
      const lat = Number(action.lat);
      const lng = Number(action.lng);
      const radiusMeters = Math.min(5000, Math.max(50, Math.round(Number(action.radiusMeters || 250))));
      if (!name || !Number.isFinite(lat) || !Number.isFinite(lng)) {
        return { ok: false, error: 'Valid name and coordinates are required' };
      }
      const colors = ['#1E7CF2', '#16A34A', '#0D9488', '#D97706', '#4F46E5'];
      const zone = {
        id: `zone-${Date.now()}`,
        name,
        address,
        lat,
        lng,
        radiusMeters,
        color: colors[state.geofences.length % colors.length],
        notifyEnter: action.notifyEnter !== false,
        notifyExit: action.notifyExit !== false,
      };
      state.geofences.push(zone);
      // Re-evaluate all devices immediately
      for (const d of state.devices) {
        const res = evaluateGeofenceTransitions(d.location, state.geofences, d.currentZoneIds);
        d.currentZoneIds = res.currentZoneIds;
      }
      broadcastState();
      return { ok: true, data: zone };
    }

    case 'geofence:update': {
      const zone = state.geofences.find((z) => z.id === String(action.zoneId || ''));
      if (!zone) return { ok: false, error: 'Safe zone not found' };
      if (typeof action.radiusMeters === 'number') {
        zone.radiusMeters = Math.min(5000, Math.max(50, Math.round(action.radiusMeters)));
      }
      if (typeof action.notifyEnter === 'boolean') zone.notifyEnter = action.notifyEnter;
      if (typeof action.notifyExit === 'boolean') zone.notifyExit = action.notifyExit;
      for (const d of state.devices) {
        const res = evaluateGeofenceTransitions(d.location, state.geofences, d.currentZoneIds);
        d.currentZoneIds = res.currentZoneIds;
      }
      broadcastState();
      return { ok: true };
    }

    case 'geofence:delete': {
      const zoneId = String(action.zoneId || '');
      state.geofences = state.geofences.filter((z) => z.id !== zoneId);
      for (const d of state.devices) {
        d.currentZoneIds = d.currentZoneIds.filter((id) => id !== zoneId);
      }
      broadcastState();
      return { ok: true };
    }

    case 'location:update': {
      if (!device) return { ok: false, error: 'Device not found' };
      const lat = Number(action.lat);
      const lng = Number(action.lng);
      const speedKmh = Number(action.speedKmh || 0);
      const address = String(action.address || 'Updated GPS fix').slice(0, 140);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        return { ok: false, error: 'Invalid coordinates' };
      }
      updateDeviceLocation(device, lat, lng, address, speedKmh);
      broadcastState();
      return { ok: true };
    }

    case 'device:telemetry': {
      if (!device) return { ok: false, error: 'Device not found' };
      device.online = true;
      device.lastSeen = new Date().toISOString();
      if (typeof action.battery === 'number' && Number.isFinite(action.battery)) {
        device.battery = Math.max(0, Math.min(100, Math.round(action.battery)));
      }
      if (typeof action.charging === 'boolean') {
        device.charging = action.charging;
      }
      if (action.network === 'Wi-Fi' || action.network === '5G' || action.network === 'LTE') {
        device.network = action.network;
      }
      if (typeof action.model === 'string' && action.model.trim()) {
        device.model = action.model.trim().slice(0, 60);
      }
      if (typeof action.osVersion === 'string' && action.osVersion.trim()) {
        device.osVersion = action.osVersion.trim().slice(0, 40);
      }
      if (typeof action.totalUsedMinutesToday === 'number' && Number.isFinite(action.totalUsedMinutesToday)) {
        device.totalUsedMinutesToday = Math.max(0, Math.min(1440, Math.round(action.totalUsedMinutesToday)));
      }
      if (Array.isArray(action.appUsage)) {
        for (const item of action.appUsage.slice(0, 60)) {
          if (!item || typeof item !== 'object') continue;
          const row = item as Record<string, unknown>;
          const pkg = String(row.packageName || '').trim().slice(0, 120);
          const mins = Number(row.usedMinutesToday || 0);
          const appName = String(row.name || '').trim().slice(0, 48);
          if (!pkg) continue;
          const existing = device.apps.find((a) => a.packageName === pkg);
          if (existing) {
            if (Number.isFinite(mins)) {
              existing.usedMinutesToday = Math.max(0, Math.min(1440, Math.round(mins)));
            }
            existing.lastOpened = new Date().toISOString();
          } else if (appName) {
            const safeId = pkg.replace(/[^a-zA-Z0-9_-]/g, '_').slice(-32);
            device.apps.push({
              id: safeId,
              name: appName,
              packageName: pkg,
              category: 'Utilities',
              color: '#3662F5',
              bgTint: '#EBF2FF',
              initials: appName.slice(0, 2).toUpperCase(),
              usedMinutesToday: Number.isFinite(mins) ? Math.max(0, Math.min(1440, Math.round(mins))) : 0,
              dailyLimitMinutes: 0,
              blocked: false,
              alwaysAllowed: false,
              lastOpened: new Date().toISOString(),
              ageRating: 'Everyone',
              pendingApproval: true,
            });
            pushAlert({
              deviceId: device.id,
              deviceName: device.name,
              kind: 'new_app',
              severity: 'warning',
              title: `New app detected: ${appName}`,
              detail: `Installed on ${device.name}. Approve or block it in App Management.`,
            });
          }
        }
      }
      broadcastState();
      return { ok: true };
    }

    case 'notification:ingest': {
      if (!device) return { ok: false, error: 'Device not found' };
      const appName = String(action.appName || 'App').trim().slice(0, 48);
      const packageName = String(action.packageName || '').trim().slice(0, 120);
      const sender = String(action.sender || appName).trim().slice(0, 64);
      const preview = String(action.preview || '').trim().slice(0, 240);
      if (!preview) return { ok: false, error: 'Notification preview is empty' };
      const risk = classifyNotificationRisk(appName, sender, preview);
      const matchedApp = device.apps.find((a) => a.packageName === packageName);
      const entry = {
        id: `nt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        deviceId: device.id,
        appId: matchedApp?.id || packageName || 'system',
        appName,
        sender,
        preview,
        timestamp: new Date().toISOString(),
        flagged: risk.flagged,
        flagReason: risk.flagReason,
        read: false,
      };
      // Auto-prune notifications older than 48 hours for privacy
      const cutoffMs = Date.now() - 48 * 60 * 60 * 1000;
      state.notifications = [
        entry,
        ...state.notifications.filter((n) => Date.parse(n.timestamp) >= cutoffMs),
      ].slice(0, 100);
      if (risk.flagged) {
        pushAlert({
          deviceId: device.id,
          deviceName: device.name,
          kind: 'system',
          severity: 'warning',
          title: `Flagged notification in ${appName}`,
          detail: `${risk.flagReason ?? 'Safety review recommended'}: "${preview.slice(0, 80)}"`,
        });
      }
      broadcastState();
      return { ok: true, data: entry };
    }

    case 'call_sms:ingest': {
      if (!device) return { ok: false, error: 'Device not found' };
      ensureDefaults(state);
      const kind = action.kind === 'call' ? 'call' : 'sms';
      const direction =
        action.direction === 'out' || action.direction === 'missed' ? action.direction : 'in';
      const contact = String(action.contact || 'Unknown').trim().slice(0, 64);
      const summary = String(action.summary || '').trim().slice(0, 200);
      if (!summary) return { ok: false, error: 'Log summary is required' };
      const risk = classifyNotificationRisk(kind.toUpperCase(), contact, summary);
      const entry = {
        id: `cs-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        kind: kind as 'call' | 'sms',
        contact,
        summary,
        direction: direction as 'in' | 'out' | 'missed',
        timestamp: new Date().toISOString(),
        flagged: risk.flagged,
      };
      device.callsAndSms = [entry, ...(device.callsAndSms ?? [])].slice(0, 100);
      if (risk.flagged) {
        pushAlert({
          deviceId: device.id,
          deviceName: device.name,
          kind: 'system',
          severity: 'warning',
          title: `Flagged ${kind.toUpperCase()} from ${contact}`,
          detail: `${risk.flagReason ?? 'Safety review recommended'}: "${summary.slice(0, 80)}"`,
        });
      }
      broadcastState();
      return { ok: true, data: entry };
    }

    case 'browsing:ingest': {
      if (!device) return { ok: false, error: 'Device not found' };
      ensureDefaults(state);
      const domain = sanitizeDomain(String(action.domain || ''));
      if (!domain) return { ok: false, error: 'Invalid domain' };
      const title = String(action.title || domain).trim().slice(0, 120);
      const isBlocked = device.blockedDomains.some(
        (b) => domain === b || domain.endsWith(`.${b}`)
      );
      const entry = {
        id: `br-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        domain,
        title,
        timestamp: new Date().toISOString(),
        blocked: isBlocked || Boolean(action.blocked),
      };
      device.browsingHistory = [entry, ...(device.browsingHistory ?? [])].slice(0, 100);
      if (entry.blocked) {
        pushAlert({
          deviceId: device.id,
          deviceName: device.name,
          kind: 'web_filter',
          severity: 'warning',
          title: `Blocked website: ${domain}`,
          detail: `${device.childName} attempted to visit restricted domain ${domain}.`,
        });
      }
      broadcastState();
      return { ok: true, data: entry };
    }

    case 'device:unpair': {
      if (!device) return { ok: false, error: 'Device not found' };
      if (state.devices.length <= 1) {
        return { ok: false, error: 'Keep at least one device in your family workspace.' };
      }
      state.devices = state.devices.filter((d) => d.id !== device.id);
      if (state.activeDeviceId === device.id) {
        state.activeDeviceId = state.devices[0].id;
      }
      broadcastState();
      return { ok: true };
    }

    case 'monitor:set': {
      if (!device) return { ok: false, error: 'Device not found' };
      if (typeof action.screenMirrorActive === 'boolean') {
        device.monitoring.screenMirrorActive = action.screenMirrorActive;
      }
      if (action.screenMirrorMode === 'canvas' || action.screenMirrorMode === 'display') {
        device.monitoring.screenMirrorMode = action.screenMirrorMode;
      }
      if (typeof action.cameraActive === 'boolean') {
        device.monitoring.cameraActive = action.cameraActive;
      }
      if (action.cameraFacing === 'front' || action.cameraFacing === 'rear') {
        device.monitoring.cameraFacing = action.cameraFacing;
      }
      if (typeof action.audioActive === 'boolean') {
        device.monitoring.audioActive = action.audioActive;
      }
      if (typeof action.ringing === 'boolean') {
        device.monitoring.ringing = action.ringing;
        if (action.ringing) {
          broadcast({ type: 'ring:pulse', payload: { deviceId: device.id } });
        }
      }
      broadcastState();
      return { ok: true };
    }

    case 'kids:set_screen': {
      if (!device) return { ok: false, error: 'Device not found' };
      const route = String(action.activeRoute || 'home');
      if (['home', 'app', 'chat', 'permissions', 'sos'].includes(route)) {
        device.monitoring.activeRoute = route as ChildDevice['monitoring']['activeRoute'];
      }
      device.monitoring.activeAppId = action.activeAppId ? String(action.activeAppId) : null;
      device.monitoring.lastFrameAt = new Date().toISOString();
      device.lastSeen = device.monitoring.lastFrameAt;
      broadcastState();
      return { ok: true };
    }

    case 'kids:request_more_time': {
      if (!device) return { ok: false, error: 'Device not found' };
      const appId = String(action.appId || '');
      const targetApp = device.apps.find((a) => a.id === appId);
      const appName = targetApp ? targetApp.name : 'Device access';
      const requestedMinutes = Math.min(120, Math.max(5, Number(action.minutes || 15)));
      pushAlert({
        deviceId: device.id,
        deviceName: device.name,
        kind: 'time_request',
        severity: 'warning',
        title: `${device.childName} requested +${requestedMinutes}m`,
        detail: `Asking for more time on ${appName}.`,
        requestPayload: {
          appId,
          appName,
          requestedMinutes,
          status: 'pending',
        },
      });
      broadcastState();
      return { ok: true };
    }

    case 'alert:respond_time_request': {
      const alertId = String(action.alertId || '');
      const approved = Boolean(action.approved);
      const alert = state.alerts.find((a) => a.id === alertId);
      if (!alert || !alert.requestPayload) return { ok: false, error: 'Request not found' };
      alert.acknowledged = true;
      alert.requestPayload.status = approved ? 'approved' : 'denied';
      const targetDevice = getDevice(alert.deviceId);
      if (targetDevice && approved) {
        const targetApp = targetDevice.apps.find((a) => a.id === alert.requestPayload!.appId);
        if (targetApp) {
          targetApp.blocked = false;
          if (targetApp.dailyLimitMinutes > 0) {
            targetApp.dailyLimitMinutes += alert.requestPayload.requestedMinutes;
          }
        }
        if (targetDevice.pausedUntil) {
          targetDevice.pausedUntil = null;
        }
      }
      broadcastState();
      return { ok: true };
    }

    case 'kids:sos': {
      if (!device) return { ok: false, error: 'Device not found' };
      const alert = pushAlert({
        deviceId: device.id,
        deviceName: device.name,
        kind: 'sos',
        severity: 'critical',
        title: `SOS emergency from ${device.childName}`,
        detail: `Triggered at ${device.location.address} (${device.location.lat.toFixed(4)}, ${device.location.lng.toFixed(4)}).`,
      });
      broadcast({ type: 'sos:alert', payload: alert });
      broadcastState();
      return { ok: true, data: alert };
    }

    case 'alert:acknowledge': {
      const alert = state.alerts.find((a) => a.id === String(action.alertId || ''));
      if (alert) {
        alert.acknowledged = true;
        broadcastState();
      }
      return { ok: true };
    }

    case 'alert:acknowledge_all': {
      state.alerts.forEach((a) => {
        a.acknowledged = true;
      });
      broadcastState();
      return { ok: true };
    }

    case 'notification:mark_read': {
      const nt = state.notifications.find((n) => n.id === String(action.notificationId || ''));
      if (nt) {
        nt.read = true;
        broadcastState();
      }
      return { ok: true };
    }

    case 'chat:send': {
      if (!device) return { ok: false, error: 'Device not found' };
      const text = String(action.text || '').trim().slice(0, 320);
      if (!text) return { ok: false, error: 'Message cannot be empty' };
      const sender = action.sender === 'kid' ? 'kid' : 'parent';
      state.chatMessages.push({
        id: `msg-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        deviceId: device.id,
        sender,
        senderName: sender === 'parent' ? state.parentName : device.childName,
        text,
        timestamp: new Date().toISOString(),
        preset: Boolean(action.preset),
      });
      broadcastState();
      return { ok: true };
    }

    case 'pairing:regenerate': {
      state.pairingCode = generatePairingCode();
      state.pairingCodeExpiresAt = new Date(Date.now() + 15 * 60_000).toISOString();
      broadcastState();
      return { ok: true, data: { pairingCode: state.pairingCode } };
    }

    case 'pairing:bind': {
      const code = normalizePairingCode(String(action.code || ''));
      const childName = String(action.childName || '').trim().slice(0, 40);
      const deviceModel = String(action.deviceModel || 'Android Phone').trim().slice(0, 50);
      const consent = Boolean(action.guardianConsent);
      if (!consent) {
        return { ok: false, error: 'Guardian consent is required to enable location and screen monitoring.' };
      }
      const expiresAtMs = Date.parse(state.pairingCodeExpiresAt);
      if (Number.isFinite(expiresAtMs) && Date.now() > expiresAtMs) {
        return { ok: false, error: 'Pairing code expired. Regenerate a new code on Veera Parental Control.' };
      }
      if (!timingSafeStringEqual(code, state.pairingCode)) {
        return { ok: false, error: 'Pairing code does not match. Check Veera Parental Control.' };
      }
      if (!childName) {
        return { ok: false, error: 'Enter the child name to complete pairing.' };
      }
      const newId = `kid-${Date.now()}`;
      const basePreset = LOCATION_PRESETS[0];
      const newDevice: ChildDevice = {
        id: newId,
        name: `${childName}'s Phone`,
        childName,
        age: Math.max(4, Math.min(17, Number(action.age || 10))),
        model: deviceModel,
        osVersion: 'Android 15',
        avatarUrl: state.devices[0]?.avatarUrl || '',
        isPaired: true,
        online: true,
        battery: 94,
        charging: false,
        network: 'Wi-Fi',
        signalStrength: 4,
        ringerMode: 'sound',
        isLocked: false,
        pausedUntil: null,
        dailyScreenLimitMinutes: 120,
        totalUsedMinutesToday: 0,
        lastSeen: new Date().toISOString(),
        location: {
          lat: basePreset.lat,
          lng: basePreset.lng,
          address: basePreset.address,
          timestamp: new Date().toISOString(),
        },
        locationHistory: [
          {
            lat: basePreset.lat,
            lng: basePreset.lng,
            address: basePreset.address,
            timestamp: new Date().toISOString(),
          },
        ],
        currentZoneIds: ['zone-home'],
        apps: state.devices[0].apps.map((a) => ({
          ...a,
          usedMinutesToday: 0,
          pendingApproval: false,
        })),
        hourlyUsage: [
          { hour: '7a', minutes: 0, limit: 25 },
          { hour: '8a', minutes: 0, limit: 25 },
          { hour: '9a', minutes: 0, limit: 25 },
          { hour: '10a', minutes: 0, limit: 25 },
          { hour: '11a', minutes: 0, limit: 25 },
          { hour: '12p', minutes: 0, limit: 25 },
        ],
        schedules: state.devices[0].schedules.map((s) => ({ ...s })),
        webCategories: state.devices[0].webCategories.map((c) => ({ ...c, blockedCountToday: 0 })),
        blockedDomains: [...state.devices[0].blockedDomains],
        allowedDomains: [...state.devices[0].allowedDomains],
        monitoring: {
          screenMirrorActive: true,
          screenMirrorMode: 'canvas',
          cameraActive: false,
          cameraFacing: 'rear',
          audioActive: false,
          ringing: false,
          lastFrameAt: new Date().toISOString(),
          lastFrameDataUrl: null,
          activeAppId: null,
          activeRoute: 'home',
        },
        permissions: {
          screenCapture: true,
          locationTracking: true,
          appUsageAccess: true,
          notificationMirror: true,
          cameraAccess: true,
          micAccess: true,
        },
        guardianConsentAccepted: true,
      };
      state.devices.push(newDevice);
      state.activeDeviceId = newDevice.id;
      state.pairingCode = generatePairingCode();
      state.pairingCodeExpiresAt = new Date(Date.now() + 15 * 60_000).toISOString();
      pushAlert({
        deviceId: newDevice.id,
        deviceName: newDevice.name,
        kind: 'system',
        severity: 'info',
        title: `Paired ${newDevice.name}`,
        detail: `${childName}'s device bound with guardian consent.`,
      });
      broadcastState();
      return { ok: true, data: newDevice };
    }

    case 'permissions:update': {
      if (!device) return { ok: false, error: 'Device not found' };
      const key = String(action.permission || '') as keyof ChildDevice['permissions'];
      if (key in device.permissions) {
        device.permissions[key] = Boolean(action.enabled);
        broadcastState();
      }
      return { ok: true };
    }

    case 'feature:toggle': {
      if (!device) return { ok: false, error: 'Device not found' };
      ensureDefaults(state);
      const featureKey = String(action.feature || '');
      if (
        featureKey === 'socialContentDetection' ||
        featureKey === 'inappropriateImageDetection' ||
        featureKey === 'augmentedSupervisionMode'
      ) {
        device.features![featureKey] = Boolean(action.enabled);
        broadcastState();
        return { ok: true };
      }
      return { ok: false, error: 'Unknown feature toggle' };
    }

    case 'driving:update': {
      if (!device) return { ok: false, error: 'Device not found' };
      ensureDefaults(state);
      const dd = device.features!.drivingDetection;
      if (typeof action.enabled === 'boolean') dd.enabled = action.enabled;
      if (typeof action.alertHardBraking === 'boolean') dd.alertHardBraking = action.alertHardBraking;
      if (typeof action.speedLimitKmh === 'number') {
        dd.speedLimitKmh = Math.min(140, Math.max(40, Math.round(action.speedLimitKmh)));
      }
      broadcastState();
      return { ok: true };
    }

    case 'sos_settings:update': {
      if (!device) return { ok: false, error: 'Device not found' };
      ensureDefaults(state);
      const sos = device.features!.sosSettings;
      if (typeof action.autoRecordAudio === 'boolean') sos.autoRecordAudio = action.autoRecordAudio;
      if (typeof action.ringOnSos === 'boolean') sos.ringOnSos = action.ringOnSos;
      if (Array.isArray(action.emergencyContacts)) {
        sos.emergencyContacts = action.emergencyContacts
          .map((c) => String(c).trim().slice(0, 64))
          .filter(Boolean)
          .slice(0, 5);
      }
      broadcastState();
      return { ok: true };
    }

    case 'snapshot:add': {
      if (!device) return { ok: false, error: 'Device not found' };
      ensureDefaults(state);
      const kind = action.kind === 'camera' ? 'camera' : 'screen';
      const caption = String(action.caption || `Manual ${kind} snapshot`).trim().slice(0, 100);
      const validImage = isValidImageDataUrl(action.dataUrl, 400_000) ? action.dataUrl : undefined;
      device.snapshots!.unshift({
        id: `snap-${Date.now()}`,
        kind,
        caption,
        dataUrl: validImage,
        timestamp: new Date().toISOString(),
      });
      device.snapshots = device.snapshots!.slice(0, 20);
      broadcastState();
      return { ok: true };
    }

    case 'settings:update': {
      ensureDefaults(state);
      if (typeof action.emailDigestEnabled === 'boolean') {
        state.settings!.emailDigestEnabled = action.emailDigestEnabled;
      }
      if (action.emailDigestFrequency === 'daily' || action.emailDigestFrequency === 'weekly') {
        state.settings!.emailDigestFrequency = action.emailDigestFrequency;
      }
      if (typeof action.adminCode === 'string') {
        const cleaned = action.adminCode.trim();
        if (cleaned !== '' && !/^\d{4}$/.test(cleaned)) {
          return { ok: false, error: 'Admin Code must be exactly 4 digits.' };
        }
        state.settings!.adminCode = cleaned;
      }
      broadcastState();
      return { ok: true };
    }

    case 'state:reset': {
      state = ensureDefaults(createInitialFamilyState());
      broadcastState();
      return { ok: true };
    }

    default:
      return { ok: false, error: `Unknown action: ${type}` };
  }
}

wss.on('connection', (socket, req) => {
  const clientKey =
    String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
    req.socket.remoteAddress ||
    'ws-client';

  socket.send(JSON.stringify({ type: 'state:sync', payload: state } satisfies WsServerMessage));

  socket.on('message', (raw) => {
    const rate = wsFrameLimiter.check(clientKey);
    if (!rate.allowed) {
      return;
    }
    try {
      const msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      if (msg.type === 'screen:frame') {
        const deviceId = String(msg.deviceId || '');
        if (deviceId && isValidImageDataUrl(msg.dataUrl, 400_000)) {
          const d = getDevice(deviceId);
          if (d) {
            d.monitoring.lastFrameAt = new Date().toISOString();
            const outbound = JSON.stringify({
              type: 'screen:frame',
              payload: { deviceId, dataUrl: msg.dataUrl, timestamp: d.monitoring.lastFrameAt },
            } satisfies WsServerMessage);
            for (const client of wss.clients) {
              if (client !== socket && client.readyState === WebSocket.OPEN) {
                client.send(outbound);
              }
            }
          }
        }
        return;
      }

      if (msg.type === 'camera:frame') {
        const deviceId = String(msg.deviceId || '');
        if (deviceId && isValidImageDataUrl(msg.dataUrl, 400_000)) {
          const d = getDevice(deviceId);
          if (d) {
            const outbound = JSON.stringify({
              type: 'camera:frame',
              payload: { deviceId, dataUrl: msg.dataUrl, timestamp: new Date().toISOString() },
            } satisfies WsServerMessage);
            for (const client of wss.clients) {
              if (client !== socket && client.readyState === WebSocket.OPEN) {
                client.send(outbound);
              }
            }
          }
        }
        return;
      }

      if (msg.type === 'audio:chunk') {
        const deviceId = String(msg.deviceId || '');
        const sampleRate = Math.min(48_000, Math.max(8_000, Math.round(Number(msg.sampleRate || 16_000))));
        if (deviceId && isValidAudioChunk(msg.pcmBase64, 120_000)) {
          const d = getDevice(deviceId);
          if (d && d.monitoring.audioActive) {
            const outbound = JSON.stringify({
              type: 'audio:chunk',
              payload: {
                deviceId,
                pcmBase64: msg.pcmBase64,
                sampleRate,
                timestamp: new Date().toISOString(),
              },
            } satisfies WsServerMessage);
            for (const client of wss.clients) {
              if (client !== socket && client.readyState === WebSocket.OPEN) {
                client.send(outbound);
              }
            }
          }
        }
        return;
      }

      if (msg.type === 'webrtc:signal') {
        const deviceId = String(msg.deviceId || '');
        const signalType = String(msg.signalType || '');
        if (
          deviceId &&
          getDevice(deviceId) &&
          ['offer', 'answer', 'ice'].includes(signalType) &&
          msg.data !== undefined
        ) {
          const outbound = JSON.stringify({
            type: 'webrtc:signal',
            payload: {
              deviceId,
              signalType,
              data: msg.data,
              timestamp: new Date().toISOString(),
            },
          } satisfies WsServerMessage);
          for (const client of wss.clients) {
            if (client !== socket && client.readyState === WebSocket.OPEN) {
              client.send(outbound);
            }
          }
        }
        return;
      }

      if (msg.type === 'action' && msg.payload && typeof msg.payload === 'object') {
        handleAction(msg.payload as Record<string, unknown>);
      }
    } catch {
      // Ignore malformed WebSocket payloads
    }
  });
});

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', devices: state.devices.length, updatedAt: state.updatedAt });
});

// Returns whether any guardian email/password account exists (never exposes emails or hashes)
app.get('/api/auth/status', (req, res) => {
  if (
    !isSameOriginRequest(
      req.headers.origin,
      req.headers.host,
      req.headers['x-forwarded-host'] as string | undefined
    )
  ) {
    res.status(403).json({ ok: false, error: 'Cross-origin request denied.' });
    return;
  }
  res.json({ ok: true, hasAccounts: users.length > 0 });
});

// Registers a guardian email + password account using salted scrypt hashing
app.post('/api/auth/register', (req, res) => {
  if (
    !isSameOriginRequest(
      req.headers.origin,
      req.headers.host,
      req.headers['x-forwarded-host'] as string | undefined
    )
  ) {
    res.status(403).json({ ok: false, error: 'Cross-origin request denied.' });
    return;
  }
  if (req.headers['x-requested-with'] !== 'VeeraClient') {
    res.status(403).json({ ok: false, error: 'Missing required client verification header.' });
    return;
  }
  const rate = authLimiter.check(getClientKey(req));
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.retryAfterSeconds));
    res.status(429).json({ ok: false, error: 'Too many requests. Please wait a moment.' });
    return;
  }
  const email = normalizeEmail(req.body?.email);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const displayNameRaw = typeof req.body?.displayName === 'string' ? req.body.displayName.trim() : '';
  const displayName = displayNameRaw.slice(0, 60) || 'Family';

  if (!email) {
    res.status(400).json({ ok: false, error: 'Enter a valid email address.' });
    return;
  }
  if (password.length < 8 || password.length > 128) {
    res.status(400).json({ ok: false, error: 'Password must be at least 8 characters.' });
    return;
  }
  if (users.some((u) => u.email === email)) {
    res.status(409).json({ ok: false, error: 'An account with this email already exists. Please sign in.' });
    return;
  }

  const account: GuardianAccount = {
    id: crypto.randomUUID(),
    email,
    displayName,
    passwordHash: hashPassword(password),
    createdAt: new Date().toISOString(),
  };
  users.push(account);
  saveUsers(users);

  // Sync display name into the shared family profile
  state.parentName = account.displayName;
  broadcastState();

  const { token, payload } = signSessionToken(SESSION_SECRET, { sid: account.id });
  res.status(201).json({
    ok: true,
    token,
    expiresAt: payload.exp,
    user: { id: account.id, email: account.email, displayName: account.displayName },
  });
});

// Signs in a guardian on Windows or Android Parental Control using email + password
app.post('/api/auth/login', (req, res) => {
  if (
    !isSameOriginRequest(
      req.headers.origin,
      req.headers.host,
      req.headers['x-forwarded-host'] as string | undefined
    )
  ) {
    res.status(403).json({ ok: false, error: 'Cross-origin request denied.' });
    return;
  }
  if (req.headers['x-requested-with'] !== 'VeeraClient') {
    res.status(403).json({ ok: false, error: 'Missing required client verification header.' });
    return;
  }
  const rate = authLimiter.check(getClientKey(req));
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.retryAfterSeconds));
    res.status(429).json({ ok: false, error: 'Too many login attempts. Please wait a moment.' });
    return;
  }
  const email = normalizeEmail(req.body?.email);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!email || !password) {
    res.status(400).json({ ok: false, error: 'Enter both email and password.' });
    return;
  }
  const account = users.find((u) => u.email === email);
  if (!account || !verifyPassword(password, account.passwordHash)) {
    res.status(401).json({ ok: false, error: 'Invalid email or password.' });
    return;
  }
  const { token, payload } = signSessionToken(SESSION_SECRET, { sid: account.id });
  res.json({
    ok: true,
    token,
    expiresAt: payload.exp,
    user: { id: account.id, email: account.email, displayName: account.displayName },
  });
});

// Issues a short-lived signed session token held strictly in browser memory (for paired companion preview)
app.post('/api/auth/session', (req, res) => {
  if (
    !isSameOriginRequest(
      req.headers.origin,
      req.headers.host,
      req.headers['x-forwarded-host'] as string | undefined
    )
  ) {
    res.status(403).json({ ok: false, error: 'Cross-origin session request denied.' });
    return;
  }
  if (req.headers['x-requested-with'] !== 'VeeraClient') {
    res.status(403).json({ ok: false, error: 'Missing required client verification header.' });
    return;
  }
  const rate = authLimiter.check(getClientKey(req));
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.retryAfterSeconds));
    res.status(429).json({ ok: false, error: 'Too many session requests. Please retry shortly.' });
    return;
  }
  const { token, payload } = signSessionToken(SESSION_SECRET);
  res.json({ ok: true, token, expiresAt: payload.exp });
});

app.get('/api/state', requireSession, (_req, res) => {
  res.json(state);
});

app.post('/api/action', requireSession, (req, res) => {
  const rate = actionLimiter.check(getClientKey(req));
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.retryAfterSeconds));
    res.status(429).json({ ok: false, error: 'Rate limit exceeded. Slow down and retry.' });
    return;
  }
  const result = handleAction(req.body || {});
  if (!result.ok) {
    res.status(400).json(result);
    return;
  }
  res.json({ ...result, state });
});

app.post('/api/ai/safety-report', requireSession, async (req, res) => {
  const rate = aiLimiter.check(getClientKey(req));
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.retryAfterSeconds));
    res.status(429).json({ ok: false, error: 'Too many AI requests. Wait a moment and retry.' });
    return;
  }
  const deviceId = String(req.body?.deviceId || state.activeDeviceId);
  const question = typeof req.body?.question === 'string' ? req.body.question : undefined;
  const device = getDevice(deviceId);
  if (!device) {
    res.status(404).json({ ok: false, error: 'Device not found.' });
    return;
  }
  try {
    const briefing = await generateSafetyBriefing(
      device,
      state.geofences,
      state.alerts,
      state.notifications,
      question
    );
    res.json({ ok: true, briefing });
  } catch (err) {
    const e = err as Error & { statusCode?: number; status?: number };
    const status = e.statusCode || (typeof e.status === 'number' && e.status >= 400 && e.status < 600 ? e.status : 502);
    res.status(status).json({
      ok: false,
      error: e.message || 'Unable to generate AI safety briefing right now.',
    });
  }
});

app.post('/api/ai/analyze-message', requireSession, async (req, res) => {
  const rate = aiLimiter.check(getClientKey(req));
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.retryAfterSeconds));
    res.status(429).json({ ok: false, error: 'Too many AI scan requests. Wait a moment and retry.' });
    return;
  }
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  if (!text) {
    res.status(400).json({ ok: false, error: 'Enter a message or URL to scan.' });
    return;
  }
  const deviceId = String(req.body?.deviceId || state.activeDeviceId);
  const device = getDevice(deviceId);
  const childAge = device?.age ?? 11;

  try {
    const analysis = await analyzeMessageRisk(text, childAge);
    res.json({ ok: true, analysis });
  } catch (err) {
    const e = err as Error & { statusCode?: number; status?: number };
    const status = e.statusCode || (typeof e.status === 'number' && e.status >= 400 && e.status < 600 ? e.status : 502);
    res.status(status).json({
      ok: false,
      error: e.message || 'Unable to analyze content right now.',
    });
  }
});

async function start() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: process.env.DISABLE_HMR !== 'true' },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Veera Parental Control & Veera Kids running on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
