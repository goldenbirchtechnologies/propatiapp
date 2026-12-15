import { alertData } from '@/i18n/alert-data';
import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { canAccessConversation } from '@/lib/conversation-access';

const querySchema = z.object({
  before: z.string().min(1).optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(50),
});

const sendSchema = z.object({
  content: z.string().min(1).max(5000),
  attachmentUrl: z.string().url().optional(),
  attachmentType: z.enum(['image', 'document', 'video']).optional(),
})
  .refine((d) => d.attachmentUrl ? d.attachmentType : true, { message: 'attachmentType required when attachmentUrl present', path: ['attachmentType'] })
  .refine((d) => !d.attachmentUrl && !d.attachmentType, { message: 'Use the secure attachment upload endpoint.', path: ['attachmentUrl'] });

type Participant = { userId: string; role?: string };

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;
  const { id } = await params;

  try {
    const { page, limit, before } = querySchema.parse(Object.fromEntries(request.nextUrl.searchParams.entries()));

    const conversation = await prisma.conversation.findUnique({
      where: { id },
      select: { id: true, bookingId: true, listingId: true, propertyId: true, landlordId: true, tenantId: true, agentId: true, orgId: true, participants: true, status: true },
    });
    if (!conversation) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
    if (!await canAccessConversation(user, conversation)) {
      return NextResponse.json({ error: 'Not authorized' }, { status: 403 });
    }

    const skip = (page - 1) * limit;
    const where: Prisma.MessageWhereInput = { conversationId: id };
    if (before) {
      const cursor = await prisma.message.findUnique({ where: { id: before }, select: { createdAt: true } });
      if (cursor?.createdAt) where.createdAt = { lt: cursor.createdAt };
    }

    const [messages, total] = await Promise.all([
      prisma.message.findMany({ where, orderBy: { createdAt: 'desc' }, take: limit, include: { sender: { select: { id: true, fullName: true, avatarUrl: true, role: true } } } }),
      prisma.message.count({ where: { conversationId: id } }),
    ]);

    return NextResponse.json({
      success: true,
      data: messages.map((message) => message.attachmentUrl?.startsWith('private:cloudinary:')
        ? { ...message, attachmentUrl: `/api/conversations/${id}/attachments/${message.id}` }
        : message),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit), hasNext: messages.length === limit, hasPrev: !!before, nextCursor: messages.length ? messages[messages.length - 1].id : null },
    });
  } catch (error) {
    console.error('GET messages error:', error);
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Invalid query', details: error.errors }, { status: 400 });
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;
  const { id } = await params;

  try {
    const body = await request.json();
    const { content, attachmentUrl, attachmentType } = sendSchema.parse(body);

    const conversation = await prisma.conversation.findUnique({
      where: { id },
      select: { id: true, bookingId: true, listingId: true, propertyId: true, landlordId: true, tenantId: true, agentId: true, orgId: true, participants: true, unreadCounts: true, status: true, listing: { select: { id: true, title: true } } },
    });
    if (!conversation) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
    if (!await canAccessConversation(user, conversation)) {
      return NextResponse.json({ error: 'Not authorized' }, { status: 403 });
    }
    if (conversation.status !== 'active') {
      return NextResponse.json({ error: conversation.status === 'blocked' ? 'Conversation blocked' : 'Reopen this conversation before sending a message.' }, { status: 409 });
    }

    const update: { lastMessage: string; lastMessageAt: Date; unreadCounts?: Prisma.InputJsonObject } = {
      lastMessage: content.substring(0, 200),
      lastMessageAt: new Date(),
    };
    const counts: Record<string, number> = conversation.unreadCounts && typeof conversation.unreadCounts === 'object' && !Array.isArray(conversation.unreadCounts)
      ? { ...(conversation.unreadCounts as Record<string, number>) }
      : {};
    const otherParticipants = Array.isArray(conversation.participants)
      ? conversation.participants.filter((p): p is Prisma.JsonObject & Participant => typeof p === 'object' && p !== null && !Array.isArray(p) && typeof p.userId === 'string' && p.userId !== user.id)
      : [];
    const legacyOthers: string[] = [];
    if (conversation.landlordId && conversation.landlordId !== user.id) legacyOthers.push(conversation.landlordId);
    if (conversation.tenantId && conversation.tenantId !== user.id) legacyOthers.push(conversation.tenantId);
    if (conversation.agentId && conversation.agentId !== user.id) legacyOthers.push(conversation.agentId);

    const recipients = Array.from(new Set([...otherParticipants.map((p) => p.userId), ...legacyOthers]));

    recipients.forEach((recipientId) => {
      counts[recipientId] = (counts[recipientId] ?? 0) + 1;
    });
    update.unreadCounts = counts as Prisma.InputJsonObject;

    const [message] = await prisma.$transaction([
      prisma.message.create({
        data: { conversationId: id, senderId: user.id, content, attachmentUrl: attachmentUrl || null, attachmentType: (attachmentType as 'image' | 'document' | 'video' | null) || null },
        include: { sender: { select: { id: true, fullName: true, avatarUrl: true, role: true } } },
      }),
      prisma.conversation.update({ where: { id }, data: update }),
      ...recipients.map((recipientId) =>
        prisma.notification.create({
          data: {
            userId: recipientId,
            type: 'message',
            title: 'New Message',
            body: `${user.fullName}: ${content.substring(0, 100)}${content.length > 100 ? '...' : ''}`,
            data: { alert: alertData('chat', {}), conversationId: id, messageId: '', listingId: (conversation.listing as any)?.id, listingTitle: (conversation.listing as any)?.title },
          },
        })
      ),
    ]);

    return NextResponse.json({ success: true, data: message, message: 'Message sent' }, { status: 201 });
  } catch (error) {
    console.error('POST messages error:', error);
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Invalid body', details: error.errors }, { status: 400 });
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;
  const { id } = await params;

  try {
    const conversation = await prisma.conversation.findUnique({
      where: { id },
      select: { id: true, bookingId: true, listingId: true, propertyId: true, landlordId: true, tenantId: true, agentId: true, orgId: true, participants: true },
    });
    if (!conversation) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });

    if (!await canAccessConversation(user, conversation)) {
      return NextResponse.json({ error: 'Not authorized' }, { status: 403 });
    }

    await prisma.message.deleteMany({ where: { conversationId: id } });
    await prisma.conversation.delete({ where: { id } });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('DELETE conversation error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;
  const { id } = await params;

  try {
    const body = await request.json();
    const nextStatus = body?.status;
    if (nextStatus !== 'active' && nextStatus !== 'archived') {
      return NextResponse.json({ error: 'Choose active or archived status.' }, { status: 400 });
    }
    const conversation = await prisma.conversation.findUnique({
      where: { id },
      select: { id: true, bookingId: true, listingId: true, propertyId: true, landlordId: true, tenantId: true, agentId: true, orgId: true, participants: true, status: true },
    });
    if (!conversation) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
    if (!await canAccessConversation(user, conversation)) return NextResponse.json({ error: 'Not authorized' }, { status: 403 });
    if (conversation.status === 'blocked') return NextResponse.json({ error: 'Blocked conversations cannot be archived or reopened.' }, { status: 409 });

    const updated = conversation.status === nextStatus
      ? conversation
      : await prisma.conversation.update({ where: { id }, data: { status: nextStatus }, select: { id: true, status: true } });
    return NextResponse.json({ success: true, data: { id: updated.id, status: updated.status } });
  } catch (error) {
    console.error('PATCH conversation status error:', error);
    return NextResponse.json({ error: 'Could not update this conversation.' }, { status: 500 });
  }
}
