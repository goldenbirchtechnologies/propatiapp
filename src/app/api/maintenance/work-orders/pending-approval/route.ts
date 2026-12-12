import { MaintenanceWorkOrderStatus, Prisma } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';

export async function GET(request: NextRequest) {
  const auth = await withAuth(request, ['landlord', 'admin']);
  if (auth instanceof NextResponse) return auth;

  try {
    const portfolioScope: Prisma.MaintenanceWorkOrderWhereInput = auth.user.role === 'admin'
      ? {}
      : {
          ticket: {
            is: {
              OR: [
                { listing: { is: { ownerId: auth.user.id } } },
                { space: { is: { property: { is: { ownerId: auth.user.id } } } } },
                { unit: { is: { listing: { is: { ownerId: auth.user.id } } } } },
              ],
            },
          },
        };
    const data = await prisma.maintenanceWorkOrder.findMany({
      where: {
        ...portfolioScope,
        status: MaintenanceWorkOrderStatus.awaiting_approval,
        approvalStatus: 'pending',
      },
      orderBy: [{ approvalRequestedAt: 'asc' }, { createdAt: 'asc' }],
      take: 100,
      include: {
        contractor: { select: { id: true, businessName: true } },
        ticket: {
          select: {
            id: true,
            reference: true,
            title: true,
            listing: { select: { id: true, title: true } },
            space: { select: { identifier: true, property: { select: { name: true } } } },
            unit: { select: { unitNumber: true } },
          },
        },
      },
    });
    return NextResponse.json({ success: true, data }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('[GET maintenance approvals] failed', error);
    return NextResponse.json({ error: 'Maintenance approvals are temporarily unavailable' }, { status: 503 });
  }
}
