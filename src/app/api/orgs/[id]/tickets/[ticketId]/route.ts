import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { z } from 'zod';
import { notificationService } from '@/lib/notification-service';
import { canAccessOrgMaintenance } from '@/lib/facility/org-access';
import { STATUS_TRANSITIONS } from '@/lib/facility/maintenance';

const ticketUpdateSchema = z.object({
  status: z.enum(['open', 'assigned', 'in_progress', 'resolved', 'closed']).optional(),
  assignedTo: z.string().min(1).optional(),
  resolutionNote: z.string().trim().max(2000).optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
});

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; ticketId: string }> }
) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  const { id, ticketId } = await params;

  try {
    const ticket = await prisma.maintenanceTicket.findUnique({
      where: { id: ticketId },
      include: {
        listing: { select: { id: true, title: true, address: true, images: { where: { isCover: true }, take: 1 } } },
        tenant: { select: { id: true, fullName: true, email: true, phone: true } },
        raisedByUser: { select: { id: true, fullName: true, email: true } },
        assignedToUser: { select: { id: true, fullName: true, email: true, avatarUrl: true } },
      },
    });

    if (!ticket || ticket.orgId !== id) {
      return NextResponse.json({ error: 'Ticket not found' }, { status: 404 });
    }

    if (!await canAccessOrgMaintenance(user.id, id, ticket.listingId, 'view')) {
      return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    }

    const allowedTransitions = (await Promise.all(STATUS_TRANSITIONS[ticket.status]
      .filter((status) => status !== 'closed' && ticket.status !== 'resolved' && (status !== 'assigned' || ticket.assignedTo))
      .map(async (status) => await canAccessOrgMaintenance(user.id, id, ticket.listingId, status === 'resolved' ? 'resolve' : 'update') ? status : null)))
      .filter((status): status is typeof ticket.status => !!status);
    return NextResponse.json({ success: true, data: ticket, allowedTransitions });
  } catch (error) {
    console.error('Org Ticket GET error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; ticketId: string }> }
) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  const { id, ticketId } = await params;

  try {
    const ticket = await prisma.maintenanceTicket.findUnique({
      where: { id: ticketId },
      select: { id: true, orgId: true, listingId: true, tenantId: true, status: true, assignedTo: true, raisedBy: true },
    });

    if (!ticket || ticket.orgId !== id) {
      return NextResponse.json({ error: 'Ticket not found' }, { status: 404 });
    }

    const body = await request.json();
    const validated = ticketUpdateSchema.parse(body);

    if (!validated.status && !validated.assignedTo && validated.priority === undefined && validated.resolutionNote === undefined) {
      return NextResponse.json({ error: 'No changes supplied' }, { status: 400 });
    }
    if (validated.status && !await canAccessOrgMaintenance(user.id, id, ticket.listingId, validated.status === 'resolved' ? 'resolve' : 'update')) {
      return NextResponse.json({ error: 'FORBIDDEN: Cannot update status' }, { status: 403 });
    }
    if (validated.assignedTo && !await canAccessOrgMaintenance(user.id, id, ticket.listingId, 'assign')) {
      return NextResponse.json({ error: 'FORBIDDEN: Cannot assign tickets for this property' }, { status: 403 });
    }
    if ((validated.priority !== undefined || validated.resolutionNote !== undefined) && !await canAccessOrgMaintenance(user.id, id, ticket.listingId, 'update')) {
      return NextResponse.json({ error: 'FORBIDDEN: Cannot change ticket details' }, { status: 403 });
    }
    if (validated.status && (validated.status === 'closed' || !STATUS_TRANSITIONS[ticket.status].includes(validated.status))) {
      return NextResponse.json({ error: 'Invalid status transition' }, { status: 409 });
    }
    if (validated.status === 'assigned' && !validated.assignedTo && !ticket.assignedTo) {
      return NextResponse.json({ error: 'Assign a responsible person before marking this request assigned' }, { status: 409 });
    }
    if (ticket.status === 'resolved' && validated.status === 'in_progress' && (!validated.resolutionNote || validated.resolutionNote.length < 5)) {
      return NextResponse.json({ error: 'Explain why completed work is being reopened' }, { status: 400 });
    }

    // Verify assignedTo is an org member with maintenance role if provided
    if (validated.assignedTo) {
      const assignee = await prisma.orgMember.findFirst({
        where: { orgId: id, userId: validated.assignedTo, status: 'active', role: 'maintenance' },
      });
      if (!assignee || !await canAccessOrgMaintenance(validated.assignedTo, id, ticket.listingId, 'view')) {
        return NextResponse.json({ error: 'Assigned user must be an active maintenance member' }, { status: 400 });
      }
    }

    // Prepare update data
    const updateData: Record<string, unknown> = { ...validated };

    // Handle status transitions and preserve the same audit trail as the tenant-facing API.
    if (validated.status) {
      if (validated.status === 'resolved' && ticket.status !== 'resolved') {
        updateData.resolvedAt = new Date();
      }
      if (ticket.status === 'resolved' && validated.status === 'in_progress') updateData.resolvedAt = null;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const changed = await tx.maintenanceTicket.updateMany({ where: { id: ticketId, status: ticket.status }, data: updateData });
      if (changed.count !== 1) throw new Error('Ticket changed before this update');
      if (validated.status) await tx.maintenanceActivity.create({ data: {
        ticketId, actorId: user.id, kind: 'status_changed', fromStatus: ticket.status,
        toStatus: validated.status, message: validated.resolutionNote ?? null,
      } });
      if (validated.assignedTo && validated.assignedTo !== ticket.assignedTo) await tx.maintenanceActivity.create({ data: {
        ticketId, actorId: user.id, kind: 'assignment_changed', message: 'A responsible person was assigned.',
      } });
      if (validated.priority !== undefined || validated.resolutionNote !== undefined) await tx.maintenanceActivity.create({ data: {
        ticketId, actorId: user.id, kind: 'ticket_updated', message: validated.resolutionNote ?? (validated.priority ? `Priority changed to ${validated.priority}` : null),
      } });
      if (ticket.tenantId && (validated.status || validated.assignedTo)) await tx.notification.create({ data: {
        userId: ticket.tenantId, type: 'maintenance', title: 'Maintenance request updated',
        body: validated.status ? `Your maintenance request is now ${validated.status.replaceAll('_', ' ')}.` : 'A responsible person was assigned to your maintenance request.',
        data: { ticketId, status: validated.status ?? ticket.status },
      } });
      return tx.maintenanceTicket.findUniqueOrThrow({
        where: { id: ticketId },
        include: {
          listing: { select: { id: true, title: true, address: true } },
          tenant: { select: { id: true, fullName: true, email: true, phone: true } },
          raisedByUser: { select: { id: true, fullName: true, email: true } },
          assignedToUser: { select: { id: true, fullName: true, email: true, avatarUrl: true } },
        },
      });
    });

    const statusChanged = validated.status && ticket.status !== updated.status;
    const assignmentChanged = validated.assignedTo && ticket.assignedTo !== updated.assignedTo;

    if (statusChanged || assignmentChanged) {
      const managerIds = await prisma.orgMember.findMany({
        where: { orgId: id, status: 'active', role: { in: ['manager', 'maintenance'] } },
        select: { userId: true },
      });
      const visibleManagerIds = (await Promise.all(managerIds.map(async (member) =>
        member.userId && await canAccessOrgMaintenance(member.userId, id, ticket.listingId, 'view') ? member.userId : null,
      ))).filter((memberId): memberId is string => !!memberId);
      const notifyUserIds = [...new Set([ticket.raisedBy === ticket.tenantId ? null : ticket.raisedBy, updated.assignedTo, ...visibleManagerIds]
        .filter((value): value is string => !!value))];

      if (notifyUserIds.length > 0) {
        let notificationTitle = 'Maintenance Ticket Updated';
        let notificationMessage = `Ticket for ${(updated.listing as { title?: string } | null)?.title || 'a property'} was updated.`;

        if (statusChanged) {
          if (updated.status === 'resolved') {
            notificationTitle = 'Maintenance Ticket Resolved';
            notificationMessage = `Your maintenance ticket for ${(updated.listing as { title?: string } | null)?.title || 'a property'} has been resolved.`;
          } else if (updated.status === 'closed') {
            notificationTitle = 'Maintenance Ticket Closed';
            notificationMessage = `Your maintenance ticket for ${(updated.listing as { title?: string } | null)?.title || 'a property'} has been closed.`;
          } else if (updated.status === 'in_progress') {
            notificationTitle = 'Maintenance Ticket In Progress';
            notificationMessage = `Your maintenance ticket for ${(updated.listing as { title?: string } | null)?.title || 'a property'} is now in progress.`;
          } else if (updated.status === 'assigned') {
            notificationTitle = 'Maintenance Ticket Assigned';
            notificationMessage = `A maintenance ticket for ${(updated.listing as { title?: string } | null)?.title || 'a property'} has been assigned.`;
          }
        }

        if (assignmentChanged && !statusChanged) {
          notificationTitle = 'Maintenance Ticket Assigned';
          notificationMessage = `A maintenance ticket for ${(updated.listing as { title?: string } | null)?.title || 'a property'} has been assigned.`;
        }

        notificationService.notifyUsersForEvent({
          userIds: notifyUserIds,
          type: 'maintenance',
          title: notificationTitle,
          message: notificationMessage,
          actionUrl: `/dashboard/estate-manager/maintenance/${ticketId}`,
          metadata: { ticketId: updated.id, listingId: updated.listingId, oldStatus: ticket.status, newStatus: updated.status },
          channels: ['inapp'],
        }).catch(() => undefined);
      }
    }

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    console.error('Org Ticket PATCH error:', error);
    if (error instanceof Error && error.name === 'ZodError') {
      return NextResponse.json({ error: 'Invalid request body', details: error }, { status: 400 });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; ticketId: string }> }
) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { id, ticketId } = await params;
  const ticket = await prisma.maintenanceTicket.findUnique({ where: { id: ticketId }, select: { orgId: true, listingId: true } });
  if (!ticket || ticket.orgId !== id) return NextResponse.json({ error: 'Ticket not found' }, { status: 404 });
  if (!await canAccessOrgMaintenance(authResult.user.id, id, ticket.listingId, 'resolve')) {
    return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
  }
  return NextResponse.json({ error: 'Maintenance requests retain their audit history and cannot be deleted.' }, { status: 405 });
}
