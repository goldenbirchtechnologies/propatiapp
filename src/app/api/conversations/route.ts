import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { loadAgentEstate } from '@/lib/agent-workspace';
import { prisma } from '@/lib/prisma';
import { z } from 'zod';

// --- Validation ---
const listQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});

const createBodySchema = z.object({
  participants: z.array(z.object({ userId: z.string().cuid().or(z.string().email()), role: z.string() })).min(2),
  subject: z.string().optional(),
  listingId: z.string().cuid().optional(),
  propertyId: z.string().cuid().optional(),
  orgId: z.string().cuid().optional(),
});

type ConversationParticipant = { userId: string; role: string };
type ConversationInclude = {
  id: string;
  landlordId: string;
  tenantId: string;
  participants: JsonValue;
  subject: string | null;
  lastMessageAt: string | Date;
  status: string;
  listing?: {
    id: string;
    title: string;
    area: string;
    state: string;
    price: number;
    listingType: string | null;
    images: { url: string }[];
  };
}
type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

function participantUnreadCount(participants: JsonValue, userId: string): number {
  if (!participants || typeof participants !== 'object') return 0;
  const asMap = participants as Record<string, unknown>;
  const counts = asMap && typeof asMap === 'object' && 'unreadCounts' in asMap
    ? (asMap as { unreadCounts?: Record<string, number> }).unreadCounts
    : asMap;
  if (!counts || typeof counts !== 'object') return 0;
  return (counts as Record<string, number>)[userId] || 0;
}

