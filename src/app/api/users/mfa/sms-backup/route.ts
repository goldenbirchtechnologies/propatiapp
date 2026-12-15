import { communication } from '@/i18n/communication';
import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { hashOtp, hashSensitiveValue, safeCompare } from '@/lib/encryption';
import { sendSecuritySMS } from '@/lib/sms/termii';
import { toSmsFormat } from '@/lib/phone';
import { claimTotpCode } from '@/lib/mfa/server';
import { mfaCodeSchema } from '@/lib/validators';
import { recordSecurityEvent } from '@/lib/mfa/security-events';

const requestSchema = z.object({
  action: z.enum(['send', 'verify', 'disable']),
  purpose: z.enum(['setup', 'challenge']).optional().default('setup'),
  code: z.string().optional(),
});
const CODE_TTL_MS = 10 * 60 * 1000;
const SEND_WINDOW_MS = 15 * 60 * 1000;
const MAX_SENDS = 3;
const RESEND_DELAY_MS = 60 * 1000;
const MAX_CODE_ATTEMPTS = 5;

function response(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store, private' } });
}

function maskPhone(phone: string) {
  const digits = phone.replace(/\D/g, '');
  return `${phone.startsWith('+') ? '+' : ''}${digits.slice(0, Math.max(0, digits.length - 4)).replace(/\d/g, '•')}${digits.slice(-4)}`;
}

