import { alertData } from '@/i18n/alert-data';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { canManageMaintenanceTicket, canViewMaintenanceTicket } from '@/lib/facility/tickets';
import { getMaintenanceStaffRecipientIds } from '@/lib/facility/notifications';

const actionSchema = z.object({
  kind: z.enum(['comment', 'internal_note', 'update_request', 'completion_confirmation', 'unresolved_report']),
  message: z.string().trim().max(3000).optional(),
  evidenceIds: z.array(z.string()).max(5).optional().default([]),
}).refine((value) => value.kind !== 'unresolved_report' || !!value.message?.trim(), {
  path: ['message'], message: 'Explain what remains unresolved',
});

type Params = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, { params }: Params) {
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    const ticket = await prisma.maintenanceTicket.findUnique({
      where: { id }, select: { id: true, tenantId: true, raisedBy: true, assignedTo: true, listingId: true, spaceId: true, unitId: true, orgId: true },
    });
    if (!ticket) return NextResponse.json({ error: 'Ticket not found' }, { status: 404 });
    if (!await canViewMaintenanceTicket(auth.user, ticket)) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    const activities = await prisma.maintenanceActivity.findMany({
      where: { ticketId: id, ...(auth.user.role === 'tenant' ? { kind: { not: 'internal_note' } } : {}) }, orderBy: { createdAt: 'asc' },
      include: { actor: { select: { fullName: true } } },
    });
    return NextResponse.json({ activities: activities.map((activity) => ({
      id: activity.id, kind: activity.kind, message: activity.message,
      fromStatus: activity.fromStatus, toStatus: activity.toStatus,
      createdAt: activity.createdAt.toISOString(), actorName: activity.actor?.fullName ?? null,
    })) }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('[GET maintenance activities] failed', error);
    return NextResponse.json({ error: 'Activity is temporarily unavailable' }, { status: 503 });
  }
}

export async function POST(request: NextRequest, { params }: Params) {
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    const body = actionSchema.parse(await request.json());
    const ticket = await prisma.maintenanceTicket.findUnique({ where: { id } });
    if (!ticket) return NextResponse.json({ error: 'Ticket not found' }, { status: 404 });
    if (!await canViewMaintenanceTicket(auth.user, ticket)) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    const isTenant = auth.user.role === 'tenant';
    if (!isTenant && !await canManageMaintenanceTicket(auth.user, ticket)) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    if (!isTenant && !['comment', 'internal_note'].includes(body.kind)) return NextResponse.json({ error: 'This action is for the tenant' }, { status: 403 });
    if (isTenant && body.kind === 'internal_note') return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    if (['comment', 'internal_note'].includes(body.kind) && !body.message?.trim()) {
      return NextResponse.json({ error: 'Write a message before posting' }, { status: 400 });
    }
    if (isTenant && ticket.tenantId !== auth.user.id && ticket.raisedBy !== auth.user.id) {
      return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    }
    if (ticket.status === 'closed') return NextResponse.json({ error: 'This request is closed' }, { status: 409 });
    if (body.kind === 'completion_confirmation' && ticket.status !== 'resolved') {
      return NextResponse.json({ error: 'Work must be marked complete before confirmation' }, { status: 409 });
    }
    if (body.kind === 'unresolved_report' && ticket.status !== 'resolved') {
      return NextResponse.json({ error: 'Unresolved work can be reported after work is marked complete' }, { status: 409 });
    }
    if (body.kind === 'update_request' && ticket.status === 'resolved') {
      return NextResponse.json({ error: 'Please confirm or report the completed work' }, { status: 409 });
    }
    const evidenceIds = [...new Set(body.evidenceIds)];
    if (evidenceIds.length !== body.evidenceIds.length) return NextResponse.json({ error: 'Duplicate evidence selected' }, { status: 400 });
    if (evidenceIds.length) {
      const count = await prisma.facilityEvidence.count({ where: {
        id: { in: evidenceIds }, ownerId: auth.user.id, kind: 'maintenance', ticketId: null, incidentId: null, deletedAt: null,
      } });
      if (count !== evidenceIds.length) return NextResponse.json({ error: 'Evidence is unavailable or belongs to another user' }, { status: 403 });
    }
    const now = new Date();
    const nextStatus = body.kind === 'completion_confirmation' ? 'closed' : body.kind === 'unresolved_report' ? 'in_progress' : null;
    const staffIds = isTenant ? await getMaintenanceStaffRecipientIds(ticket) : [];
    const activity = await prisma.$transaction(async (tx) => {
      if (nextStatus) {
        const changed = await tx.maintenanceTicket.updateMany({
          where: { id, status: 'resolved' },
          data: { status: nextStatus, ...(nextStatus === 'closed' ? { closedAt: now } : { resolvedAt: null }) },
        });
        if (changed.count !== 1) throw new Error('Ticket status changed before this action');
      }
      const event = await tx.maintenanceActivity.create({ data: {
        ticketId: id, actorId: auth.user.id, kind: body.kind,
        message: body.message?.trim() || null,
        fromStatus: nextStatus ? 'resolved' : null, toStatus: nextStatus,
      } });
      if (evidenceIds.length) {
        const updated = await tx.facilityEvidence.updateMany({
          where: { id: { in: evidenceIds }, ownerId: auth.user.id, ticketId: null, incidentId: null, deletedAt: null, kind: 'maintenance' },
          data: { ticketId: id },
        });
        if (updated.count !== evidenceIds.length) throw new Error('Evidence changed before this action');
      }
      if (!isTenant && body.kind === 'comment' && ticket.tenantId) await tx.notification.create({ data: {
        userId: ticket.tenantId, type: 'maintenance', title: 'Maintenance request update',
        body: `There is a new update on ${ticket.reference ?? ticket.id}.`, data: { ticketId: id, reference: ticket.reference ?? ticket.id, messageKey: 'repairUpdate' },
      } });
      if (staffIds.length) await tx.notification.createMany({ data: staffIds.map((userId) => ({
        userId, type: 'maintenance', title: 'Tenant maintenance update',
        body: `${ticket.reference ?? ticket.id} has a new tenant action.`, data: { alert: alertData('tenantAction', { reference: ticket.reference ?? ticket.id }), ticketId: id, kind: body.kind },
      })) });
      return event;
    });
    return NextResponse.json({ success: true, activity: {
      id: activity.id, kind: activity.kind, message: activity.message,
      fromStatus: activity.fromStatus, toStatus: activity.toStatus,
      createdAt: activity.createdAt.toISOString(), actorName: auth.user.fullName,
    } }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Validation error', details: error.flatten() }, { status: 400 });
    console.error('[POST maintenance activities] failed', error);
    return NextResponse.json({ error: 'The action could not be saved. Please refresh and try again.' }, { status: 503 });
  }
}
