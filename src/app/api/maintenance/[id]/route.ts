import { alertData } from '@/i18n/alert-data';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { canManageMaintenanceTicket, canViewMaintenanceTicket } from '@/lib/facility/tickets';
import { getMaintenanceStaffRecipientIds } from '@/lib/facility/notifications';

const updateSchema = z.object({
  assignedTo: z.string().min(1).nullable().optional(),
  scheduledAppointmentAt: z.string().datetime().nullable().optional(),
}).refine((value) => value.assignedTo !== undefined || value.scheduledAppointmentAt !== undefined);

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  const { id } = await params;

  try {
    const ticket = await prisma.maintenanceTicket.findUnique({
      where: { id },
      include: {
        listing: { select: { id: true, title: true, address: true, area: true, state: true } },
        space: { select: { id: true, identifier: true, property: { select: { id: true, name: true, address: true } } } },
        unit: { select: { id: true, unitNumber: true } },
        tenant: { select: { id: true, fullName: true, email: true, avatarUrl: true } },
        raisedByUser: { select: { id: true, fullName: true } },
        assignedToUser: { select: { id: true, fullName: true, avatarUrl: true } },
        org: { select: { id: true, name: true } },
        evidence: { where: { deletedAt: null }, select: { id: true, fileName: true, mimeType: true, sizeBytes: true, createdAt: true } },
      },
    });

    if (!ticket) {
      return NextResponse.json({ error: 'Ticket not found' }, { status: 404 });
    }

    if (!await canViewMaintenanceTicket(user, ticket)) {
      return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    }

    const permissions = {
      assign: await canManageMaintenanceTicket(user, ticket, 'assign'),
      update: await canManageMaintenanceTicket(user, ticket, 'update'),
      resolve: await canManageMaintenanceTicket(user, ticket, 'resolve'),
    };

    return NextResponse.json({ success: true, data: { ...ticket, permissions } }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('[GET /api/maintenance/[id]] failed', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const authResult = await withAuth(request, ['estate_manager', 'landlord', 'agent', 'admin']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;
  const { id } = await params;

  try {
    const body = updateSchema.parse(await request.json());
    const ticket = await prisma.maintenanceTicket.findUnique({ where: { id } });
    if (!ticket) return NextResponse.json({ error: 'Ticket not found' }, { status: 404 });
    if (body.assignedTo !== undefined && !await canManageMaintenanceTicket(user, ticket, 'assign')) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    if (body.scheduledAppointmentAt !== undefined && !await canManageMaintenanceTicket(user, ticket, 'update')) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    if (body.assignedTo !== undefined && body.assignedTo === ticket.assignedTo) return NextResponse.json({ error: 'This technician is already assigned' }, { status: 409 });
    const appointmentAt = body.scheduledAppointmentAt === undefined ? undefined : body.scheduledAppointmentAt ? new Date(body.scheduledAppointmentAt) : null;

    if (body.assignedTo) {
      const eligibleIds = ticket.orgId ? await getMaintenanceStaffRecipientIds(ticket) : [];
      if (!eligibleIds.includes(body.assignedTo)) {
        return NextResponse.json({ error: 'Select a maintenance team member authorised for this property' }, { status: 403 });
      }
    }

    const assignee = body.assignedTo ? await prisma.user.findUnique({
      where: { id: body.assignedTo }, select: { id: true, fullName: true },
    }) : null;
    if (body.assignedTo && !assignee) return NextResponse.json({ error: 'Team member not found' }, { status: 404 });
    const assignmentMessage = body.assignedTo === undefined ? null : body.assignedTo
      ? `Assigned to ${assignee?.fullName ?? 'a maintenance team member'}`
      : 'Assignment removed';
    const appointmentMessage = appointmentAt === undefined ? null : appointmentAt
      ? `Visit scheduled for ${appointmentAt.toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Lagos' })}`
      : 'Scheduled visit removed';

    const updated = await prisma.$transaction(async (tx) => {
      const changed = await tx.maintenanceTicket.updateMany({
        where: { id, assignedTo: ticket.assignedTo },
        data: {
          ...(body.assignedTo !== undefined ? { assignedTo: body.assignedTo } : {}),
          ...(appointmentAt !== undefined ? { scheduledAppointmentAt: appointmentAt } : {}),
        },
      });
      if (changed.count !== 1) throw new Error('Ticket assignment changed before this update');
      await tx.maintenanceActivity.create({
        data: {
          ticketId: id, actorId: user.id,
          kind: assignmentMessage ? 'assignment_changed' : 'visit_scheduled',
          message: [assignmentMessage, appointmentMessage].filter(Boolean).join('. ') || null,
        },
      });
      const recipients = new Set([ticket.tenantId, body.assignedTo].filter((value): value is string => !!value));
      if (recipients.size) await tx.notification.createMany({
        data: [...recipients].map((userId) => ({
          userId,
          type: 'maintenance',
          title: assignmentMessage ? 'Maintenance assignment updated' : 'Maintenance visit scheduled',
          body: `${ticket.reference ?? ticket.id}: ${[assignmentMessage, appointmentMessage].filter(Boolean).join('. ')}.`,
          data: { alert: alertData(assignmentMessage ? 'assignment' : 'appointment', { reference: ticket.reference ?? ticket.id, assignee: body.assignedTo === undefined ? -1 : body.assignedTo ? assignee?.fullName ?? '' : 0, time: appointmentAt === undefined ? -1 : appointmentAt?.toISOString() ?? 0 }), ticketId: id, assignedTo: body.assignedTo },
        })),
      });
      return tx.maintenanceTicket.findUniqueOrThrow({
        where: { id }, include: { assignedToUser: { select: { id: true, fullName: true, avatarUrl: true } } },
      });
    });
    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Invalid assignment', details: error.flatten() }, { status: 400 });
    console.error('[PATCH /api/maintenance/[id]] failed', error);
    return NextResponse.json({ error: 'Assignment could not be updated. Refresh and try again.' }, { status: 503 });
  }
}
