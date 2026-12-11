import crypto from 'crypto';

export const MFA_SESSION_COOKIE = 'propati_mfa_session';
export const TRUSTED_DEVICE_COOKIE = 'propati_trusted_device';
export const MFA_SESSION_TTL_SECONDS = 12 * 60 * 60;
export const TRUSTED_DEVICE_TTL_DAYS = 30;

function signingKey(): Buffer {
  const secret = process.env.MFA_SESSION_SECRET || process.env.ENCRYPTION_KEY;
  if (!secret || secret.length < 32) {
    throw new Error('Set MFA_SESSION_SECRET or ENCRYPTION_KEY to at least 32 characters.');
  }
  return crypto.createHmac('sha256', secret).update('propati:mfa-session:v1').digest();
}

function signature(value: string): string {
  return crypto.createHmac('sha256', signingKey()).update(value).digest('base64url');
}

export function createMfaSessionToken(userId: string, sessionId: string, now = Date.now()): string {
  const expiresAt = Math.floor(now / 1000) + MFA_SESSION_TTL_SECONDS;
  const payload = Buffer.from(`${userId}\n${sessionId}\n${expiresAt}`).toString('base64url');
  return `${payload}.${signature(payload)}`;
}

export function verifyMfaSessionToken(
  token: string | undefined,
  userId: string,
  sessionId: string | null | undefined,
  now = Date.now()
): boolean {
  if (!token || !sessionId) return false;
  const [payload, suppliedSignature, extra] = token.split('.');
  if (!payload || !suppliedSignature || extra) return false;

  const expected = Buffer.from(signature(payload));
  const supplied = Buffer.from(suppliedSignature);
  if (expected.length !== supplied.length || !crypto.timingSafeEqual(expected, supplied)) return false;

  try {
    const decoded = Buffer.from(payload, 'base64url').toString('utf8').split('\n');
    const expiresAt = Number(decoded[2]);
    return decoded[0] === userId && decoded[1] === sessionId && Number.isSafeInteger(expiresAt) && expiresAt > Math.floor(now / 1000);
  } catch {
    return false;
  }
}

export function createTrustedDeviceToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function hashTrustedDeviceToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function isSecureCookie(): boolean {
  return process.env.NODE_ENV === 'production';
}

export function describeUserAgent(userAgent: string | null): string {
  if (!userAgent) return 'Unknown device';
  const browser = /Edg\//.test(userAgent) ? 'Microsoft Edge'
    : /Firefox\//.test(userAgent) ? 'Firefox'
    : /Chrome\//.test(userAgent) ? 'Chrome'
    : /Safari\//.test(userAgent) && !/Chrome\//.test(userAgent) ? 'Safari'
    : 'Browser';
  const os = /Windows NT/.test(userAgent) ? 'Windows'
    : /Mac OS X/.test(userAgent) ? 'macOS'
    : /Android/.test(userAgent) ? 'Android'
    : /iPhone|iPad|iPod/.test(userAgent) ? 'iOS'
    : /Linux/.test(userAgent) ? 'Linux'
    : null;
  return os ? `${browser} on ${os}` : browser;
}
