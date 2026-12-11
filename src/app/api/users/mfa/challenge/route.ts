import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { hashOtp, hashSensitiveValue, safeCompare } from '@/lib/encryption';
import { claimRecoveryCode, claimTotpCode } from '@/lib/mfa/server';
import { addMfaSessionProof } from '@/lib/mfa/cookies';
import { createTrustedDeviceToken, describeUserAgent, hashTrustedDeviceToken, isSecureCookie, TRUSTED_DEVICE_COOKIE, TRUSTED_DEVICE_TTL_DAYS } from '@/lib/mfa/session';
import { recordSecurityEvent } from '@/lib/mfa/security-events';

const challengeSchema = z.object({
  method: z.enum(['totp', 'recovery', 'sms']),
  code: z.string().trim().min(1).max(32),
  rememberDevice: z.boolean().optional().default(false),
  deviceName: z.string().trim().max(120).optional(),
});
const MAX_SMS_ATTEMPTS = 5;

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store, private' } });
}

export async function POST(request: NextRequest) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  let body: unknown;
  try { body = await request.json(); } catch { body = null; }
  const parsed = challengeSchema.safeParse(body);
  if (!parsed.success) return json({ success: false, error: 'Enter a valid verification code.' }, 400);

  try {
    const mfa = await prisma.userMfa.findUnique({ where: { userId: user.id } });
    if (!mfa?.totpVerified || mfa.status !== 'active') {
      return json({ success: false, error: 'Multi-factor authentication is not configured yet.' }, 409);
    }

    let verified = false;
    if (parsed.data.method === 'totp') {
      const result = await claimTotpCode(user.id, parsed.data.code, 'active');
      if (!result.ok) {
        if (result.reason === 'invalid' || result.reason === 'replayed') {
          await recordSecurityEvent(user.id, request, 'mfa_challenge_failed', 'failed', { method: 'totp' });
        }
        return json({
          success: false,
          error: result.reason === 'locked'
            ? 'Too many incorrect codes. Wait 15 minutes and try again.'
            : 'That code is invalid or has already been used.',
        }, result.reason === 'locked' ? 429 : 400);
      }
      verified = true;
    }

    if (parsed.data.method === 'recovery') {
      const result = await claimRecoveryCode(user.id, parsed.data.code);
      if (!result.ok) {
        if (result.reason === 'invalid' || result.reason === 'raced') {
          await recordSecurityEvent(user.id, request, 'mfa_challenge_failed', 'failed', { method: 'recovery' });
        }
        return json({
          success: false,
          error: result.reason === 'empty'
            ? 'No recovery codes remain. Contact support to start account recovery.'
            : result.reason === 'locked'
              ? 'Too many incorrect codes. Wait 15 minutes and try again.'
              : 'That recovery code is invalid or has already been used.',
        }, result.reason === 'locked' ? 429 : 400);
      }
      verified = true;
      await recordSecurityEvent(user.id, request, 'recovery_code_used');
    }

    if (parsed.data.method === 'sms') {
      const account = await prisma.user.findUnique({ where: { id: user.id }, select: { phone: true, phoneVerified: true } });
      const phoneHash = account?.phone ? hashSensitiveValue(account.phone) : null;
      if (!account?.phone || !account.phoneVerified || !mfa.smsBackupEnabled || !phoneHash || phoneHash !== mfa.smsBackupPhoneHash) {
        return json({ success: false, error: 'SMS backup is not available for the verified phone on this account.' }, 409);
      }
      if (mfa.smsCodePurpose !== 'challenge' || !mfa.smsCodeHash || !mfa.smsCodeExpiresAt || mfa.smsCodeExpiresAt <= new Date()) {
        return json({ success: false, error: 'That text message code expired. Request a new one.' }, 400);
      }
      if (mfa.smsCodeAttempts >= MAX_SMS_ATTEMPTS) {
        return json({ success: false, error: 'Too many incorrect codes. Request a new code later.' }, 429);
      }
      if (!safeCompare(hashOtp(parsed.data.code, user.id), mfa.smsCodeHash)) {
        await prisma.userMfa.updateMany({ where: { userId: user.id, smsCodeHash: mfa.smsCodeHash, smsCodeAttempts: { lt: MAX_SMS_ATTEMPTS } }, data: { smsCodeAttempts: { increment: 1 } } });
        await recordSecurityEvent(user.id, request, 'mfa_challenge_failed', 'failed', { method: 'sms' });
        return json({ success: false, error: 'That text message code is not correct. Try again.' }, 400);
      }
      const consumed = await prisma.userMfa.updateMany({
        where: {
          userId: user.id,
          status: 'active',
          totpVerified: true,
          smsBackupEnabled: true,
          smsBackupPhoneHash: phoneHash,
          smsCodeHash: mfa.smsCodeHash,
          smsCodeExpiresAt: { gt: new Date() },
          smsCodeAttempts: { lt: MAX_SMS_ATTEMPTS },
        },
        data: { smsCodeHash: null, smsCodeExpiresAt: null, smsCodeAttempts: 0, smsCodePurpose: null, lastUsedAt: new Date() },
      });
      if (consumed.count !== 1) return json({ success: false, error: 'That text message code expired or was already used.' }, 409);
      verified = true;
    }

    if (!verified) return json({ success: false, error: 'Verification could not be completed.' }, 400);

    const response = json({ success: true, data: { verified: true } });
    const hasSessionProof = await addMfaSessionProof(response, user.clerkId);
    if (!hasSessionProof) return json({ success: false, error: 'The sign-in session could not be verified. Sign in again and retry.' }, 401);

    if (parsed.data.rememberDevice) {
      const token = createTrustedDeviceToken();
      const userAgent = request.headers.get('user-agent')?.slice(0, 500) ?? null;
      const name = parsed.data.deviceName?.slice(0, 120) || describeUserAgent(userAgent);
      const expiresAt = new Date(Date.now() + TRUSTED_DEVICE_TTL_DAYS * 24 * 60 * 60 * 1000);
      await prisma.userTrustedDevice.create({
        data: {
          userId: user.id,
          name,
          tokenHash: hashTrustedDeviceToken(token),
          userAgent,
          expiresAt,
        },
      });
      response.cookies.set(TRUSTED_DEVICE_COOKIE, token, {
        httpOnly: true,
        secure: isSecureCookie(),
        sameSite: 'strict',
        path: '/',
        maxAge: TRUSTED_DEVICE_TTL_DAYS * 24 * 60 * 60,
      });
      await recordSecurityEvent(user.id, request, 'trusted_device_added');
    }

    await recordSecurityEvent(user.id, request, 'mfa_challenge_passed', 'success', { method: parsed.data.method });
    return response;
  } catch (error) {
    console.error('MFA challenge failed:', error);
    return json({ success: false, error: 'Verification could not be completed. Try again.' }, 500);
  }
}
