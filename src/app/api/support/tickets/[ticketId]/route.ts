import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { SupportTicketPriority, SupportTicketStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { withAuth } from '@/lib/api-auth';
import { canAccessSupportTicket, canManageSupportTicket } from '@/lib/support-access';

const patchSchema = z.object({
  status: z.nativeEnum(SupportTicketStatus).optional(),
  priority: z.nativeEnum(SupportTicketPriority).optional(),
  action: z.enum(['confirm_resolution', 'reopen', 'escalate']).optional(),
});

export async function GET(request: NextRequest, { params }: { params: Promise<{ ticketId: string }> }) {
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;
  const { ticketId } = await params;
  const ticket = await prisma.supportTicket.findUnique({
    where: { id: ticketId },
    include: {
      requester: { select: { id: true, fullName: true, role: true } },
      assignedTo: { select: { id: true, fullName: true } },
      relatedListing: { select: { id: true, title: true, address: true } },
      relatedProperty: { select: { id: true, name: true, address: true } },
      relatedAgreement: { select: { id: true, type: true, status: true } },
      relatedTransaction: { select: { id: true, reference: true, status: true, amount: true, currency: true } },
      relatedBooking: { select: { id: true, status: true, checkIn: true, checkOut: true } },
      relatedMaintenanceTicket: { select: { id: true, reference: true, title: true, status: true } },
      messages: { where: auth.user.role === 'admin' ? {} : { internal: false }, orderBy: { createdAt: 'asc' }, include: { author: { select: { id: true, fullName: true, role: true } }, attachments: true } },
      attachments: true,
      activities: { orderBy: { createdAt: 'asc' }, include: { actor: { select: { id: true, fullName: true } } } },
    },
  });
  if (!ticket) return NextResponse.json({ error: 'Support request not found' }, { status: 404 });
  if (!canAccessSupportTicket(auth.user, ticket)) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
  return NextResponse.json({ success: true, data: ticket });
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ ticketId: string }> }) {
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;
  const { ticketId } = await params;
  const existing = await prisma.supportTicket.findUnique({ where: { id: ticketId }, select: { id: true, requesterId: true, assignedToId: true, status: true, priority: true } });
  if (!existing) return NextResponse.json({ error: 'Support request not found' }, { status: 404 });
  if (!canAccessSupportTicket(auth.user, existing)) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten().fieldErrors }, { status: 400 });

  let nextStatus = parsed.data.status;
  if (parsed.data.action === 'confirm_resolution') nextStatus = 'closed';
  if (parsed.data.action === 'reopen') nextStatus = 'open';
  if (parsed.data.action === 'escalate') nextStatus = 'escalated';
  if (!canManageSupportTicket(auth.user.role) && (parsed.data.priority || (nextStatus && !['closed', 'open'].includes(nextStatus)))) {
    return NextResponse.json({ error: 'Only support operations can change this request.' }, { status: 403 });
  }
  if (!nextStatus && !parsed.data.priority) return NextResponse.json({ error: 'No supported change was requested.' }, { status: 400 });

  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.supportTicket.update({
      where: { id: ticketId },
      data: {
        ...(parsed.data.priority ? { priority: parsed.data.priority } : {}),
        ...(nextStatus ? { status: nextStatus, resolvedAt: nextStatus === 'resolved' ? new Date() : null, closedAt: nextStatus === 'closed' ? new Date() : null } : {}),
      },
    });
    if (nextStatus && nextStatus !== existing.status) {
      await tx.supportTicketActivity.create({ data: { ticketId, actorId: auth.user.id, kind: 'status_changed', fromStatus: existing.status, toStatus: nextStatus } });
    }
    return result;
  });
  return NextResponse.json({ success: true, data: updated });
}
