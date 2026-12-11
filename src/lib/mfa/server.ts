import { prisma } from '@/lib/prisma';
import { decryptMfaSecret, verifyTotp, consumeRecoveryCode } from '@/lib/mfa/totp';

export const MFA_MAX_FAILED_ATTEMPTS = 5;
export const MFA_LOCK_MINUTES = 15;

export type TotpClaimResult =
  | { ok: true; counter: number }
  | { ok: false; reason: 'not_found' | 'inactive' | 'expired' | 'locked' | 'invalid' | 'replayed'; lockedUntil?: Date };

async function incrementFailure(userId: string) {
  await prisma.$executeRaw`
    UPDATE user_mfa
    SET failed_attempts = CASE
          WHEN failed_attempts + 1 >= ${MFA_MAX_FAILED_ATTEMPTS} THEN 0
          ELSE failed_attempts + 1
        END,
        locked_until = CASE
          WHEN failed_attempts + 1 >= ${MFA_MAX_FAILED_ATTEMPTS}
            THEN NOW() + (${MFA_LOCK_MINUTES} * INTERVAL '1 minute')
          ELSE locked_until
        END,
        updated_at = NOW()
    WHERE user_id = ${userId}
  `;
}

export async function recordFailedMfaAttempt(userId: string) {
  await incrementFailure(userId);
  const current = await prisma.userMfa.findUnique({
    where: { userId },
    select: { lockedUntil: true },
  });
  return current?.lockedUntil && current.lockedUntil > new Date() ? current.lockedUntil : null;
}

export async function claimTotpCode(
  userId: string,
  code: string,
  mode: 'pending' | 'active'
): Promise<TotpClaimResult> {
  const now = new Date();
  const mfa = await prisma.userMfa.findUnique({ where: { userId } });
  if (!mfa) return { ok: false, reason: 'not_found' };
  if (mfa.lockedUntil && mfa.lockedUntil > now) return { ok: false, reason: 'locked', lockedUntil: mfa.lockedUntil };
  if (mode === 'active' && (!mfa.totpVerified || mfa.status !== 'active')) return { ok: false, reason: 'inactive' };
  if (mode === 'pending' && (mfa.totpVerified || mfa.status !== 'pending' || !mfa.pendingExpiresAt || mfa.pendingExpiresAt <= now)) {
    return { ok: false, reason: 'expired' };
  }

  const counter = verifyTotp(decryptMfaSecret(mfa.secretEnc), code);
  if (counter === null) {
    const lockedUntil = await recordFailedMfaAttempt(userId);
    return lockedUntil ? { ok: false, reason: 'locked', lockedUntil } : { ok: false, reason: 'invalid' };
  }

  const claim = await prisma.userMfa.updateMany({
    where: {
      userId,
      status: mode,
      totpVerified: mode === 'active',
      ...(mode === 'pending' ? { pendingExpiresAt: { gt: now } } : {}),
      AND: [
        { OR: [{ lastTotpCounter: null }, { lastTotpCounter: { lt: BigInt(counter) } }] },
        { OR: [{ lockedUntil: null }, { lockedUntil: { lte: now } }] },
      ],
    },
    data: {
      lastTotpCounter: BigInt(counter),
      lastUsedAt: now,
      failedAttempts: 0,
      lockedUntil: null,
    },
  });

  if (claim.count !== 1) {
    const latest = await prisma.userMfa.findUnique({ where: { userId }, select: { lastTotpCounter: true } });
    if (latest?.lastTotpCounter && latest.lastTotpCounter >= BigInt(counter)) {
      const lockedUntil = await recordFailedMfaAttempt(userId);
      if (lockedUntil) return { ok: false, reason: 'locked', lockedUntil };
    }
    return { ok: false, reason: 'replayed' };
  }
  return { ok: true, counter };
}

export type RecoveryClaimResult =
  | { ok: true; remaining: string[] }
  | { ok: false; reason: 'inactive' | 'empty' | 'invalid' | 'locked' | 'raced'; lockedUntil?: Date };

export async function claimRecoveryCode(userId: string, code: string): Promise<RecoveryClaimResult> {
  const now = new Date();
  const mfa = await prisma.userMfa.findUnique({ where: { userId } });
  if (!mfa?.totpVerified || mfa.status !== 'active') return { ok: false, reason: 'inactive' };
  if (mfa.lockedUntil && mfa.lockedUntil > now) return { ok: false, reason: 'locked', lockedUntil: mfa.lockedUntil };

  const hashes = Array.isArray(mfa.recoveryCodeHashes)
    ? mfa.recoveryCodeHashes.filter((value): value is string => typeof value === 'string')
    : [];
  if (!hashes.length) return { ok: false, reason: 'empty' };

  const remaining = await consumeRecoveryCode(hashes, code);
  if (!remaining) {
    const lockedUntil = await recordFailedMfaAttempt(userId);
    return lockedUntil ? { ok: false, reason: 'locked', lockedUntil } : { ok: false, reason: 'invalid' };
  }

  const claimed = await prisma.userMfa.updateMany({
    where: {
      userId,
      status: 'active',
      totpVerified: true,
      recoveryCodeHashes: { equals: hashes },
      AND: [{ OR: [{ lockedUntil: null }, { lockedUntil: { lte: now } }] }],
    },
    data: {
      recoveryCodeHashes: remaining,
      lastUsedAt: now,
      failedAttempts: 0,
      lockedUntil: null,
    },
  });

  if (claimed.count !== 1) return { ok: false, reason: 'raced' };
  return { ok: true, remaining };
}