export async function POST(request: NextRequest) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  let body: unknown;
  try { body = await request.json(); } catch { body = null; }
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) return response({ success: false, error: 'Choose a valid SMS backup action.' }, 400);

  try {
    const [mfa, account] = await Promise.all([
      prisma.userMfa.findUnique({ where: { userId: user.id } }),
      prisma.user.findUnique({ where: { id: user.id }, select: { phone: true, phoneVerified: true, preferredLanguage: true } }),
    ]);
    if (!mfa?.totpVerified || mfa.status !== 'active') {
      return response({ success: false, error: 'Enable an authenticator app before adding SMS backup.' }, 409);
    }
    if (!account?.phone || !account.phoneVerified) {
      return response({ success: false, error: 'Add and verify a phone number in My Profile before setting up SMS backup.' }, 409);
    }
    const phoneHash = hashSensitiveValue(account.phone);

    if (parsed.data.action === 'send') {
      if (parsed.data.purpose === 'challenge' && (!mfa.smsBackupEnabled || mfa.smsBackupPhoneHash !== phoneHash)) {
        return response({ success: false, error: 'SMS backup is not enabled for the verified phone on this account.' }, 409);
      }
      const windowStart = new Date(Date.now() - SEND_WINDOW_MS);
      const [recentSends, lastSend] = await Promise.all([
        prisma.userSecurityEvent.count({ where: { userId: user.id, eventType: 'phone_backup_code_sent', createdAt: { gte: windowStart } } }),
        prisma.userSecurityEvent.findFirst({ where: { userId: user.id, eventType: 'phone_backup_code_sent' }, orderBy: { createdAt: 'desc' }, select: { createdAt: true } }),
      ]);
      if (recentSends >= MAX_SENDS || (lastSend && Date.now() - lastSend.createdAt.getTime() < RESEND_DELAY_MS)) {
        return response({ success: false, error: 'Wait a minute before requesting another code. You can request up to three codes in 15 minutes.' }, 429);
      }

      const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
      const codeHash = hashOtp(code, user.id);
      const expiresAt = new Date(Date.now() + CODE_TTL_MS);
      const saved = await prisma.userMfa.updateMany({
        where: { userId: user.id, status: 'active', totpVerified: true },
        data: { smsCodeHash: codeHash, smsCodeExpiresAt: expiresAt, smsCodeAttempts: 0, smsCodePurpose: parsed.data.purpose },
      });
      if (saved.count !== 1) return response({ success: false, error: 'SMS backup is not available for this account.' }, 409);

      try {
        await sendSecuritySMS({
          to: toSmsFormat(account.phone),
          message: (await communication(account.preferredLanguage))('notifications.securityOtp', {code}),
        });
      } catch (error) {
        await prisma.userMfa.updateMany({ where: { userId: user.id, smsCodeHash: codeHash }, data: { smsCodeHash: null, smsCodeExpiresAt: null, smsCodeAttempts: 0, smsCodePurpose: null } });
        const unavailable = error instanceof Error && error.message === 'SECURITY_SMS_UNAVAILABLE';
        return response({
          success: false,
          error: unavailable
            ? 'SMS backup is unavailable until the secure SMS service is configured.'
            : 'We could not send the code. Wait a moment and try again.',
        }, unavailable ? 503 : 502);
      }

      await recordSecurityEvent(user.id, request, 'phone_backup_code_sent');
      return response({ success: true, data: { expiresInSeconds: CODE_TTL_MS / 1000, phone: maskPhone(account.phone) } });
    }

    if (parsed.data.action === 'verify') {
      if (mfa.smsCodePurpose !== 'setup') return response({ success: false, error: 'Request a new setup code before enabling SMS backup.' }, 409);
      const codeParsed = mfaCodeSchema.safeParse({ code: parsed.data.code });
      if (!codeParsed.success) return response({ success: false, error: 'Enter the six-digit code we sent.' }, 400);
      if (!mfa.smsCodeHash || !mfa.smsCodeExpiresAt || mfa.smsCodeExpiresAt <= new Date()) {
        return response({ success: false, error: 'That code expired. Request a new one.' }, 400);
      }
      if (mfa.smsCodeAttempts >= MAX_CODE_ATTEMPTS) {
        return response({ success: false, error: 'Too many incorrect codes. Request a new code later.' }, 429);
      }
      if (!safeCompare(hashOtp(codeParsed.data.code, user.id), mfa.smsCodeHash)) {
        await prisma.userMfa.updateMany({ where: { userId: user.id, smsCodeHash: mfa.smsCodeHash, smsCodeAttempts: { lt: MAX_CODE_ATTEMPTS } }, data: { smsCodeAttempts: { increment: 1 } } });
        await recordSecurityEvent(user.id, request, 'phone_backup_verification_failed', 'failed');
        return response({ success: false, error: 'That code is not correct. Check the message and try again.' }, 400);
      }

      const verified = await prisma.userMfa.updateMany({
        where: {
          userId: user.id,
          status: 'active',
          totpVerified: true,
          smsCodeHash: mfa.smsCodeHash,
          smsCodeExpiresAt: { gt: new Date() },
          smsCodeAttempts: { lt: MAX_CODE_ATTEMPTS },
        },
        data: {
          smsBackupEnabled: true,
          smsBackupPhoneHash: phoneHash,
          smsBackupVerifiedAt: new Date(),
          smsCodeHash: null,
          smsCodeExpiresAt: null,
          smsCodeAttempts: 0,
          smsCodePurpose: null,
        },
      });
      if (verified.count !== 1) return response({ success: false, error: 'That code expired or was already used. Request a new one.' }, 409);
      await recordSecurityEvent(user.id, request, 'phone_backup_added');
      return response({ success: true, data: { enabled: true, phone: maskPhone(account.phone) } });
    }

    const codeParsed = mfaCodeSchema.safeParse({ code: parsed.data.code });
    if (!codeParsed.success) return response({ success: false, error: 'Enter your current authenticator code to remove SMS backup.' }, 400);
    const claim = await claimTotpCode(user.id, codeParsed.data.code, 'active');
    if (!claim.ok) {
      const status = claim.reason === 'locked' ? 429 : 400;
      return response({ success: false, error: claim.reason === 'locked' ? 'Too many incorrect codes. Wait 15 minutes and try again.' : 'That authenticator code is invalid or has already been used.' }, status);
    }
    await prisma.userMfa.update({
      where: { userId: user.id },
      data: {
        smsBackupEnabled: false,
        smsBackupPhoneHash: null,
        smsBackupVerifiedAt: null,
        smsCodeHash: null,
        smsCodeExpiresAt: null,
        smsCodeAttempts: 0,
        smsCodePurpose: null,
      },
    });
    await recordSecurityEvent(user.id, request, 'phone_backup_removed');
    return response({ success: true, data: { enabled: false } });
  } catch (error) {
    console.error('SMS backup operation failed:', error);
    return response({ success: false, error: 'SMS backup could not be updated. Try again.' }, 500);
  }
}
