import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { requirePlan } from '@/lib/entitlements';
import { prisma } from '@/lib/prisma';
import { maintenanceOrgScopes } from '@/lib/facility/org-access';

export async function GET(request: NextRequest) {
  const auth = await withAuth(request, ['estate_manager']);
  if (auth instanceof NextResponse) return auth;
  const denied = await requirePlan(auth.user.id, 'ESTATE_STARTER');
  if (denied) return denied;
  try {
    const scopes = await maintenanceOrgScopes(auth.user.id, 'view');
    const OR = scopes.flatMap(({ orgId, scope }) => scope.all ? [{ organizationId: orgId }] : scope.listingIds.length ? [{ organizationId: orgId, estateListingId: { in: scope.listingIds } }] : []);
    const buildings = OR.length ? await prisma.building.findMany({
      where: { OR, isArchived: false }, orderBy: [{ name: 'asc' }],
      select: {
        id: true, organizationId: true, estateListingId: true, name: true,
        organization: { select: { name: true } }, units: { select: { id: true, unitNumber: true }, orderBy: { unitNumber: 'asc' } },
        inspections: { orderBy: [{ scheduledFor: 'desc' }, { createdAt: 'desc' }], take: 100, select: { id: true, title: true, inspectionType: true, conditionRating: true, scheduledFor: true, completedAt: true, status: true, inspectorName: true, notes: true, checklist: true, findings: true, photos: true, followUpAt: true, maintenanceTicketIds: true, createdAt: true, unit: { select: { id: true, unitNumber: true } } } },
      },
    }) : [];
    return NextResponse.json({ success: true, data: buildings }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('[GET maintenance inspections] failed', error);
    return NextResponse.json({ error: 'Inspections are temporarily unavailable' }, { status: 503 });
  }
}
