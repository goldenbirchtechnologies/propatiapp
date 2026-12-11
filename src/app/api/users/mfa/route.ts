import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { mfaCodeSchema } from '@/lib/validators';
import { claimTotpCode } from '@/lib/mfa/server';
import { isTenantMfaRequired, getTenantMfaPolicy } from '@/lib/mfa/policy';
import { recordSecurityEvent } from '@/lib/mfa/security-events';
import { MFA_SESSION_COOKIE, TRUSTED_DEVICE_COOKIE, isSecureCookie } from '@/lib/mfa/session';
import { hashSensitiveValue } from '@/lib/encryption';

function noStore(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store, private' } });
}

function maskPhone(phone: string | null | undefined) {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  return `${phone.startsWith('+') ? '+' : ''}${digits.slice(0, Math.max(0, digits.length - 4)).replace(/\d/g, '•')}${digits.slice(-4)}`;
}

/** GET /api/users/mfa — returns the caller's security status without secrets. */
export async function GET(request: NextRequest) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const now = new Date();
    await prisma.userMfa.deleteMany({
      where: {
        userId: user.id,
        status: 'pending',
        OR: [{ pendingExpiresAt: null }, { pendingExpiresAt: { lte: now } }],
      },
    });

    const [mfa, account] = await Promise.all([
      prisma.userMfa.findUnique({
        where: { userId: user.id },
        select: {
          status: true,
          totpVerified: true,
          enabledAt: true,
          lastUsedAt: true,
          pendingExpiresAt: true,
          replacementSecretEnc: true,
          recoveryCodesGeneratedAt: true,
          recoveryCodeHashes: true,
          smsBackupEnabled: true,
          smsBackupPhoneHash: true,
          smsBackupVerifiedAt: true,
        },
      }),
      prisma.user.findUnique({
        where: { id: user.id },
        select: { emailVerified: true, phoneVerified: true, phone: true },
      }),
    ]);

    const recoveryCodesRemaining = Array.isArray(mfa?.recoveryCodeHashes)
      ? mfa.recoveryCodeHashes.length
      : 0;
    const enrolled = Boolean(mfa?.totpVerified && mfa.status === 'active');
    const smsBackupEnabled = Boolean(
      enrolled && mfa?.smsBackupEnabled && account?.phoneVerified && account.phone
      && mfa.smsBackupPhoneHash === hashSensitiveValue(account.phone)
    );

    return noStore({
      success: true,
      data: {
        enrolled,
        pendingEnrolment: mfa?.status === 'pending' && Boolean(mfa.pendingExpiresAt && mfa.pendingExpiresAt > now),
        pendingReplacement: enrolled && Boolean(mfa?.replacementSecretEnc && mfa.pendingExpiresAt && mfa.pendingExpiresAt > now),
        enabledAt: enrolled ? mfa?.enabledAt ?? null : null,
        lastUsedAt: enrolled ? mfa?.lastUsedAt ?? null : null,
        recoveryCodesRemaining: enrolled ? recoveryCodesRemaining : 0,
        recoveryCodesGeneratedAt: enrolled ? mfa?.recoveryCodesGeneratedAt ?? null : null,
        emailVerified: Boolean(account?.emailVerified),
        phoneVerified: Boolean(account?.phoneVerified),
        profilePhone: maskPhone(account?.phone),
        smsBackupEnabled,
        smsBackupVerifiedAt: smsBackupEnabled ? mfa?.smsBackupVerifiedAt ?? null : null,
        policy: user.role === 'tenant' ? getTenantMfaPolicy() : { required: false, source: 'optional', organisationPoliciesSupported: false },
      },
    });
  } catch (error) {
    console.error('MFA status lookup failed:', error);
    return noStore({ success: false, error: 'Security settings could not be loaded. Try again.' }, 500);
  }
}

/** DELETE /api/users/mfa — disables TOTP only after the current code is verified. */
export async function DELETE(request: NextRequest) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  if (user.role === 'tenant' && isTenantMfaRequired()) {
    return noStore({ success: false, error: 'MFA is required by Propatibox policy and cannot be disabled.' }, 403);
  }

  let body: unknown;
  try { body = await request.json(); } catch { body = null; }
  const parsed = mfaCodeSchema.safeParse(body);
  if (!parsed.success) return noStore({ success: false, error: 'Enter the current six-digit authenticator code.' }, 400);

  try {
    const claim = await claimTotpCode(user.id, parsed.data.code, 'active');
    if (!claim.ok) {
      const status = claim.reason === 'locked' ? 429 : claim.reason === 'inactive' ? 409 : 400;
      const message = claim.reason === 'locked'
        ? 'Too many incorrect codes. Wait 15 minutes and try again.'
        : claim.reason === 'inactive'
          ? 'An authenticator is not enabled for this account.'
          : 'That code is invalid or has already been used.';
      if (claim.reason === 'invalid' || claim.reason === 'replayed') {
        await recordSecurityEvent(user.id, request, 'mfa_challenge_failed', 'failed', { action: 'disable' });
      }
      return noStore({ success: false, error: message }, status);
    }

    await prisma.$transaction([
      prisma.userMfa.deleteMany({ where: { userId: user.id } }),
      prisma.userTrustedDevice.deleteMany({ where: { userId: user.id } }),
    ]);
    await recordSecurityEvent(user.id, request, 'mfa_disabled');

    const response = noStore({ success: true, data: { enrolled: false } });
    for (const name of [MFA_SESSION_COOKIE, TRUSTED_DEVICE_COOKIE]) {
      response.cookies.set(name, '', { httpOnly: true, secure: isSecureCookie(), sameSite: 'strict', path: '/', maxAge: 0 });
    }
    return response;
  } catch (error) {
    console.error('MFA disable failed:', error);
    return noStore({ success: false, error: 'MFA could not be disabled. Try again.' }, 500);
  }
}
