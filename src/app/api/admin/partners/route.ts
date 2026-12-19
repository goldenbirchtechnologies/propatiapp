import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { statusChangeSchema } from '@/lib/partners';
import { schedulePartnerEmails } from '@/lib/partner-email';

export async function PATCH(request: NextRequest) {
  const auth = await withAuth(request, ['admin']);
  if (auth instanceof NextResponse) return auth;

  const result = statusChangeSchema.safeParse(await request.json().catch(() => null));
  if (!result.success) return NextResponse.json({ error: 'INVALID_CHANGE' }, { status: 400 });

  const { reference, current, status } = result.data;
  const changed = await prisma.$transaction(async tx => {
    const change = await tx.partnerRequest.updateMany({
      where: { reference, status: current }, data: { status },
    });
    if (!change.count) return null;
    await tx.adminAuditLog.create({
      data: {
        adminId: auth.user.id, action: 'update_partner_request', targetType: 'partner_request',
        targetId: reference, details: { from: current, to: status },
      },
    });
    return tx.partnerEmail.create({ data: { reference, status }, select: { id: true } });
  });
  if (!changed) return NextResponse.json({ error: 'STALE_REQUEST' }, { status: 409 });
  schedulePartnerEmails(changed.id);
  return NextResponse.json({ status });
}
