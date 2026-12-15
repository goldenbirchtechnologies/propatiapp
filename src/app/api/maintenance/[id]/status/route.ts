import { NextRequest, NextResponse } from 'next/server';
import { MaintenanceStatus } from '@prisma/client';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { canManageMaintenanceTicket } from '@/lib/facility/tickets';
import { STATUS_LABELS, STATUS_TRANSITIONS } from '@/lib/facility/maintenance';

const bodySchema = z.object({
  status: z.nativeEnum(MaintenanceStatus),
  reason: z.string().trim().min(5).max(2000).optional(),
});

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await withAuth(request, ['landlord', 'estate_manager', 'agent', 'admin']);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    const body = bodySchema.parse(await request.json());
    const ticket = await prisma.maintenanceTicket.findUnique({ where: { id } });
    if (!ticket) return NextResponse.json({ error: 'Ticket not found' }, { status: 404 });
    if (!await canManageMaintenanceTicket(auth.user, ticket, body.status === 'resolved' ? 'resolve' : 'update')) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    if (body.status === 'closed' || !STATUS_TRANSITIONS[ticket.status].includes(body.status)) {
      return NextResponse.json({ error: 'Invalid status transition' }, { status: 409 });
    }
    if (body.status === 'assigned' && !ticket.assignedTo) {
      return NextResponse.json({ error: 'Assign a responsible person before marking this request assigned' }, { status: 409 });
    }
    if (ticket.status === 'resolved' && !body.reason) {
      return NextResponse.json({ error: 'Explain why completed work is being reopened' }, { status: 400 });
    }
    const now = new Date();
    const result = await prisma.$transaction(async (tx) => {
      const changed = await tx.maintenanceTicket.updateMany({
        where: { id, status: ticket.status }, data: {
          status: body.status,
          resolvedAt: body.status === 'resolved' ? now : null,
        },
      });
      if (changed.count !== 1) throw new Error('Ticket status changed before this update');
      await tx.maintenanceActivity.create({ data: {
        ticketId: id, actorId: auth.user.id, kind: 'status_changed',
        message: body.reason ?? null, fromStatus: ticket.status, toStatus: body.status,
      } });
      if (ticket.tenantId) await tx.notification.create({ data: {
        userId: ticket.tenantId, type: 'maintenance', title: 'Maintenance status updated',
        body: `${ticket.reference ?? ticket.id} is now ${STATUS_LABELS[body.status].toLowerCase()}.`,
        data: { ticketId: id, status: body.status, reference: ticket.reference ?? ticket.id, messageKey: 'repairStatus' },
      } });
      return tx.maintenanceTicket.findUniqueOrThrow({ where: { id } });
    });
    return NextResponse.json({ success: true, data: result });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Validation error', details: error.flatten() }, { status: 400 });
    console.error('[PATCH maintenance status] failed', error);
    return NextResponse.json({ error: 'Status could not be updated. Refresh and try again.' }, { status: 503 });
  }
}
