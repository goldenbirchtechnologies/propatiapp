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
    const fromValue = request.nextUrl.searchParams.get('from');
    const toValue = request.nextUrl.searchParams.get('to');
    const from = fromValue && !Number.isNaN(Date.parse(fromValue)) ? new Date(fromValue) : new Date(Date.now() - 90 * 86_400_000);
    const to = toValue && !Number.isNaN(Date.parse(toValue)) ? new Date(toValue) : new Date();
    const scope = await estateManagerMaintenanceWhere(auth.user.id);
    const where = { AND: [scope, { createdAt: { gte: from, lte: to } }] };
    const [tickets, categories, priorities, statuses, orders] = await Promise.all([
      prisma.maintenanceTicket.findMany({ where, select: { id: true, category: true, priority: true, status: true, createdAt: true, resolvedAt: true, resolutionDueAt: true }, take: 5000 }),
      prisma.maintenanceTicket.groupBy({ by: ['category'], where, _count: { _all: true } }),
      prisma.maintenanceTicket.groupBy({ by: ['priority'], where, _count: { _all: true } }),
      prisma.maintenanceTicket.groupBy({ by: ['status'], where, _count: { _all: true } }),
      prisma.maintenanceWorkOrder.findMany({ where: { ticket: { is: scope }, createdAt: { gte: from, lte: to } }, select: { id: true, status: true, estimatedCost: true, finalCost: true } }),
    ]);
    const resolved = tickets.filter((item) => item.resolvedAt);
    const overdue = tickets.filter((item) => item.resolutionDueAt && item.resolutionDueAt < to && !['resolved', 'closed'].includes(item.status));
    const averageResolutionHours = resolved.length ? Math.round(resolved.reduce((sum, item) => sum + (item.resolvedAt!.getTime() - item.createdAt.getTime()) / 3_600_000, 0) / resolved.length) : null;
    return NextResponse.json({ success: true, data: {
      period: { from: from.toISOString(), to: to.toISOString() }, requestVolume: tickets.length,
      averageResolutionHours, overdueRequests: overdue.length,
      byCategory: categories.map((item) => ({ category: item.category, count: item._count._all })),
      byPriority: priorities.map((item) => ({ priority: item.priority, count: item._count._all })),
      byStatus: statuses.map((item) => ({ status: item.status, count: item._count._all })),
      workOrders: { total: orders.length, active: orders.filter((item) => !['completed', 'cancelled'].includes(item.status)).length, completed: orders.filter((item) => item.status === 'completed').length, estimatedTotal: orders.reduce((sum, item) => sum + Number(item.estimatedCost ?? 0), 0), finalCostTotal: orders.reduce((sum, item) => sum + Number(item.finalCost ?? 0), 0) },
    } }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('[GET maintenance reports] failed', error);
    return NextResponse.json({ error: 'Maintenance reports are temporarily unavailable' }, { status: 503 });
  }
}
