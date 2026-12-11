import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { decryptMfaSecret, generateRecoveryCodes, verifyTotp } from '@/lib/mfa/totp';
import { claimTotpCode, recordFailedMfaAttempt } from '@/lib/mfa/server';
import { addMfaSessionProof } from '@/lib/mfa/cookies';
import { mfaCodeSchema } from '@/lib/validators';
import { recordSecurityEvent } from '@/lib/mfa/security-events';

const verifySchema = z.object({ code: z.string(), replacement: z.boolean().optional() });

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store, private' } });
}

export async function POST(request: NextRequest) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  let body: unknown;
  try { body = await request.json(); } catch { body = null; }
  const parsed = verifySchema.safeParse(body);
  const code = parsed.success ? mfaCodeSchema.safeParse({ code: parsed.data.code }) : null;
  if (!parsed.success || !code?.success) return json({ success: false, error: 'Enter the six-digit code from your authenticator app.' }, 400);

  try {
    const replacing = Boolean(parsed.data.replacement);
    if (replacing) {
      const mfa = await prisma.userMfa.findUnique({
        where: { userId: user.id },
        select: { status: true, totpVerified: true, replacementSecretEnc: true, pendingExpiresAt: true, lockedUntil: true },
      });
      const now = new Date();
      if (!mfa?.totpVerified || mfa.status !== 'active' || !mfa.replacementSecretEnc || !mfa.pendingExpiresAt || mfa.pendingExpiresAt <= now) {
        return json({ success: false, error: 'Authenticator replacement expired. Start the replacement flow again.' }, 409);
      }
      if (mfa.lockedUntil && mfa.lockedUntil > now) return json({ success: false, error: 'Too many incorrect codes. Wait 15 minutes and try again.' }, 429);

      const counter = verifyTotp(decryptMfaSecret(mfa.replacementSecretEnc), code.data.code);
      if (counter === null) {
        const lockedUntil = await recordFailedMfaAttempt(user.id);
        await recordSecurityEvent(user.id, request, 'mfa_challenge_failed', 'failed', { action: 'replace_authenticator' });
        return json({ success: false, error: lockedUntil ? 'Too many incorrect codes. Wait 15 minutes and try again.' : 'That code is invalid. Check the new authenticator and try again.' }, lockedUntil ? 429 : 400);
      }

      const { plaintext, hashes } = await generateRecoveryCodes();
      const replaced = await prisma.userMfa.updateMany({
        where: {
          userId: user.id,
          status: 'active',
          totpVerified: true,
          replacementSecretEnc: mfa.replacementSecretEnc,
          pendingExpiresAt: { gt: now },
        },
        data: {
          secretEnc: mfa.replacementSecretEnc,
          replacementSecretEnc: null,
          pendingExpiresAt: null,
          lastTotpCounter: BigInt(counter),
          lastUsedAt: now,
          enabledAt: now,
          recoveryCodeHashes: hashes,
          recoveryCodesGeneratedAt: now,
          failedAttempts: 0,
          lockedUntil: null,
        },
      });
      if (replaced.count !== 1) return json({ success: false, error: 'Authenticator replacement expired. Start again.' }, 409);

      await recordSecurityEvent(user.id, request, 'authenticator_replaced');
      const response = json({ success: true, data: { enrolled: true, recoveryCodes: plaintext, replaced: true } });
      await addMfaSessionProof(response, user.clerkId);
      return response;
    }

    const claim = await claimTotpCode(user.id, code.data.code, 'pending');
    if (!claim.ok) {
      const status = claim.reason === 'locked' ? 429 : claim.reason === 'not_found' ? 404 : 400;
      const message = claim.reason === 'locked'
        ? 'Too many incorrect codes. Wait 15 minutes and try again.'
        : claim.reason === 'expired'
          ? 'This setup expired. Start again to get a fresh QR code.'
          : claim.reason === 'not_found'
            ? 'Start authenticator setup first.'
            : 'That code is invalid or has already been used. Check your authenticator app and try again.';
      if (claim.reason === 'invalid' || claim.reason === 'replayed') {
        await recordSecurityEvent(user.id, request, 'mfa_challenge_failed', 'failed', { action: 'enrolment' });
      }
      return json({ success: false, error: message }, status);
    }

    const { plaintext, hashes } = await generateRecoveryCodes();
    const now = new Date();
    const activation = await prisma.userMfa.updateMany({
      where: {
        userId: user.id,
        status: 'pending',
        totpVerified: false,
        pendingExpiresAt: { gt: now },
        lastTotpCounter: BigInt(claim.counter),
      },
      data: {
        status: 'active',
        totpVerified: true,
        enabledAt: now,
        recoveryCodeHashes: hashes,
        recoveryCodesGeneratedAt: now,
        pendingExpiresAt: null,
        failedAttempts: 0,
        lockedUntil: null,
      },
    });

    if (activation.count !== 1) return json({ success: false, error: 'Authenticator setup expired or changed. Start again.' }, 409);

    await recordSecurityEvent(user.id, request, 'mfa_enabled');
    const response = json({ success: true, data: { enrolled: true, recoveryCodes: plaintext } });
    await addMfaSessionProof(response, user.clerkId);
    return response;
  } catch (error) {
    console.error('MFA verification failed:', error);
    return json({ success: false, error: 'The code could not be verified. Try again.' }, 500);
  }
}
