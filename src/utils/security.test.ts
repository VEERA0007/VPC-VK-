import test from 'node:test';
import assert from 'node:assert/strict';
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
} from './security';

const TEST_SECRET = 'unit-test-hmac-secret-value-at-least-32-chars';

test('session tokens sign and verify within TTL and reject tampering or expiry', () => {
  const now = 1_700_000_000_000;
  const { token, payload } = signSessionToken(TEST_SECRET, {
    sid: 'sess-123',
    ttlMs: 60_000,
    nowMs: now,
  });

  const verified = verifySessionToken(token, TEST_SECRET, now + 30_000);
  assert.ok(verified);
  assert.equal(verified.sid, payload.sid);
  assert.equal(verified.role, 'guardian_client');

  // Expired
  assert.equal(verifySessionToken(token, TEST_SECRET, now + 60_000), null);
  // Wrong secret
  assert.equal(verifySessionToken(token, 'different-secret-key', now + 1000), null);
  // Tampered payload
  const [, sig] = token.split('.');
  const fakePayload = Buffer.from(
    JSON.stringify({ sid: 'admin', role: 'guardian_client', iat: now, exp: now + 999999 }),
    'utf-8'
  ).toString('base64url');
  assert.equal(verifySessionToken(`${fakePayload}.${sig}`, TEST_SECRET, now + 1000), null);
});

test('extractBearerToken parses valid Bearer tokens and rejects malformed headers', () => {
  const { token } = signSessionToken(TEST_SECRET);
  assert.equal(extractBearerToken(`Bearer ${token}`), token);
  assert.equal(extractBearerToken(`Basic ${token}`), null);
  assert.equal(extractBearerToken('Bearer invalidtoken'), null);
  assert.equal(extractBearerToken(undefined), null);
});

test('timingSafeStringEqual matches identical strings and handles mismatched lengths', () => {
  assert.equal(timingSafeStringEqual('482910537', '482910537'), true);
  assert.equal(timingSafeStringEqual('482910537', '482910538'), false);
  assert.equal(timingSafeStringEqual('482910537', '4829'), false);
});

test('isValidImageDataUrl accepts safe image data URLs and blocks scripts or oversized blobs', () => {
  assert.equal(isValidImageDataUrl('data:image/jpeg;base64,/9j/4AAQSkZJRg=='), true);
  assert.equal(isValidImageDataUrl('data:image/png;base64,iVBORw0KGgo='), true);
  assert.equal(isValidImageDataUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(isValidImageDataUrl('javascript:alert(1)'), false);
  assert.equal(isValidImageDataUrl('data:image/png;base64,AAAA', 20), false);
});

test('isSameOriginRequest enforces exact host matching when Origin is present', () => {
  assert.equal(isSameOriginRequest(undefined, 'localhost:3000'), true);
  assert.equal(isSameOriginRequest('http://localhost:3000', 'localhost:3000'), true);
  assert.equal(
    isSameOriginRequest('https://veera.example.com', 'internal:3000', 'veera.example.com'),
    true
  );
  assert.equal(isSameOriginRequest('https://evil.example.com', 'localhost:3000'), false);
  assert.equal(isSameOriginRequest('javascript:alert(1)', 'localhost:3000'), false);
});

test('createSlidingWindowLimiter enforces per-key limits and resets after window', () => {
  const limiter = createSlidingWindowLimiter(2, 10_000);
  const t0 = 1_000_000;

  assert.equal(limiter.check('ip-a', t0).allowed, true);
  assert.equal(limiter.check('ip-a', t0 + 1000).allowed, true);

  const blocked = limiter.check('ip-a', t0 + 2000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds > 0);

  // Separate client bucket stays independent
  assert.equal(limiter.check('ip-b', t0 + 2000).allowed, true);

  // Window slides forward past oldest hit
  assert.equal(limiter.check('ip-a', t0 + 10_001).allowed, true);
});

test('normalizeEmail validates and lowercases email addresses', () => {
  assert.equal(normalizeEmail('  Parent@Example.COM '), 'parent@example.com');
  assert.equal(normalizeEmail('not-an-email'), null);
  assert.equal(normalizeEmail(''), null);
  assert.equal(normalizeEmail(123), null);
});

test('hashPassword and verifyPassword use salted scrypt and reject wrong passwords', () => {
  const hash1 = hashPassword('VeeraSafe#2026');
  const hash2 = hashPassword('VeeraSafe#2026');
  assert.notEqual(hash1, hash2); // unique random salt per hash
  assert.equal(verifyPassword('VeeraSafe#2026', hash1), true);
  assert.equal(verifyPassword('WrongPassword', hash1), false);
  assert.equal(verifyPassword('VeeraSafe#2026', 'malformed'), false);
});

test('isValidAudioChunk accepts bounded base64 PCM chunks and rejects invalid input', () => {
  assert.equal(isValidAudioChunk('AAAA////0000===='), true);
  assert.equal(isValidAudioChunk(''), false);
  assert.equal(isValidAudioChunk('not-valid-base64!@#'), false);
  assert.equal(isValidAudioChunk('AAAA', 2), false);
});
