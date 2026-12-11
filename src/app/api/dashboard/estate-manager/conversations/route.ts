import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { withAuth } from '@/lib/api-auth';
import { canAccessConversation, getEstateManagerConversationScope, parseConversationParticipants } from '@/lib/conversation-access';
import { prisma } from '@/lib/prisma';

export async function GET(request: NextRequest) {
  const authResult = await withAuth(request, ['estate_manager']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const scope = await getEstateManagerConversationScope(user.id);
    const orgClause = scope.orgIds.length ? Prisma.sql`OR org_id IN (${Prisma.join(scope.orgIds)})` : Prisma.empty;
    const listingClause = scope.listingIds.length ? Prisma.sql`OR listing_id IN (${Prisma.join(scope.listingIds)}) OR property_id IN (${Prisma.join(scope.listingIds)})` : Prisma.empty;
    const rows = await prisma.$queryRaw<Array<{ id: string }>>(Prisma.sql`
      SELECT id FROM conversations
      WHERE status != 'blocked'
        AND (
          participants @> ${JSON.stringify([{ userId: user.id, role: user.role }])}::jsonb
          OR landlord_id = ${user.id}
          OR tenant_id = ${user.id}
          OR agent_id = ${user.id}
          ${orgClause}
          ${listingClause}
        )
      ORDER BY last_message_at DESC NULLS LAST, updated_at DESC
      LIMIT 100
    `);
    const ids = rows.map((row) => row.id);
    const conversations = ids.length ? await prisma.conversation.findMany({
      where: { id: { in: ids } },
      include: {
        listing: { select: { id: true, title: true } },
        booking: { select: { id: true, status: true, checkIn: true, checkOut: true } },
        landlord: { select: { id: true, fullName: true } },
        tenant: { select: { id: true, fullName: true, email: true } },
        agent: { select: { id: true, fullName: true } },
        messages: { orderBy: { createdAt: 'desc' }, take: 1, select: { content: true, createdAt: true, senderId: true } },
      },
    }) : [];
    const byId = new Map(conversations.map((conversation) => [conversation.id, conversation]));
    const ordered = ids.map((id) => byId.get(id)).filter((conversation): conversation is (typeof conversations)[number] => !!conversation);
    const allowed = await Promise.all(ordered.map((conversation) => canAccessConversation(user, conversation)));
    const authorisedConversations = ordered.filter((_, index) => allowed[index]);

    const data = authorisedConversations.map((conversation) => {
      const metadata = parseConversationParticipants(conversation.participants);
      const participantIds = Array.from(new Set([
        conversation.landlordId,
        conversation.tenantId,
        conversation.agentId,
        ...metadata.map((participant) => participant.userId),
      ].filter((id): id is string => !!id)));
      const roleById = new Map(metadata.map((participant) => [participant.userId, participant.role]));
      const participants = [conversation.landlord, conversation.tenant, conversation.agent]
        .filter((participant): participant is NonNullable<typeof participant> => !!participant)
        .map((participant) => ({ id: participant.id, name: participant.fullName ?? 'Participant', role: roleById.get(participant.id) ?? 'contact' }));
      const lastMessage = conversation.messages[0];
      const unreadCounts = conversation.unreadCounts && typeof conversation.unreadCounts === 'object' && !Array.isArray(conversation.unreadCounts)
        ? conversation.unreadCounts as Record<string, number>
        : {};
      return {
        id: conversation.id,
        subject: conversation.subject,
        lastMessage: lastMessage?.content ?? conversation.lastMessage,
        lastMessageAt: lastMessage?.createdAt ?? conversation.lastMessageAt,
        lastMessageSenderId: lastMessage?.senderId ?? null,
        status: conversation.status,
        participants,
        participantIds,
        listing: conversation.listing,
        booking: conversation.booking,
        unreadCount: Number(unreadCounts[user.id] ?? 0),
      };
    });

    return NextResponse.json({ data });
  } catch (error) {
    console.error('[conversations] GET failed:', error);
    return NextResponse.json({ error: 'Failed to load conversations' }, { status: 500 });
  }
}
