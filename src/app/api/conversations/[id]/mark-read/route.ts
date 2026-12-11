import type { Prisma } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { canAccessConversation } from '@/lib/conversation-access';

export async function POST(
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
      select: { id: true, bookingId: true, listingId: true, propertyId: true, landlordId: true, tenantId: true, agentId: true, orgId: true, participants: true, unreadCounts: true },
    });
    if (!conversation) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });

    if (!await canAccessConversation(user, conversation)) {
      return NextResponse.json({ error: 'Not authorized' }, { status: 403 });
    }

    const updated = await prisma.conversation.update({
      where: { id },
      data: { unreadCounts: { ...(conversation.unreadCounts as Prisma.JsonObject | null), [user.id]: 0 } },
      select: { id: true, unreadCounts: true, updatedAt: true },
    });

    await prisma.message.updateMany({
      where: { conversationId: id, senderId: { not: user.id }, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });

    return NextResponse.json({
      success: true,
      data: { conversationId: updated.id, unreadCount: typeof (updated.unreadCounts as Prisma.JsonObject | null)?.[user.id] === 'number' ? (updated.unreadCounts as Record<string, number>)[user.id] : 0, updatedAt: updated.updatedAt },
      message: 'Conversation marked as read',
    });
  } catch (error) {
    console.error('POST mark-read error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
