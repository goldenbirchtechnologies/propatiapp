import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { withAuth } from '@/lib/api-auth';
import { canAccessSupportTicket } from '@/lib/support-access';

const messageSchema = z.object({ body: z.string().trim().min(1).max(10_000) });

export async function POST(request: NextRequest, { params }: { params: Promise<{ ticketId: string }> }) {
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;
  const { ticketId } = await params;
  const ticket = await prisma.supportTicket.findUnique({ where: { id: ticketId }, select: { id: true, requesterId: true, assignedToId: true, status: true, reference: true } });
  if (!ticket) return NextResponse.json({ error: 'Support request not found' }, { status: 404 });
  if (!canAccessSupportTicket(auth.user, ticket)) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
  const parsed = messageSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten().fieldErrors }, { status: 400 });
  if (ticket.status === 'closed' && auth.user.role !== 'admin') return NextResponse.json({ error: 'This request is closed. Open a new request if you still need help.' }, { status: 409 });

  const isStaff = auth.user.role === 'admin';
  const nextStatus = isStaff ? 'awaiting_user' : 'awaiting_support';
  const result = await prisma.$transaction(async (tx) => {
    const message = await tx.supportMessage.create({ data: { ticketId, authorId: auth.user.id, body: parsed.data.body, internal: false }, include: { author: { select: { id: true, fullName: true, role: true } } } });
    await tx.supportTicket.update({ where: { id: ticketId }, data: { status: nextStatus, lastRespondedAt: new Date(), resolvedAt: null, closedAt: null } });
    await tx.supportTicketActivity.create({ data: { ticketId, actorId: auth.user.id, kind: 'message_added', toStatus: nextStatus } });
    await tx.notification.create({ data: { userId: isStaff ? ticket.requesterId : (ticket.assignedToId ?? auth.user.id), type: 'system', title: isStaff ? 'Support replied' : 'Support request updated', body: `${ticket.reference} has a new message.`, data: { ticketId, reference: ticket.reference, messageKey: isStaff ? 'supportReply' : 'supportUpdate' } } });
    return message;
  });
  return NextResponse.json({ success: true, data: result }, { status: 201 });
}
