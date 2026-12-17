import { MaintenanceCategory, MaintenanceFrequency } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { requireOrganisationPlan } from '@/lib/entitlements';
import { maintenanceOrgScopes } from '@/lib/facility/org-access';

const schema = z.object({
  orgId: z.string().min(1), listingId: z.string().min(1), location: z.string().trim().min(1).max(160).default('Property'),
  assetName: z.string().trim().min(2).max(160), category: z.nativeEnum(MaintenanceCategory), task: z.string().trim().min(10).max(3000),
  frequency: z.nativeEnum(MaintenanceFrequency), intervalMonths: z.number().int().min(1).max(60).default(1),
  nextDueAt: z.string().datetime(), estimatedBudget: z.number().finite().nonnegative().max(1_000_000_000).nullable().optional(),
  contractorId: z.string().min(1).nullable().optional(),
});

export async function GET(request: NextRequest) {
  const auth = await withAuth(request, ['estate_manager']);
  if (auth instanceof NextResponse) return auth;
  try {
    const scopes = await maintenanceOrgScopes(auth.user.id, 'view');
    const OR = scopes.flatMap(({ orgId, scope }) => scope.all ? [{ orgId }] : scope.listingIds.length ? [{ orgId, listingId: { in: scope.listingIds } }] : []);
    const records = OR.length ? await prisma.maintenanceSchedule.findMany({
      where: { OR }, orderBy: [{ nextDueAt: 'asc' }, { createdAt: 'desc' }],
      include: { contractor: { select: { id: true, businessName: true, verifiedAt: true } }, workOrders: { where: { status: { notIn: ['completed', 'cancelled'] } }, select: { id: true, reference: true, ticketId: true, status: true } } },
    }) : [];
    return NextResponse.json({ success: true, data: records.map((record) => ({ ...record, due: record.nextDueAt <= new Date() })) }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('[GET maintenance schedules] failed', error);
    return NextResponse.json({ error: 'Preventive maintenance schedules are temporarily unavailable' }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await withAuth(request, ['estate_manager']);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = schema.parse(await request.json());
    const scopes = await maintenanceOrgScopes(auth.user.id, 'create');
    const access = scopes.find(({ orgId }) => orgId === body.orgId);
    if (!access || (!access.scope.all && !access.scope.listingIds.includes(body.listingId))) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    const denied = await requireOrganisationPlan(body.orgId, 'ESTATE_STARTER');
    if (denied) return denied;
    const listing = await prisma.orgListing.findFirst({ where: { orgId: body.orgId, listingId: body.listingId }, select: { listing: { select: { id: true } } } });
    if (!listing) return NextResponse.json({ error: 'Select a property managed by this organisation' }, { status: 400 });
    if (body.contractorId && !await prisma.maintenanceContractor.findFirst({ where: { id: body.contractorId, orgId: body.orgId, active: true }, select: { id: true } })) return NextResponse.json({ error: 'Contractor is not available to this organisation' }, { status: 400 });
    const schedule = await prisma.maintenanceSchedule.create({ data: {
      orgId: body.orgId, listingId: body.listingId, location: body.location, assetName: body.assetName, category: body.category,
      task: body.task, frequency: body.frequency, intervalMonths: body.intervalMonths, nextDueAt: new Date(body.nextDueAt),
      estimatedBudget: body.estimatedBudget == null ? null : body.estimatedBudget, contractorId: body.contractorId ?? null, createdById: auth.user.id,
    }, include: { contractor: { select: { id: true, businessName: true, verifiedAt: true } } } });
    return NextResponse.json({ success: true, data: schedule }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Validation error', details: error.flatten() }, { status: 400 });
    console.error('[POST maintenance schedule] failed', error);
    return NextResponse.json({ error: 'Preventive maintenance schedule could not be saved' }, { status: 503 });
  }
}
