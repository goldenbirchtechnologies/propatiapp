import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { hasVerifiedCredential } from '@/lib/credential-broker';
import { KycStatus } from '@prisma/client';

export const runtime = 'nodejs';

const allowedWidgetTypes = new Set(['verification', 'identification', 'liveness', 'custom']);

/**
 * POST /api/verification/dojah/bvn/initiate
 *
 * Creates a standalone Dojah BVN widget attempt. This is intentionally not the
 * role EasyOnboard route: BVN is requested only for a Paystack rail that needs
 * it, and it never changes the user's personal KYC status.
 */
export async function POST(request: NextRequest) {
  const authResult = await withAuth(request, ['landlord', 'agent', 'estate_manager']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  const widgetId = process.env.NEXT_PUBLIC_DOJAH_BVN_WIDGET_ID;
  if (!widgetId) {
    return NextResponse.json(
      {
        success: false,
        error: 'DOJAH_BVN_FLOW_NOT_CONFIGURED',
        message: 'The standalone Dojah BVN widget is not configured.',
      },
      { status: 503 },
    );
  }
  if (!process.env.NEXT_PUBLIC_DOJAH_APP_ID || !process.env.NEXT_PUBLIC_DOJAH_PUBLIC_KEY) {
    return NextResponse.json(
      { success: false, error: 'DOJAH_NOT_CONFIGURED', message: 'Dojah public credentials are not set.' },
      { status: 503 },
    );
  }

  try {
    const kyc = await prisma.userKyc.findUnique({ where: { userId: user.id }, select: { status: true } });
    if (kyc?.status !== KycStatus.approved) {
      return NextResponse.json(
        { success: false, error: 'IDENTITY_KYC_REQUIRED', message: 'Complete Dojah identity verification before standalone BVN verification.' },
        { status: 403 },
      );
    }
    if (await hasVerifiedCredential(user.id, 'bvn')) {
      return NextResponse.json({
        success: true,
        data: { alreadyVerified: true, status: 'approved' },
      });
    }

    const referenceId = `propati-bvn-${randomUUID()}`;
    const attempt = await prisma.verificationAttempt.create({
      data: {
        userId: user.id,
        referenceId,
        flowId: 'standalone_bvn',
        purpose: 'paystack_bvn',
        role: user.role,
        status: 'in_progress',
        consentAt: new Date(),
        expiresAt: new Date(Date.now() + 30 * 60 * 1000),
      },
    });

    const configuredType = process.env.NEXT_PUBLIC_DOJAH_BVN_WIDGET_TYPE || 'identification';
    const type = allowedWidgetTypes.has(configuredType) ? configuredType : 'identification';

    return NextResponse.json({
      success: true,
      data: {
        attemptId: attempt.id,
        referenceId,
        widgetId,
        type,
      },
    });
  } catch (error) {
    console.error('[Dojah] Standalone BVN initiate failed:', error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