// --- LIST ---
export async function GET(request: NextRequest) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const searchParams = request.nextUrl.searchParams;
    const rawPage = searchParams.get('page');
    const rawLimit = searchParams.get('limit');
    const page = rawPage && !Number.isNaN(Number(rawPage)) && Number(rawPage) > 0 ? Number(rawPage) : 1;
    const limit = rawLimit && !Number.isNaN(Number(rawLimit)) && Number(rawLimit) > 0 ? Math.min(Number(rawLimit), 100) : 20;
    const skip = (page - 1) * limit;

    const withRetry = async <T>(label: string, fn: () => Promise<T>, tries = 2): Promise<T> => {
      let attempt = 0;
      while (true) {
        try {
          return await fn();
        } catch (err) {
          const message = err instanceof Error ? err.message : '';
          const retryable =
            message.includes('Timed out fetching a new connection from the connection pool') ||
            message.includes('server closed the connection unexpectedly') ||
            message.includes('No pg_hba.conf entry for host') ||
            message.includes('EOF') ||
            message.includes('P1001') ||
            message.includes('P1017') ||
            message.includes('P11000');
          if (!retryable || ++attempt >= tries) throw err;
          await new Promise((resolve) => setTimeout(resolve, attempt * 200));
        }
      }
    };

    const [legacyConvs, participantRows] = await Promise.all([
      withRetry('legacyConvs', async () =>
        prisma.conversation.findMany({
          where: {
            OR: [{ landlordId: user.id }, { tenantId: user.id }],
            status: { not: 'blocked' },
          },
          orderBy: { lastMessageAt: 'desc' },
          skip,
          take: limit,
          include: {
            landlord: { select: { id: true, fullName: true, avatarUrl: true, role: true } },
            tenant: { select: { id: true, fullName: true, avatarUrl: true, role: true } },
            listing: {
              select: { id: true, title: true, area: true, state: true, price: true, listingType: true, images: { where: { isCover: true }, take: 1, select: { url: true } } },
            },
            messages: { take: 1, orderBy: { createdAt: 'desc' }, select: { id: true, content: true, createdAt: true, senderId: true } },
          },
        })
      ),
      withRetry('participantRows', async () =>
        prisma.$queryRaw<Array<{ id: string }>>`
          SELECT id FROM conversations
          WHERE participants @> ${JSON.stringify([{ userId: user.id }])}::jsonb
            AND status != 'blocked'
          ORDER BY last_message_at DESC
          LIMIT ${skip + limit}
          OFFSET ${skip}
        `
      ),
    ]);

    const legacyIds = new Set(legacyConvs.map((c: any) => c.id));
    const missingIds = participantRows.filter((r: any) => !legacyIds.has(r.id)).map((r: any) => r.id);
    let extraConvs: Array<Record<string, unknown>> = [];
    if (missingIds.length > 0) {
      extraConvs = await prisma.conversation.findMany({
        where: { id: { in: missingIds } },
        orderBy: { lastMessageAt: 'desc' },
        include: {
          landlord: { select: { id: true, fullName: true, avatarUrl: true, role: true } },
          tenant: { select: { id: true, fullName: true, avatarUrl: true, role: true } },
          listing: {
            select: { id: true, title: true, area: true, state: true, price: true, listingType: true, images: { where: { isCover: true }, take: 1, select: { url: true } } },
          },
          messages: { take: 1, orderBy: { createdAt: 'desc' }, select: { id: true, content: true, createdAt: true, senderId: true } },
        },
      });
    }

    const conversations = [...legacyConvs, ...extraConvs];

    const formatted = conversations.map((conv) => {
      const isLandlord = (conv as { landlordId?: string }).landlordId === user.id;
      const other = isLandlord
        ? (conv as { tenant?: { id: string; fullName?: string | null; avatarUrl?: string | null; role?: string } }).tenant
        : (conv as { landlord?: { id: string; fullName?: string | null; avatarUrl?: string | null; role?: string } }).landlord;
      const participantData = (conv as { participants?: JsonValue | null }).participants ?? null;
      const unread = participantUnreadCount(participantData, user.id) || 0;
      const rawMessages = (conv as any).messages;
      const lastMessage = Array.isArray(rawMessages) && rawMessages.length > 0 ? rawMessages[0] : null;

      return {
        id: conv.id,
        listingId: conv.listingId,
        listing: conv.listing,
        participant: other,
        subject: conv.subject,
        lastMessage: lastMessage && typeof lastMessage === 'object' && 'content' in lastMessage
          ? (lastMessage as { content: string }).content.substring(0, 100)
          : null,
        lastMessageAt: conv.lastMessageAt,
        unreadCount: unread,
        status: conv.status,
        createdAt: conv.createdAt,
        updatedAt: conv.updatedAt,
        participants: conv.participants,
        propertyId: conv.propertyId,
        orgId: conv.orgId,
      };
    });

    return NextResponse.json({
      success: true,
      data: formatted,
      pagination: { page, limit, total: formatted.length, totalPages: 1, hasNext: false, hasPrev: false },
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

    if (!validated.participants.some((p) => p.userId === user.id)) {
      return NextResponse.json({ error: 'You must be included as a participant' }, { status: 400 });
    }

    const resolvedParticipants = await Promise.all(
      validated.participants.map(async (p) => {
        if (p.userId.includes('@')) {
          const found = await prisma.user.findUnique({ where: { email: p.userId }, select: { id: true } });
          if (!found) return null;
          return { userId: found.id, role: p.role };
        }
        return p;
      })
    );

    const participants = resolvedParticipants.filter((p): p is NonNullable<typeof p> => p !== null);
    if (participants.length < 2) {
      return NextResponse.json({ error: 'At least one valid participant is required' }, { status: 400 });
    }

    const contactsLandlord = participants.some((participant) => participant.role === 'landlord');
    if (user.role === 'agent' && contactsLandlord) {
      const estateId = validated.propertyId ?? validated.listingId;
      const estate = estateId ? await loadAgentEstate(user.id, estateId) : null;
      if (!estate || !estate.permissions.can('contact_owner')) {
        return NextResponse.json(
          { error: 'Contacting the owner is not delegated for this property' },
          { status: 403 },
        );
      }
    }

    const listing = validated.listingId
      ? await prisma.listing.findUnique({ where: { id: validated.listingId }, select: { id: true, title: true } })
      : null;
    if (validated.listingId && !listing) {
      return NextResponse.json({ error: 'Listing not found' }, { status: 404 });
    }

    const fallbackLandlord = participants.find((p) => p.role === 'landlord')?.userId || null;
    const fallbackTenant = participants.find((p) => p.role === 'tenant')?.userId || null;

    // Reuse an active property conversation for the same legacy participant
    // pair. This keeps public listing entry points on the unified inbox.
    const existingConversation = validated.listingId && fallbackLandlord && fallbackTenant
      ? await prisma.conversation.findFirst({
          where: { listingId: validated.listingId, status: 'active', landlordId: fallbackLandlord, tenantId: fallbackTenant },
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
        orgId: validated.orgId || null,
        landlordId: fallbackLandlord,
        tenantId: fallbackTenant,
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
        data: { conversationId: conversation.id, listingId: validated.listingId },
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
