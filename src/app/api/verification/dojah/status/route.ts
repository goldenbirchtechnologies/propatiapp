import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { getDojahWorkflow } from '@/lib/dojah-workflows';
import { getCredentialStatusesSafe } from '@/lib/credential-broker-safe';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;
  const workflow = getDojahWorkflow(user.role);

  try {
    const kyc = await prisma.userKyc.findUnique({
      where: { userId: user.id },
      select: {
        id: true,
        userId: true,
        role: true,
        status: true,
        level: true,
        verifiedAt: true,
        rejectedAt: true,
        rejectionReason: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    const credentials = await getCredentialStatusesSafe(user.id);

    if (!kyc) {
      return NextResponse.json({
        success: true,
        data: {
          status: 'not_started',
          level: 1,
          credentials,
          workflow: workflow
            ? { key: workflow.key, title: workflow.title, description: workflow.description, requirements: workflow.requirements }
            : null,
        },
      });
    }

    return NextResponse.json({
      success: true,
      data: {
        ...kyc,
        credentials,
        workflow: workflow
          ? { key: workflow.key, title: workflow.title, description: workflow.description, requirements: workflow.requirements }
          : null,
      },
    });
  } catch (error) {
    console.error('Dojah status error:', error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
