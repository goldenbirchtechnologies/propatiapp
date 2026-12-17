import { MaintenanceWorkOrderStatus, Prisma } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { requirePlan } from '@/lib/entitlements';
import { prisma } from '@/lib/prisma';
import { estateManagerMaintenanceWhere } from '@/lib/facility/org-access';

const validStatuses = Object.values(MaintenanceWorkOrderStatus);

export async function GET(request: NextRequest) {
  const auth = await withAuth(request, ['estate_manager']);
  if (auth instanceof NextResponse) return auth;
  const denied = await requirePlan(auth.user.id, 'ESTATE_STARTER');
  if (denied) return denied;
  try {
    const params = request.nextUrl.searchParams;
    const page = Math.max(1, Math.min(100000, Number(params.get('page')) || 1));
    const limit = Math.max(1, Math.min(100, Number(params.get('limit')) || 50));
    const scope = await estateManagerMaintenanceWhere(auth.user.id);
    const filters: Prisma.MaintenanceWorkOrderWhereInput[] = [{ ticket: { is: scope } }];
    const status = params.get('status');
    if (status && validStatuses.includes(status as MaintenanceWorkOrderStatus)) filters.push({ status: status as MaintenanceWorkOrderStatus });
    const q = params.get('q')?.trim().slice(0, 200);
    if (q) filters.push({ OR: [
      { reference: { contains: q, mode: 'insensitive' } },
      { title: { contains: q, mode: 'insensitive' } },
      { ticket: { is: { reference: { contains: q, mode: 'insensitive' } } } },
      { ticket: { is: { title: { contains: q, mode: 'insensitive' } } } },
      { contractor: { is: { businessName: { contains: q, mode: 'insensitive' } } } },
    ] });
    const where: Prisma.MaintenanceWorkOrderWhereInput = { AND: filters };
    const [data, total, statusRows] = await Promise.all([
      prisma.maintenanceWorkOrder.findMany({
        where, orderBy: [{ scheduledAt: 'asc' }, { createdAt: 'desc' }], skip: (page - 1) * limit, take: limit,
        include: {
          contractor: { select: { id: true, businessName: true, verifiedAt: true } },
          ticket: { select: {
            id: true, reference: true, title: true, status: true, priority: true, createdAt: true,
            listing: { select: { title: true } },
            space: { select: { identifier: true, property: { select: { name: true } } } },
            unit: { select: { unitNumber: true } },
          } },
        },
      }),
      prisma.maintenanceWorkOrder.count({ where }),
      prisma.maintenanceWorkOrder.groupBy({ by: ['status'], where: { ticket: { is: scope } }, _count: { _all: true } }),
    ]);
    const counts = Object.fromEntries(validStatuses.map((value) => [value, 0])) as Record<MaintenanceWorkOrderStatus, number>;
    for (const row of statusRows) counts[row.status] = row._count._all;
    return NextResponse.json({
      success: true, data,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      summary: counts,
    }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('[GET /api/maintenance/work-orders] failed', error);
    return NextResponse.json({ error: 'Work orders are temporarily unavailable' }, { status: 503 });
  }
}
