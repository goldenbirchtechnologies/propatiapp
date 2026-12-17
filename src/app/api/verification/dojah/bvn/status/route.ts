import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { hasVerifiedCredential } from '@/lib/credential-broker';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const authResult = await withAuth(request, ['landlord', 'agent', 'estate_manager']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const [attempt, verified] = await Promise.all([
      prisma.verificationAttempt.findFirst({
        where: { userId: user.id, purpose: 'paystack_bvn' },
        orderBy: { createdAt: 'desc' },
        select: { referenceId: true, status: true, failureReason: true, completedAt: true },
      }),
      hasVerifiedCredential(user.id, 'bvn'),
    ]);

    return NextResponse.json({
      success: true,
      data: {
        status: verified ? 'approved' : attempt?.status || 'not_started',
        referenceId: attempt?.referenceId || null,
        failureReason: attempt?.failureReason || null,
        completedAt: attempt?.completedAt || null,
      },
    });
  } catch (error) {
    console.error('[Dojah] Standalone BVN status failed:', error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
