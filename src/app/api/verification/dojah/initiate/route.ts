import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { KycStatus, Prisma } from '@prisma/client';
import { getDojahWorkflow } from '@/lib/dojah-workflows';

export const runtime = 'nodejs';

/**
 * POST /api/verification/dojah/initiate
 *
 * Prepares a Dojah *widget* session. The widget itself is launched entirely
 * client-side with the public key — Dojah has no server endpoint that creates
 * a widget session, so this route only mints a reference id, records that the
 * user has started KYC, and hands the id back to the browser.
 *
 * Direct API lookups (NIN/BVN) live at /api/verification/dojah/lookup.
 */
export async function POST(request: NextRequest) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const body = await request.json().catch(() => ({}));
    const { metadata } = body as {
      metadata?: Record<string, unknown>;
    };

    const workflow = getDojahWorkflow(user.role);
    if (!workflow) {
      return NextResponse.json({ success: false, error: 'Unsupported verification role' }, { status: 400 });
    }

    const requestedPurpose = metadata?.purpose === 'tax' ? 'tax' : 'identity';
    // Tax/TIN is a separate provider flow. Never silently reuse an identity
    // flow for it, because that would create a false record of tax verification.
    const widgetId = requestedPurpose === 'tax'
      ? process.env.NEXT_PUBLIC_DOJAH_TAX_WIDGET_ID
      : workflow.widgetId;

    if (!widgetId) {
      return NextResponse.json(
        {
          success: false,
          error: requestedPurpose === 'tax' ? 'DOJAH_TAX_FLOW_NOT_CONFIGURED' : 'DOJAH_ROLE_FLOW_NOT_CONFIGURED',
          message: requestedPurpose === 'tax'
            ? 'The Dojah TIN flow is not configured'
            : `The Dojah flow for ${workflow.role} is not configured`,
        },
        { status: 503 }
      );
    }

    if (!process.env.NEXT_PUBLIC_DOJAH_APP_ID || !process.env.NEXT_PUBLIC_DOJAH_PUBLIC_KEY) {
      return NextResponse.json(
        { success: false, error: 'DOJAH_NOT_CONFIGURED', message: 'Dojah public credentials are not set' },
        { status: 503 }
      );
    }

    const kyc = await prisma.userKyc.findUnique({ where: { userId: user.id } });
    if (kyc?.status === KycStatus.approved && requestedPurpose === 'identity') {
      return NextResponse.json(
        { success: false, error: 'KYC already approved', status: kyc.status },
        { status: 400 }
      );
    }

    // Reference ids are echoed to the browser and appear in URLs, so they carry
    // a random token rather than anything identifying the user.
    const referenceId = `propati-kyc-${randomUUID()}`;

    // Only persist a small, non-sensitive metadata allow-list. In particular,
    // do not persist widget userData, NIN, BVN, TIN, CAC, or raw provider data.
    const requestedLiveness = metadata?.liveness === 'required' ? 'required' : 'optional';
    const priorIdentity = kyc?.metadata && typeof kyc.metadata === 'object' && !Array.isArray(kyc.metadata)
      ? (kyc.metadata as Record<string, unknown>).identity
      : undefined;
    const safeIdentity = priorIdentity && typeof priorIdentity === 'object' && !Array.isArray(priorIdentity)
      ? Object.fromEntries(Object.entries(priorIdentity as Record<string, unknown>).filter(([key]) => [
          'type', 'idNumberMasked', 'idNumberHash', 'firstName', 'middleName', 'lastName', 'dateOfBirth', 'gender', 'phone', 'referenceId', 'verifiedAt', 'source',
        ].includes(key)))
      : undefined;
    const startedMetadata = {
      ...(safeIdentity ? { identity: safeIdentity } : {}),
      verification_policy: 'liveness_optional',
      workflowKey: workflow.key,
      workflowRole: workflow.role,
      purpose: requestedPurpose,
      liveness: requestedLiveness,
      startedAt: new Date().toISOString(),
    } as unknown as Prisma.InputJsonValue;

    const attempt = await prisma.verificationAttempt.create({
      data: {
        userId: user.id,
        referenceId,
        flowId: workflow.key,
        purpose: requestedPurpose,
        role: user.role,
        status: 'in_progress',
        consentAt: new Date(),
        expiresAt: new Date(Date.now() + 30 * 60 * 1000),
      },
    });

    if (!kyc) {
      await prisma.userKyc.create({
        data: {
          userId: user.id,
          role: user.role,
          status: KycStatus.in_progress,
          level: 1,
          dojahRef: attempt.referenceId,
          metadata: startedMetadata,
        },
      });
    } else {
      await prisma.userKyc.update({
        where: { userId: user.id },
        data: {
          ...(requestedPurpose === 'identity' ? { dojahRef: attempt.referenceId, status: KycStatus.in_progress } : {}),
          metadata: startedMetadata,
        },
      });
    }

    return NextResponse.json({
      success: true,
      data: {
        referenceId,
        widgetId,
        workflowKey: workflow.key,
        role: workflow.role,
        type: 'custom',
        redirectUrl: null,
      },
    });
  } catch (error) {
    console.error('Dojah initiate error:', error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
