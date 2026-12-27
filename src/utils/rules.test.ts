import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyNotificationRisk,
  evaluateAppBlockReason,
  formatMinutes,
  formatPairingCode,
  isScheduleActiveAt,
  isValidPairingCode,
  normalizePairingCode,
  sanitizeDomain,
} from './rules';
import type { InstalledApp, ScreenTimeSchedule } from '../types/veera';

const baseApp: InstalledApp = {
  id: 'tiktok',
  name: 'TikTok',
  packageName: 'com.zhiliaoapp.musically',
  category: 'Social',
  color: '#0F172A',
  bgTint: '#E2E8F0',
  initials: 'TT',
  usedMinutesToday: 20,
  dailyLimitMinutes: 30,
  blocked: false,
  alwaysAllowed: false,
  lastOpened: new Date().toISOString(),
  ageRating: '13+',
};

const bedtimeSchedule: ScreenTimeSchedule = {
  id: 'bed',
  name: 'Bedtime Downtime',
  type: 'downtime',
  startTime: '21:00',
  endTime: '07:00',
  days: [0, 1, 2, 3, 4, 5, 6],
  enabled: true,
  allowedAppIds: ['messages'],
};

test('isScheduleActiveAt handles overnight windows accurately', () => {
  const lateNight = new Date('2026-12-25T22:30:00');
  const earlyMorning = new Date('2026-12-26T06:15:00');
  const noon = new Date('2026-12-25T12:00:00');

  assert.equal(isScheduleActiveAt(bedtimeSchedule, lateNight), true);
  assert.equal(isScheduleActiveAt(bedtimeSchedule, earlyMorning), true);
  assert.equal(isScheduleActiveAt(bedtimeSchedule, noon), false);
});

test('evaluateAppBlockReason respects lock, block, alwaysAllowed, and daily limit precedence', () => {
  const noon = new Date('2026-12-25T12:00:00');
  const baseDevice = {
    isLocked: false,
    pausedUntil: null,
    dailyScreenLimitMinutes: 180,
    totalUsedMinutesToday: 60,
    schedules: [bedtimeSchedule],
  };

  // Normal allowed
  assert.equal(evaluateAppBlockReason(baseDevice, baseApp, noon).type, 'none');

  // Explicitly blocked
  assert.equal(
    evaluateAppBlockReason(baseDevice, { ...baseApp, blocked: true }, noon).type,
    'app_blocked'
  );

  // Device locked blocks normal app but allows alwaysAllowed
  assert.equal(
    evaluateAppBlockReason({ ...baseDevice, isLocked: true }, baseApp, noon).type,
    'device_locked'
  );
  assert.equal(
    evaluateAppBlockReason(
      { ...baseDevice, isLocked: true },
      { ...baseApp, alwaysAllowed: true },
      noon
    ).type,
    'none'
  );

  // App daily limit reached
  assert.equal(
    evaluateAppBlockReason(baseDevice, { ...baseApp, usedMinutesToday: 30 }, noon).type,
    'app_limit_reached'
  );

  // Bedtime schedule active
  const bedtime = new Date('2026-12-25T21:45:00');
  assert.equal(
    evaluateAppBlockReason(baseDevice, baseApp, bedtime).type,
    'schedule'
  );
});

test('pairing code normalization, formatting, and validation work', () => {
  assert.equal(normalizePairingCode('482-917-365'), '482917365');
  assert.equal(formatPairingCode('482917365'), '482 917 365');
  assert.equal(isValidPairingCode('482 917 365'), true);
  assert.equal(isValidPairingCode('12345'), false);
});

test('sanitizeDomain cleans URLs and rejects invalid inputs', () => {
  assert.equal(sanitizeDomain('https://www.Example.com/page'), 'example.com');
  assert.equal(sanitizeDomain('not a domain'), null);
});

test('formatMinutes displays readable durations', () => {
  assert.equal(formatMinutes(0), '0m');
  assert.equal(formatMinutes(45), '45m');
  assert.equal(formatMinutes(120), '2h');
  assert.equal(formatMinutes(135), '2h 15m');
});

test('classifyNotificationRisk flags risky patterns and clears normal messages', () => {
  const safe = classifyNotificationRisk('Messages', 'Mom', 'Dinner is ready at 6:30 PM');
  assert.equal(safe.flagged, false);

  const phishing = classifyNotificationRisk('Discord', 'UnknownUser', 'Claim free robux with your password');
  assert.equal(phishing.flagged, true);
  assert.ok(phishing.flagReason);

  const secrecy = classifyNotificationRisk('Chat', 'Stranger', 'Keep this secret and don\'t tell your parents');
  assert.equal(secrecy.flagged, true);
});
