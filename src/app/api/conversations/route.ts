import { alertData } from '@/i18n/alert-data';
import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { loadAgentEstate } from '@/lib/agent-workspace';
import { hasAgentAccessToListing } from '@/lib/agent-access';
import { prisma } from '@/lib/prisma';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import {
  canAccessConversation,
  canEstateManagerAccessListing,
  getEstateManagerConversationScope,
  parseConversationParticipants,
} from '@/lib/conversation-access';

// --- Validation ---
const listQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});

const createBodySchema = z.object({
  participants: z.array(z.object({ userId: z.string().cuid().or(z.string().email()), role: z.string() })).min(2).optional(),
  participantId: z.string().cuid().or(z.string().email()).optional(),
  subject: z.string().optional(),
  listingId: z.string().cuid().optional(),
  propertyId: z.string().cuid().optional(),
  orgId: z.string().cuid().optional(),
}).refine((body) => !!body.participants || !!body.participantId, { message: 'Choose one authorised contact.' });

async function getManagerOrgIdForListing(
  managerId: string,
  listing: { id: string; propertyId: string | null; orgListings: Array<{ orgId: string }> },
) {
  for (const row of listing.orgListings) {
    if (await canEstateManagerAccessListing(managerId, row.orgId, listing.id, listing.propertyId)) return row.orgId;
  }
  return null;
}

