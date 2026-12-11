import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { generateRecoveryCodes } from '@/lib/mfa/totp';
import { claimTotpCode } from '@/lib/mfa/server';
import { mfaCodeSchema } from '@/lib/validators';
import { recordSecurityEvent } from '@/lib/mfa/security-events';

export async function POST(request: NextRequest) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  let body: unknown;
  try { body = await request.json(); } catch { body = null; }
  const parsed = mfaCodeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: 'Enter the current six-digit authenticator code.' }, { status: 400 });
  }

  try {
    const { plaintext, hashes } = await generateRecoveryCodes();
    const claim = await claimTotpCode(user.id, parsed.data.code, 'active');
    if (!claim.ok) {
      const status = claim.reason === 'locked' ? 429 : claim.reason === 'inactive' ? 400 : 400;
      const message = claim.reason === 'locked'
        ? 'Too many incorrect codes. Wait 15 minutes and try again.'
        : claim.reason === 'inactive'
          ? 'Recovery codes are available after you enable MFA.'
          : 'That code is invalid or has already been used.';
      if (claim.reason === 'invalid' || claim.reason === 'replayed') {
        await recordSecurityEvent(user.id, request, 'mfa_challenge_failed', 'failed', { action: 'recovery_codes' });
      }
      return NextResponse.json({ success: false, error: message }, {
        status,
        headers: { 'Cache-Control': 'no-store, private' },
      });
    }

    const replaced = await prisma.userMfa.updateMany({
      where: {
        userId: user.id,
        status: 'active',
        totpVerified: true,
        lastTotpCounter: BigInt(claim.counter),
      },
      data: { recoveryCodeHashes: hashes, recoveryCodesGeneratedAt: new Date() },
    });

    if (replaced.count !== 1) {
      return NextResponse.json({ success: false, error: 'Codes could not be replaced. Verify your current code and try again.' }, {
        status: 409,
        headers: { 'Cache-Control': 'no-store, private' },
      });
    }

    await recordSecurityEvent(user.id, request, 'recovery_codes_regenerated');
    return NextResponse.json({ success: true, data: { recoveryCodes: plaintext } }, {
      headers: { 'Cache-Control': 'no-store, private' },
    });
  } catch (error) {
    console.error('Recovery code regeneration failed:', error);
    return NextResponse.json({ success: false, error: 'Recovery codes could not be generated. Try again.' }, {
      status: 500,
      headers: { 'Cache-Control': 'no-store, private' },
    });
  }
}
