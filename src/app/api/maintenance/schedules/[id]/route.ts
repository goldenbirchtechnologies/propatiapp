import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { requirePlan } from '@/lib/entitlements';
import { prisma } from '@/lib/prisma';
import { orgMaintenanceListingScope } from '@/lib/facility/org-access';

const schema = z.object({ active: z.boolean().optional(), nextDueAt: z.string().datetime().optional(), lastServicedAt: z.string().datetime().nullable().optional(), contractorId: z.string().min(1).nullable().optional(), estimatedBudget: z.number().finite().nonnegative().max(1_000_000_000).nullable().optional() }).refine((body) => Object.values(body).some((value) => value !== undefined));

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await withAuth(request, ['estate_manager']);
  if (auth instanceof NextResponse) return auth;
  const denied = await requirePlan(auth.user.id, 'ESTATE_STARTER');
  if (denied) return denied;
  const { id } = await params;
  try {
    const body = schema.parse(await request.json());
    const schedule = await prisma.maintenanceSchedule.findUnique({ where: { id }, select: { id: true, orgId: true, listingId: true } });
    if (!schedule) return NextResponse.json({ error: 'Schedule not found' }, { status: 404 });
    const scope = await orgMaintenanceListingScope(auth.user.id, schedule.orgId, 'update');
    if (!scope || (!scope.all && !scope.listingIds.includes(schedule.listingId))) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    if (body.contractorId && !await prisma.maintenanceContractor.findFirst({ where: { id: body.contractorId, orgId: schedule.orgId, active: true }, select: { id: true } })) return NextResponse.json({ error: 'Contractor is not available to this organisation' }, { status: 400 });
    const updated = await prisma.maintenanceSchedule.update({ where: { id }, data: {
      ...(body.active !== undefined ? { active: body.active } : {}),
      ...(body.nextDueAt !== undefined ? { nextDueAt: new Date(body.nextDueAt) } : {}),
      ...(body.lastServicedAt !== undefined ? { lastServicedAt: body.lastServicedAt ? new Date(body.lastServicedAt) : null } : {}),
      ...(body.contractorId !== undefined ? { contractorId: body.contractorId } : {}),
      ...(body.estimatedBudget !== undefined ? { estimatedBudget: body.estimatedBudget } : {}),
    } });
    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Validation error', details: error.flatten() }, { status: 400 });
    console.error('[PATCH maintenance schedule] failed', error);
    return NextResponse.json({ error: 'Schedule could not be updated' }, { status: 503 });
  }
}
