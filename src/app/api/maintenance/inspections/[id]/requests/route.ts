import { alertData } from '@/i18n/alert-data';
import { randomBytes } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { MaintenanceCategory, MaintenancePriority } from '@prisma/client';
import { withAuth } from '@/lib/api-auth';
import { requirePlan } from '@/lib/entitlements';
import { prisma } from '@/lib/prisma';
import { canAccessOrgMaintenance } from '@/lib/facility/org-access';
import { getMaintenanceStaffRecipientIds } from '@/lib/facility/notifications';

const schema = z.object({ title: z.string().trim().min(5).max(200), description: z.string().trim().min(10).max(4000), category: z.nativeEnum(MaintenanceCategory), priority: z.nativeEnum(MaintenancePriority).default('medium') });

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await withAuth(request, ['estate_manager']);
  if (auth instanceof NextResponse) return auth;
  const denied = await requirePlan(auth.user.id, 'ESTATE_STARTER');
  if (denied) return denied;
  const { id } = await params;
  try {
    const body = schema.parse(await request.json());
    const inspection = await prisma.buildingInspection.findUnique({ where: { id }, include: { building: { select: { id: true, organizationId: true, estateListingId: true, name: true } } } });
    if (!inspection) return NextResponse.json({ error: 'Inspection not found' }, { status: 404 });
    if (!await canAccessOrgMaintenance(auth.user.id, inspection.building.organizationId, inspection.building.estateListingId, 'create')) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    const result = await prisma.$transaction(async (tx) => {
      const ticket = await tx.maintenanceTicket.create({ data: {
        orgId: inspection.building.organizationId, listingId: inspection.building.estateListingId,
        buildingId: inspection.building.id, unitId: inspection.unitId, raisedBy: auth.user.id,
        reference: `INS-${new Date().getUTCFullYear()}-${randomBytes(4).toString('hex').toUpperCase()}`,
        title: body.title, description: `${inspection.title}: ${body.description}`,
        category: body.category, priority: body.priority, status: 'open',
      } });
      await tx.maintenanceActivity.create({ data: { ticketId: ticket.id, actorId: auth.user.id, kind: 'submitted', message: `Created from inspection ${inspection.title}.` } });
      await tx.buildingInspection.update({ where: { id }, data: { maintenanceTicketIds: { push: ticket.id } } });
      await tx.buildingActivity.create({ data: { buildingId: inspection.building.id, actorId: auth.user.id, action: 'inspection.defect_ticket_created', summary: `Maintenance request ${ticket.reference} was created from inspection ${inspection.title}.`, metadata: { inspectionId: id, ticketId: ticket.id } } });
      const staffIds = await getMaintenanceStaffRecipientIds({ id: ticket.id, orgId: ticket.orgId, listingId: ticket.listingId, spaceId: ticket.spaceId, unitId: ticket.unitId, tenantId: ticket.tenantId, raisedBy: ticket.raisedBy, assignedTo: ticket.assignedTo });
      if (staffIds.length) await tx.notification.createMany({ data: staffIds.map((userId) => ({ userId, type: 'maintenance', title: 'Inspection defect reported', body: `${ticket.reference}: ${ticket.title}`, data: { alert: alertData('defect', { reference: ticket.reference ?? ticket.id, issue: ticket.title }), ticketId: ticket.id, inspectionId: id } })) });
      return ticket;
    });
    return NextResponse.json({ success: true, data: result }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Validation error', details: error.flatten() }, { status: 400 });
    console.error('[POST inspection defect] failed', error);
    return NextResponse.json({ error: 'Maintenance request could not be created from this inspection' }, { status: 503 });
  }
}
