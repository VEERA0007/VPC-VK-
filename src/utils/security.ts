import crypto from 'node:crypto';

export interface SessionTokenPayload {
  sid: string;
  role: 'guardian_client';
  iat: number;
  exp: number;
}

const DEFAULT_TOKEN_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const IMAGE_DATA_URL_REGEX = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/;

export function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf-8');
  const bufB = Buffer.from(b, 'utf-8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export function signSessionToken(
  secret: string,
  options?: { sid?: string; role?: 'guardian_client'; ttlMs?: number; nowMs?: number }
): { token: string; payload: SessionTokenPayload } {
  const nowMs = options?.nowMs ?? Date.now();
  const ttlMs = options?.ttlMs ?? DEFAULT_TOKEN_TTL_MS;
  const payload: SessionTokenPayload = {
    sid: options?.sid ?? crypto.randomUUID(),
    role: options?.role ?? 'guardian_client',
    iat: nowMs,
    exp: nowMs + ttlMs,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return {
    token: `${encoded}.${sig}`,
    payload,
  };
}

export function verifySessionToken(
  token: string | undefined | null,
  secret: string,
  nowMs: number = Date.now()
): SessionTokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  if (!timingSafeStringEqual(sig, expectedSig)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as SessionTokenPayload;
    if (
      !parsed ||
      typeof parsed.sid !== 'string' ||
      parsed.role !== 'guardian_client' ||
      typeof parsed.exp !== 'number' ||
      typeof parsed.iat !== 'number'
    ) {
      return null;
    }
    if (nowMs >= parsed.exp || parsed.iat > nowMs + 60_000) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function extractBearerToken(authHeader: string | undefined): string | null {
  if (!authHeader || typeof authHeader !== 'string') return null;
  const match = authHeader.match(/^Bearer\s+([A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+)$/);
  return match ? match[1] : null;
}

export function isValidImageDataUrl(value: unknown, maxLength = 400_000): value is string {
  if (typeof value !== 'string') return false;
  if (value.length === 0 || value.length > maxLength) return false;
  return IMAGE_DATA_URL_REGEX.test(value);
}

export function isSameOriginRequest(
  originHeader: string | undefined,
  hostHeader: string | undefined,
  forwardedHostHeader?: string | undefined
): boolean {
  if (!originHeader) {
    // Non-browser clients or same-origin requests omitting Origin are handled by header/token checks.
    return true;
  }
  const targetHostRaw = (forwardedHostHeader || hostHeader || '').split(',')[0].trim().toLowerCase();
  if (!targetHostRaw) return false;

  try {
    const originUrl = new URL(originHeader);
    if (originUrl.protocol !== 'https:' && originUrl.protocol !== 'http:') {
      return false;
    }
    return originUrl.host.toLowerCase() === targetHostRaw;
  } catch {
    return false;
  }
}

export function createSlidingWindowLimiter(maxRequests: number, windowMs: number) {
  const buckets = new Map<string, number[]>();

  return {
    check(key: string, nowMs: number = Date.now()): { allowed: boolean; retryAfterSeconds: number } {
      const cutoff = nowMs - windowMs;
      const existing = buckets.get(key) ?? [];
      const active = existing.filter((ts) => ts > cutoff);

      if (active.length >= maxRequests) {
        const oldest = active[0];
        const retryAfterMs = Math.max(1000, oldest + windowMs - nowMs);
        buckets.set(key, active);
        return { allowed: false, retryAfterSeconds: Math.ceil(retryAfterMs / 1000) };
      }

      active.push(nowMs);
      buckets.set(key, active);

      // Periodic lightweight pruning to avoid unbounded memory growth
      if (buckets.size > 500) {
        for (const [k, list] of buckets.entries()) {
          const fresh = list.filter((ts) => ts > cutoff);
          if (fresh.length === 0) buckets.delete(k);
          else buckets.set(k, fresh);
        }
      }

      return { allowed: true, retryAfterSeconds: 0 };
    },
    reset(): void {
      buckets.clear();
    },
  };
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().toLowerCase();
  if (!trimmed || trimmed.length > 160 || !EMAIL_REGEX.test(trimmed)) return null;
  return trimmed;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

const BASE64_CHUNK_REGEX = /^[A-Za-z0-9+/=]+$/;

export function isValidAudioChunk(value: unknown, maxLength = 120_000): value is string {
  if (typeof value !== 'string') return false;
  if (value.length === 0 || value.length > maxLength) return false;
  return BASE64_CHUNK_REGEX.test(value);
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (typeof password !== 'string' || typeof storedHash !== 'string') return false;
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex || keyHex.length !== 128) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const stored = Buffer.from(keyHex, 'hex');
    if (derived.length !== stored.length) return false;
    return crypto.timingSafeEqual(derived, stored);
  } catch {
    return false;
  }
}
