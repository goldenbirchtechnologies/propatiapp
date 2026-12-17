import { Prisma } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { requireOrganisationPlan } from '@/lib/entitlements';
import { maintenanceOrgScopes } from '@/lib/facility/org-access';

export async function GET(request: NextRequest) {
  const auth = await withAuth(request, ['estate_manager', 'landlord']);
  if (auth instanceof NextResponse) return auth;
  try {
    const scopes = await maintenanceOrgScopes(auth.user.id, 'view');
    const data = scopes.length ? await prisma.organisation.findMany({ where: { id: { in: scopes.map(({ orgId }) => orgId) } }, select: { id: true, name: true, ownerId: true, maintenanceApprovalThreshold: true } }) : [];
    return NextResponse.json({ success: true, data: data.map(({ ownerId, ...record }) => ({ ...record, canManageSettings: ownerId === auth.user.id })) }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('[GET maintenance settings] failed', error);
    return NextResponse.json({ error: 'Maintenance settings are unavailable' }, { status: 503 });
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await withAuth(request, ['estate_manager', 'landlord']);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = z.object({ orgId: z.string().min(1), maintenanceApprovalThreshold: z.number().finite().nonnegative().max(1_000_000_000) }).parse(await request.json());
    const org = await prisma.organisation.findUnique({ where: { id: body.orgId }, select: { id: true, ownerId: true } });
    if (!org || org.ownerId !== auth.user.id) return NextResponse.json({ error: 'Only the organisation owner can change approval limits' }, { status: 403 });
    const membership = await maintenanceOrgScopes(auth.user.id, 'update');
    if (!membership.some(({ orgId }) => orgId === body.orgId)) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    const denied = await requireOrganisationPlan(body.orgId, 'ESTATE_STARTER');
    if (denied) return denied;
    const updated = await prisma.organisation.update({ where: { id: body.orgId }, data: { maintenanceApprovalThreshold: new Prisma.Decimal(body.maintenanceApprovalThreshold) }, select: { id: true, name: true, maintenanceApprovalThreshold: true } });
    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Validation error', details: error.flatten() }, { status: 400 });
    console.error('[PATCH maintenance settings] failed', error);
    return NextResponse.json({ error: 'Approval limit could not be saved' }, { status: 503 });
  }
}
