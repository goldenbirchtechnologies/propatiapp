import { NextRequest, NextResponse } from 'next/server';
import QRCode from 'qrcode';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { buildOtpAuthUri, encryptMfaSecret, generateTotpSecret } from '@/lib/mfa/totp';
import { claimTotpCode } from '@/lib/mfa/server';
import { mfaCodeSchema } from '@/lib/validators';
import { recordSecurityEvent } from '@/lib/mfa/security-events';

const PENDING_SETUP_MINUTES = 15;

export async function POST(request: NextRequest) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  let body: unknown;
  try { body = await request.json(); } catch { body = {}; }
  const parsed = z.object({ replace: z.boolean().optional(), code: z.string().optional() }).safeParse(body);
  if (!parsed.success) return NextResponse.json({ success: false, error: 'Invalid authenticator setup request.' }, { status: 400 });

  try {
    const existing = await prisma.userMfa.findUnique({
      where: { userId: user.id },
      select: { totpVerified: true, status: true },
    });

    const replacing = Boolean(parsed.data.replace);
    if (existing?.totpVerified && existing.status === 'active' && !replacing) {
      return NextResponse.json({ success: false, error: 'MFA is already enabled. Choose Replace authenticator to continue.' }, { status: 409, headers: { 'Cache-Control': 'no-store, private' } });
    }
    if ((!existing?.totpVerified || existing.status !== 'active') && replacing) {
      return NextResponse.json({ success: false, error: 'Enable an authenticator before replacing it.' }, { status: 409, headers: { 'Cache-Control': 'no-store, private' } });
    }

    if (replacing) {
      const currentCode = mfaCodeSchema.safeParse({ code: parsed.data.code });
      if (!currentCode.success) return NextResponse.json({ success: false, error: 'Enter your current six-digit authenticator code first.' }, { status: 400 });
      const claim = await claimTotpCode(user.id, currentCode.data.code, 'active');
      if (!claim.ok) {
        if (claim.reason === 'invalid' || claim.reason === 'replayed') await recordSecurityEvent(user.id, request, 'mfa_challenge_failed', 'failed', { action: 'replace_authenticator' });
        return NextResponse.json({ success: false, error: claim.reason === 'locked' ? 'Too many incorrect codes. Wait 15 minutes and try again.' : 'That current code is invalid or has already been used.' }, { status: claim.reason === 'locked' ? 429 : 400, headers: { 'Cache-Control': 'no-store, private' } });
      }
    }

    const secret = generateTotpSecret();
    const uri = buildOtpAuthUri(secret, user.email, 'PropatiBox');
    const qrCode = await QRCode.toDataURL(uri, { errorCorrectionLevel: 'M', margin: 2, width: 240 });
    const pendingExpiresAt = new Date(Date.now() + PENDING_SETUP_MINUTES * 60 * 1000);

    if (replacing) {
      await prisma.userMfa.update({
        where: { userId: user.id },
        data: {
          replacementSecretEnc: encryptMfaSecret(secret),
          pendingExpiresAt,
          failedAttempts: 0,
          lockedUntil: null,
        },
      });
    } else {
      await prisma.userMfa.upsert({
      where: { userId: user.id },
      create: {
        userId: user.id,
        status: 'pending',
        secretEnc: encryptMfaSecret(secret),
        replacementSecretEnc: null,
        totpVerified: false,
        recoveryCodeHashes: [],
        recoveryCodesGeneratedAt: null,
        pendingExpiresAt,
        lastTotpCounter: null,
        failedAttempts: 0,
        lockedUntil: null,
      },
      update: {
        status: 'pending',
        secretEnc: encryptMfaSecret(secret),
        replacementSecretEnc: null,
        totpVerified: false,
        recoveryCodeHashes: [],
        recoveryCodesGeneratedAt: null,
        enabledAt: null,
        pendingExpiresAt,
        lastTotpCounter: null,
        failedAttempts: 0,
        lockedUntil: null,
      },
      });
    }

    return NextResponse.json({
      success: true,
      data: { qrCode, manualEntryKey: secret, expiresAt: pendingExpiresAt.toISOString(), replacing },
    }, { headers: { 'Cache-Control': 'no-store, private' } });
  } catch (error) {
    console.error('MFA setup failed:', error);
    return NextResponse.json(
      { success: false, error: 'Authenticator setup could not start. Try again.' },
      { status: 500, headers: { 'Cache-Control': 'no-store, private' } }
    );
  }
}