// --- LIST ---
export async function GET(request: NextRequest) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const { page, limit } = listQuerySchema.parse(Object.fromEntries(request.nextUrl.searchParams.entries()));
    const skip = (page - 1) * limit;
    const searchText = request.nextUrl.searchParams.get('search')?.trim().slice(0, 160) ?? '';
    const searchPattern = `%${searchText}%`;

    const managerScope = user.role === 'estate_manager'
      ? await getEstateManagerConversationScope(user.id)
      : { orgIds: [], listingIds: [] };
    const orgFilter = managerScope.orgIds.length ? Prisma.sql`OR org_id IN (${Prisma.join(managerScope.orgIds)})` : Prisma.empty;
    const scopedListingFilter = managerScope.listingIds.length ? Prisma.sql`OR listing_id IN (${Prisma.join(managerScope.listingIds)})` : Prisma.empty;
    const landlordFilter = user.role === 'landlord' ? Prisma.sql`landlord_id = ${user.id} OR` : Prisma.empty;
    const tenantFilter = user.role === 'tenant' ? Prisma.sql`tenant_id = ${user.id} OR` : Prisma.empty;
    const agentFilter = user.role === 'agent' ? Prisma.sql`agent_id = ${user.id} OR` : Prisma.empty;
    const managerDirectFilter = user.role === 'estate_manager'
      ? Prisma.sql`(landlord_id = ${user.id} OR tenant_id = ${user.id} OR agent_id = ${user.id}) OR`
      : Prisma.empty;
    const searchFilter = searchText ? Prisma.sql`AND (
      subject ILIKE ${searchPattern}
      OR last_message ILIKE ${searchPattern}
      OR booking_id ILIKE ${searchPattern}
      OR EXISTS (SELECT 1 FROM listings l WHERE l.id = conversations.listing_id AND l.title ILIKE ${searchPattern})
      OR EXISTS (SELECT 1 FROM messages m WHERE m.conversation_id = conversations.id AND m.content ILIKE ${searchPattern})
      OR EXISTS (
        SELECT 1 FROM users u
        WHERE u.id IN (conversations.landlord_id, conversations.tenant_id, conversations.agent_id)
          AND u.full_name ILIKE ${searchPattern}
      )
      OR EXISTS (
        SELECT 1
        FROM jsonb_array_elements(COALESCE(conversations.participants, '[]'::jsonb)) AS participant(value)
        JOIN users u ON u.id = participant.value->>'userId'
        WHERE u.full_name ILIKE ${searchPattern}
      )
    )` : Prisma.empty;
    const participantRows = await prisma.$queryRaw<Array<{ id: string }>>(Prisma.sql`
      SELECT id FROM conversations
      WHERE status != 'blocked'
        AND (
          ${landlordFilter}
          ${tenantFilter}
          ${agentFilter}
          ${managerDirectFilter}
          participants @> ${JSON.stringify([{ userId: user.id }])}::jsonb
          ${orgFilter}
          ${scopedListingFilter}
        )
        ${searchFilter}
      ORDER BY last_message_at DESC NULLS LAST, updated_at DESC
      LIMIT ${limit + 1} OFFSET ${skip}
    `);
    const hasNext = participantRows.length > limit;
    const ids = participantRows.slice(0, limit).map((row) => row.id);
    const conversations = ids.length ? await prisma.conversation.findMany({
      where: { id: { in: ids } },
      include: {
        landlord: { select: { id: true, fullName: true, avatarUrl: true, role: true } },
        tenant: { select: { id: true, fullName: true, avatarUrl: true, role: true } },
        agent: { select: { id: true, fullName: true, avatarUrl: true, role: true } },
        listing: { select: { id: true, title: true, area: true, state: true, price: true, listingType: true, images: { where: { isCover: true }, take: 1, select: { url: true } } } },
        booking: { select: { id: true, status: true, checkIn: true, checkOut: true } },
        messages: { take: 1, orderBy: { createdAt: 'desc' }, select: { id: true, content: true, createdAt: true, senderId: true } },
      },
    }) : [];
    const conversationsById = new Map(conversations.map((conversation) => [conversation.id, conversation]));
    const orderedConversations = ids.map((id) => conversationsById.get(id)).filter((conversation): conversation is (typeof conversations)[number] => !!conversation);
    const accessResults = await Promise.all(orderedConversations.map((conversation) =>
      canAccessConversation(user, conversation)
    ));
    const visibleConversations = orderedConversations.filter((_, index) => accessResults[index]);
    const participantIds = Array.from(new Set(visibleConversations.flatMap((conversation) => {
      const idsFromJson = parseConversationParticipants(conversation.participants).map((participant) => participant.userId);
      return [conversation.landlordId, conversation.tenantId, conversation.agentId, ...idsFromJson].filter((id): id is string => !!id);
    })));
    const users = participantIds.length ? await prisma.user.findMany({
      where: { id: { in: participantIds } },
      select: { id: true, fullName: true, avatarUrl: true, role: true },
    }) : [];
    const usersById = new Map(users.map((participant) => [participant.id, participant]));

    const formatted = visibleConversations.map((conv) => {
      const participantMetadata = parseConversationParticipants(conv.participants);
      const roleById = new Map(participantMetadata.map((participant) => [participant.userId, participant.role]));
      const participantIdsForConversation = Array.from(new Set([
        conv.landlordId, conv.tenantId, conv.agentId,
        ...participantMetadata.map((participant) => participant.userId),
      ].filter((id): id is string => !!id)));
      const participants = participantIdsForConversation.map((id) => {
        const participant = usersById.get(id);
        return participant ? { ...participant, role: roleById.get(id) || participant.role } : null;
      }).filter((participant): participant is NonNullable<typeof participant> => !!participant);
      const other = participants.find((participant) => participant.id !== user.id) ?? null;
      const unreadCounts = conv.unreadCounts && typeof conv.unreadCounts === 'object' && !Array.isArray(conv.unreadCounts)
        ? conv.unreadCounts as Record<string, number>
        : {};
      const lastMessage = conv.messages[0];

      return {
        id: conv.id,
        listingId: conv.listingId,
        listing: conv.listing,
        propertyName: conv.listing?.title ?? null,
        booking: conv.booking ? {
          id: conv.booking.id,
          status: conv.booking.status,
          checkIn: conv.booking.checkIn,
          checkOut: conv.booking.checkOut,
        } : null,
        participant: other,
        participants,
        subject: conv.subject,
        lastMessage: (lastMessage?.content ?? conv.lastMessage)?.substring(0, 100) ?? null,
        lastMessageAt: lastMessage?.createdAt ?? conv.lastMessageAt,
        lastMessageSenderId: lastMessage?.senderId ?? null,
        unreadCount: Number(unreadCounts[user.id] ?? 0),
        status: conv.status,
        createdAt: conv.createdAt,
        updatedAt: conv.updatedAt,
        propertyId: conv.propertyId,
        orgId: conv.orgId,
      };
    });

    return NextResponse.json({
      success: true,
      data: formatted,
      pagination: { page, limit, total: skip + formatted.length + (hasNext ? 1 : 0), totalPages: 1, hasNext, hasPrev: page > 1 },
    });
  } catch (error) {
    console.error('GET /api/conversations error:', error);
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Invalid query parameters', details: error.errors }, { status: 400 });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// --- CREATE ---
export async function POST(request: NextRequest) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const body = await request.json();
    const validated = createBodySchema.parse(body);

    if (user.role === 'admin') {
      return NextResponse.json({ error: 'Use the support workspace for customer communication.' }, { status: 403 });
    }

    const requestedParticipants = validated.participants ?? [
      { userId: user.id, role: user.role },
      { userId: validated.participantId!, role: '' },
    ];
    if (!requestedParticipants.some((p) => p.userId === user.id)) {
      return NextResponse.json({ error: 'You must be included as a participant' }, { status: 400 });
    }
    if (requestedParticipants.length !== 2) {
      return NextResponse.json({ error: 'A new conversation must have one authorised contact.' }, { status: 400 });
    }

    const resolvedParticipants = await Promise.all(
      requestedParticipants.map(async (p) => {
        if (p.userId.includes('@')) {
          const found = await prisma.user.findUnique({ where: { email: p.userId }, select: { id: true } });
          return found ? { userId: found.id } : null;
        }
        return { userId: p.userId };
      })
    );

    const requestedIds = Array.from(new Set(resolvedParticipants.filter((p): p is NonNullable<typeof p> => p !== null).map((p) => p.userId)));
    if (requestedIds.length !== 2 || !requestedIds.includes(user.id)) {
      return NextResponse.json({ error: 'Choose one valid contact for this conversation.' }, { status: 400 });
    }
    const accountRows = await prisma.user.findMany({ where: { id: { in: requestedIds } }, select: { id: true, role: true } });
    if (accountRows.length !== 2) return NextResponse.json({ error: 'Choose one valid contact for this conversation.' }, { status: 400 });
    const roleById = new Map(accountRows.map((account) => [account.id, account.role]));
    const participants = requestedIds.map((userId) => ({ userId, role: roleById.get(userId) ?? '' }));
    const target = participants.find((participant) => participant.userId !== user.id)!;
    if (target.role === 'admin') {
      return NextResponse.json({ error: 'Administrative enquiries must use the support workspace.' }, { status: 403 });
    }
    const listing = validated.listingId
      ? await prisma.listing.findUnique({ where: { id: validated.listingId }, select: { id: true, title: true, ownerId: true, agentId: true, propertyId: true, status: true, orgListings: { select: { orgId: true } } } })
      : null;
    if (validated.listingId && !listing) {
      return NextResponse.json({ error: 'Listing not found' }, { status: 404 });
    }

    let relatedToListing = false;
    let userHasListingAuthority = false;
    let authorisedManagerOrgId: string | null = null;
    if (listing) {
      const [application, agreement, booking] = await Promise.all([
        prisma.application.findFirst({ where: { listingId: listing.id, tenantId: target.userId }, select: { id: true } }),
        prisma.agreement.findFirst({ where: { listingId: listing.id, OR: [{ tenantId: target.userId }, { agentId: target.userId }, { landlordId: target.userId }] }, select: { id: true } }),
        prisma.booking.findFirst({ where: { listingId: listing.id, guestId: target.userId }, select: { id: true } }),
      ]);
      relatedToListing = !!application || !!agreement || !!booking;

      if (user.role === 'tenant') {
        const agentAccess = target.role === 'agent' && target.userId === listing.agentId
          ? await hasAgentAccessToListing(target.userId, listing.id, 'view_inquiries', 'contact_owner')
          : false;
        authorisedManagerOrgId = target.role === 'estate_manager'
          ? await getManagerOrgIdForListing(target.userId, listing)
          : null;
        userHasListingAuthority = listing.status === 'active' && (
          target.userId === listing.ownerId || agentAccess || !!authorisedManagerOrgId
        );
      } else if (user.role === 'landlord') {
        const agentAccess = target.role === 'agent' && target.userId === listing.agentId
          ? await hasAgentAccessToListing(target.userId, listing.id, 'contact_owner', 'view_inquiries')
          : false;
        const managerOrgId = target.role === 'estate_manager'
          ? await getManagerOrgIdForListing(target.userId, listing)
          : null;
        if (managerOrgId) authorisedManagerOrgId = managerOrgId;
        userHasListingAuthority = listing.ownerId === user.id && (
          agentAccess || (target.role === 'tenant' && relatedToListing) || !!managerOrgId
        );
      } else if (user.role === 'agent') {
        const estate = await loadAgentEstate(user.id, listing.id);
        const managerOrgId = target.role === 'estate_manager'
          ? await getManagerOrgIdForListing(target.userId, listing)
          : null;
        if (managerOrgId) authorisedManagerOrgId = managerOrgId;
        userHasListingAuthority = !!estate && (
          (target.userId === listing.ownerId && estate.permissions.can('contact_owner')) ||
          (target.role === 'tenant' && relatedToListing && (estate.permissions.can('view_inquiries') || estate.permissions.can('manage_tenancy'))) ||
          !!managerOrgId
        );
      } else if (user.role === 'estate_manager') {
        authorisedManagerOrgId = await getManagerOrgIdForListing(user.id, listing);
        userHasListingAuthority = !!authorisedManagerOrgId && (
          target.userId === listing.ownerId || target.userId === listing.agentId || (target.role === 'tenant' && relatedToListing)
        );
      }
    } else if (user.role === 'agent' && validated.propertyId && target.role === 'landlord') {
      const estate = await loadAgentEstate(user.id, validated.propertyId);
      userHasListingAuthority = !!estate && estate.owner?.id === target.userId && estate.permissions.can('contact_owner');
    }

    if (!userHasListingAuthority) {
      return NextResponse.json({ error: 'This contact is not available through an authorised property relationship.' }, { status: 403 });
    }

    const fallbackLandlord = participants.find((p) => p.role === 'landlord')?.userId || null;
    const fallbackTenant = participants.find((p) => p.role === 'tenant')?.userId || null;
    const fallbackAgent = participants.find((p) => p.role === 'agent')?.userId || null;

    // Reuse the same active property thread for the participant pair even when
    // the contact is an assigned agent or estate manager instead of the owner.
    const existingRows = validated.listingId ? await prisma.$queryRaw<Array<{ id: string }>>(Prisma.sql`
      SELECT id FROM conversations
      WHERE listing_id = ${validated.listingId}
        AND status = 'active'
        AND participants @> ${JSON.stringify([{ userId: user.id, role: user.role }])}::jsonb
        AND participants @> ${JSON.stringify([{ userId: target.userId, role: target.role }])}::jsonb
      ORDER BY last_message_at DESC NULLS LAST, updated_at DESC
      LIMIT 1
    `) : [];
    const existingConversation = existingRows[0]
      ? await prisma.conversation.findUnique({
          where: { id: existingRows[0].id },
          include: {
            landlord: { select: { id: true, fullName: true, avatarUrl: true, role: true } },
            tenant: { select: { id: true, fullName: true, avatarUrl: true, role: true } },
            listing: { select: { id: true, title: true, area: true, state: true, price: true, listingType: true, images: { where: { isCover: true }, take: 1, select: { url: true } } } },
          },
        })
      : null;
    if (existingConversation) return NextResponse.json({ success: true, data: existingConversation, reused: true });

    const conversation = await prisma.conversation.create({
      data: {
        listingId: validated.listingId || null,
        propertyId: validated.propertyId || null,
        orgId: authorisedManagerOrgId,
        landlordId: fallbackLandlord,
        tenantId: fallbackTenant,
        agentId: fallbackAgent,
        participants,
        subject: validated.subject || (listing ? `Inquiry about ${listing.title}` : 'New Conversation'),
        lastMessageAt: new Date(),
        status: 'active',
      },
      include: {
        landlord: { select: { id: true, fullName: true, avatarUrl: true, role: true } },
        tenant: { select: { id: true, fullName: true, avatarUrl: true, role: true } },
        listing: {
          select: { id: true, title: true, area: true, state: true, price: true, listingType: true, images: { where: { isCover: true }, take: 1, select: { url: true } } },
        },
      },
    });

    const others = participants.filter((p) => p.userId !== user.id);
    if (others.length) {
      const notifications = others.map((p) => ({
        userId: p.userId,
        type: 'message' as const,
        title: 'New Conversation',
        body: `${user.fullName} started a conversation${conversation.listing ? ` about ${(conversation.listing as { title?: string | null }).title ?? ''}` : ''}`,
        data: { alert: alertData(conversation.listing ? 'conversationListing' : 'conversation', { name: user.fullName, property: conversation.listing?.title ?? '' }), conversationId: conversation.id, listingId: validated.listingId },
      }));
      await Promise.all(notifications.map((item) => prisma.notification.create({ data: item })));
    }

    return NextResponse.json({ success: true, data: conversation, message: 'Conversation created successfully' }, { status: 201 });
  } catch (error) {
    console.error('POST /api/conversations error:', error);
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Invalid request body', details: error.errors }, { status: 400 });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
