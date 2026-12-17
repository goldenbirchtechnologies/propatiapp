import { Prisma } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { requirePlan } from '@/lib/entitlements';
import { prisma } from '@/lib/prisma';
import { estateManagerMaintenanceWhere } from '@/lib/facility/org-access';

export async function GET(request: NextRequest) {
  const auth = await withAuth(request, ['estate_manager']);
  if (auth instanceof NextResponse) return auth;
  const denied = await requirePlan(auth.user.id, 'ESTATE_STARTER');
  if (denied) return denied;
  try {
    const from = request.nextUrl.searchParams.get('from');
    const to = request.nextUrl.searchParams.get('to');
    const dateFilter: Prisma.DateTimeFilter = {};
    if (from && !Number.isNaN(Date.parse(from))) dateFilter.gte = new Date(from);
    if (to && !Number.isNaN(Date.parse(to))) dateFilter.lte = new Date(to);
    const scope = await estateManagerMaintenanceWhere(auth.user.id);
    const where: Prisma.MaintenanceWorkOrderWhereInput = { ticket: { is: scope }, ...(Object.keys(dateFilter).length ? { updatedAt: dateFilter } : {}) };
    const records = await prisma.maintenanceWorkOrder.findMany({
      where: { ...where, OR: [{ finalCost: { not: null } }, { actualLabourCost: { not: null } }, { materialCost: { not: null } }, { additionalCosts: { not: null } }] },
      select: { id: true, reference: true, title: true, status: true, updatedAt: true, estimatedCost: true, approvedBudget: true, actualLabourCost: true, materialCost: true, additionalCosts: true, finalCost: true, invoiceReference: true, ticket: { select: { id: true, reference: true, title: true, listing: { select: { title: true } }, space: { select: { property: { select: { name: true } } } }, unit: { select: { unitNumber: true } } } } },
      orderBy: { updatedAt: 'desc' }, take: 500,
    });
    const totalRecorded = records.reduce((sum, item) => sum + Number(item.finalCost ?? 0), 0);
    return NextResponse.json({ success: true, data: records, summary: { records: records.length, finalCostTotal: totalRecorded, invoicesReferenced: records.filter((item) => !!item.invoiceReference).length } }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('[GET maintenance expenses] failed', error);
    return NextResponse.json({ error: 'Maintenance expenses are temporarily unavailable' }, { status: 503 });
  }
}
