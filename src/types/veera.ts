export type AppMode = 'dual' | 'parent' | 'kids';

export type ParentNavTab = 'device' | 'location' | 'family' | 'my';

export type ParentTab =
  | 'overview'
  | 'monitor'
  | 'location'
  | 'apps'
  | 'screentime'
  | 'web'
  | 'alerts'
  | 'chat'
  | 'ai'
  | 'calls_sms'
  | 'browsing_history'
  | 'snapshots'
  | 'driving'
  | 'sos_settings'
  | 'permissions'
  | 'family'
  | 'my';

export type AppCategory =
  | 'Social'
  | 'Video'
  | 'Gaming'
  | 'Education'
  | 'Communication'
  | 'Utilities'
  | 'Music'
  | 'Browser';

export interface InstalledApp {
  id: string;
  name: string;
  packageName: string;
  category: AppCategory;
  color: string;
  bgTint: string;
  initials: string;
  usedMinutesToday: number;
  dailyLimitMinutes: number; // 0 means unlimited
  blocked: boolean;
  alwaysAllowed: boolean;
  lastOpened: string;
  ageRating: string;
  pendingApproval?: boolean;
}

export interface GeoPoint {
  lat: number;
  lng: number;
  address: string;
  timestamp: string;
  speedKmh?: number;
}

export interface GeofenceZone {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  radiusMeters: number;
  color: string;
  notifyEnter: boolean;
  notifyExit: boolean;
}

export interface ScreenTimeSchedule {
  id: string;
  name: string;
  type: 'downtime' | 'school' | 'custom';
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  days: number[]; // 0=Sun..6=Sat
  enabled: boolean;
  allowedAppIds: string[];
}

export interface WebFilterCategory {
  id: string;
  name: string;
  description: string;
  blocked: boolean;
  blockedCountToday: number;
}

export interface MirroredNotification {
  id: string;
  deviceId: string;
  appId: string;
  appName: string;
  sender: string;
  preview: string;
  timestamp: string;
  flagged: boolean;
  flagReason?: string;
  read: boolean;
}

export type AlertSeverity = 'info' | 'warning' | 'critical';

export type AlertKind =
  | 'geofence'
  | 'sos'
  | 'app_block'
  | 'time_request'
  | 'battery'
  | 'new_app'
  | 'web_filter'
  | 'system';

export interface SafetyAlert {
  id: string;
  deviceId: string;
  deviceName: string;
  kind: AlertKind;
  severity: AlertSeverity;
  title: string;
  detail: string;
  timestamp: string;
  acknowledged: boolean;
  requestPayload?: {
    appId: string;
    appName: string;
    requestedMinutes: number;
    status: 'pending' | 'approved' | 'denied';
  };
}

export interface ChatMessage {
  id: string;
  deviceId: string;
  sender: 'parent' | 'kid';
  senderName: string;
  text: string;
  timestamp: string;
  preset?: boolean;
}

export interface HourlyUsagePoint {
  hour: string;
  minutes: number;
  limit: number;
}

export interface MonitoringSession {
  screenMirrorActive: boolean;
  screenMirrorMode: 'canvas' | 'display';
  cameraActive: boolean;
  cameraFacing: 'front' | 'rear';
  audioActive: boolean;
  ringing: boolean;
  lastFrameAt: string | null;
  lastFrameDataUrl: string | null;
  activeAppId: string | null;
  activeRoute: 'home' | 'app' | 'chat' | 'permissions' | 'sos';
}

export interface DrivingDetectionSettings {
  enabled: boolean;
  speedLimitKmh: number;
  alertHardBraking: boolean;
}

export interface SosSettings {
  autoRecordAudio: boolean;
  ringOnSos: boolean;
  emergencyContacts: string[];
}

export interface ChildDeviceFeatures {
  socialContentDetection: boolean;
  inappropriateImageDetection: boolean;
  augmentedSupervisionMode: boolean;
  drivingDetection: DrivingDetectionSettings;
  sosSettings: SosSettings;
}

export interface CapturedSnapshot {
  id: string;
  kind: 'screen' | 'camera';
  caption: string;
  dataUrl?: string;
  timestamp: string;
}

export interface CallSmsLogEntry {
  id: string;
  kind: 'call' | 'sms';
  contact: string;
  summary: string;
  direction: 'in' | 'out' | 'missed';
  timestamp: string;
  flagged: boolean;
}

export interface BrowsingHistoryEntry {
  id: string;
  domain: string;
  title: string;
  timestamp: string;
  blocked: boolean;
}

export interface FamilySettings {
  emailDigestEnabled: boolean;
  emailDigestFrequency: 'daily' | 'weekly';
  adminCode: string;
  appVersion: string;
}

export interface ChildDevice {
  id: string;
  name: string;
  childName: string;
  age: number;
  model: string;
  osVersion: string;
  avatarUrl: string;
  isPaired: boolean;
  online: boolean;
  battery: number;
  charging: boolean;
  network: 'Wi-Fi' | '5G' | 'LTE';
  signalStrength: number; // 1-4
  ringerMode: 'sound' | 'vibrate' | 'silent';
  isLocked: boolean;
  pausedUntil: string | null; // ISO timestamp
  dailyScreenLimitMinutes: number;
  totalUsedMinutesToday: number;
  lastSeen: string;
  location: GeoPoint;
  locationHistory: GeoPoint[];
  currentZoneIds: string[];
  apps: InstalledApp[];
  hourlyUsage: HourlyUsagePoint[];
  schedules: ScreenTimeSchedule[];
  webCategories: WebFilterCategory[];
  blockedDomains: string[];
  allowedDomains: string[];
  monitoring: MonitoringSession;
  permissions: {
    screenCapture: boolean;
    locationTracking: boolean;
    appUsageAccess: boolean;
    notificationMirror: boolean;
    cameraAccess: boolean;
    micAccess: boolean;
  };
  guardianConsentAccepted: boolean;
  features?: ChildDeviceFeatures;
  snapshots?: CapturedSnapshot[];
  callsAndSms?: CallSmsLogEntry[];
  browsingHistory?: BrowsingHistoryEntry[];
}

export interface FamilyState {
  familyId: string;
  parentName: string;
  parentAvatarUrl: string;
  pairingCode: string;
  pairingCodeExpiresAt: string;
  activeDeviceId: string;
  devices: ChildDevice[];
  geofences: GeofenceZone[];
  alerts: SafetyAlert[];
  notifications: MirroredNotification[];
  chatMessages: ChatMessage[];
  settings?: FamilySettings;
  updatedAt: string;
}

export interface LocationPreset {
  id: string;
  label: string;
  address: string;
  lat: number;
  lng: number;
  zoneHint: string;
}

export type BlockReason =
  | { type: 'none' }
  | { type: 'device_locked' }
  | { type: 'paused'; until: string }
  | { type: 'schedule'; scheduleName: string }
  | { type: 'app_blocked' }
  | { type: 'app_limit_reached'; limitMinutes: number }
  | { type: 'daily_limit_reached'; limitMinutes: number };

export interface WsServerMessage {
  type:
    | 'state:sync'
    | 'screen:frame'
    | 'camera:frame'
    | 'audio:chunk'
    | 'webrtc:signal'
    | 'ring:pulse'
    | 'sos:alert'
    | 'toast';
  payload: unknown;
}
