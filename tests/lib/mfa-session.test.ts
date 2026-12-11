import { afterEach, describe, expect, it } from 'vitest';
import {
  createMfaSessionToken,
  MFA_SESSION_TTL_SECONDS,
  verifyMfaSessionToken,
} from '@/lib/mfa/session';

const originalSecret = process.env.MFA_SESSION_SECRET;

afterEach(() => {
  if (originalSecret === undefined) delete process.env.MFA_SESSION_SECRET;
  else process.env.MFA_SESSION_SECRET = originalSecret;
});

describe('MFA session proofs', () => {
  it('binds a valid proof to one account and Clerk session', () => {
    process.env.MFA_SESSION_SECRET = 'test-only-secret-with-at-least-32-characters';
    const token = createMfaSessionToken('user_1', 'sess_1', 1_800_000_000_000);

    expect(verifyMfaSessionToken(token, 'user_1', 'sess_1', 1_800_000_000_100)).toBe(true);
    expect(verifyMfaSessionToken(token, 'user_2', 'sess_1', 1_800_000_000_100)).toBe(false);
    expect(verifyMfaSessionToken(token, 'user_1', 'sess_2', 1_800_000_000_100)).toBe(false);
  });

  it('rejects tampered, expired and missing proofs', () => {
    process.env.MFA_SESSION_SECRET = 'test-only-secret-with-at-least-32-characters';
    const now = 1_800_000_000_000;
    const token = createMfaSessionToken('user_1', 'sess_1', now);
    const [payload, signature] = token.split('.');
    const tampered = `${payload}.${signature[0] === 'a' ? 'b' : 'a'}${signature.slice(1)}`;

    expect(verifyMfaSessionToken(tampered, 'user_1', 'sess_1', now)).toBe(false);
    expect(verifyMfaSessionToken(token, 'user_1', 'sess_1', now + MFA_SESSION_TTL_SECONDS * 1000 + 1000)).toBe(false);
    expect(verifyMfaSessionToken(undefined, 'user_1', 'sess_1', now)).toBe(false);
    expect(verifyMfaSessionToken(token, 'user_1', null, now)).toBe(false);
  });

  it('fails closed when the signing key is missing or too short', () => {
    process.env.MFA_SESSION_SECRET = 'short';
    expect(() => createMfaSessionToken('user_1', 'sess_1')).toThrow(/at least 32 characters/);
  });
});
