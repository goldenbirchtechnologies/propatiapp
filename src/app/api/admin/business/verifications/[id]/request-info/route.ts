import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth, successResponse } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { createAuditLog } from '@/lib/audit-log';

const schema = z.object({ reason: z.string().trim().min(5).max(2000) });

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const authResult = await withAuth(request, ['admin']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ error: 'Explain what information is missing.' }, { status: 400 });
    }
    const verification = await prisma.businessVerification.findUnique({ where: { id } });
    if (!verification) return NextResponse.json({ error: 'Business verification not found' }, { status: 404 });
    if (!['pending', 'under_review'].includes(verification.status)) {
      return NextResponse.json({ error: 'This application is not awaiting review.' }, { status: 400 });
    }

    const updated = await prisma.businessVerification.update({
      where: { id },
      data: {
        status: 'action_required',
        reviewedBy: user.id,
        reviewedAt: new Date(),
        adminNotes: parsed.data.reason,
      },
    });
    await createAuditLog({
      adminId: user.id,
      action: 'request_business_verification_information',
      targetType: 'business_verification',
      targetId: id,
      details: { entityType: verification.entityType, entityId: verification.entityId, reason: parsed.data.reason },
      ipAddress: request.headers.get('x-forwarded-for') || undefined,
      userAgent: request.headers.get('user-agent') || undefined,
    });
    return successResponse(updated, 'Additional information requested');
  } catch (error) {
    console.error('Request business verification information error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
