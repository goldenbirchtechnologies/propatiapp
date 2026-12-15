import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { SupportTicketDepartment, SupportTicketPriority, SupportTicketStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { withAuth } from '@/lib/api-auth';
import { getPrimaryOrganisationId } from '@/lib/support-access';

const querySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(50).default(20),
  q: z.string().trim().max(120).optional(),
  status: z.nativeEnum(SupportTicketStatus).optional(),
  department: z.nativeEnum(SupportTicketDepartment).optional(),
  scope: z.enum(['mine', 'all']).default('mine'),
});

const createSchema = z.object({
  subject: z.string().trim().min(3).max(160),
  department: z.nativeEnum(SupportTicketDepartment),
  category: z.string().trim().min(2).max(100),
  description: z.string().trim().min(10).max(10_000),
  priority: z.nativeEnum(SupportTicketPriority).default(SupportTicketPriority.normal),
  relatedListingId: z.string().cuid().optional().nullable(),
  relatedPropertyId: z.string().cuid().optional().nullable(),
  relatedAgreementId: z.string().cuid().optional().nullable(),
  relatedTransactionId: z.string().cuid().optional().nullable(),
  relatedBookingId: z.string().cuid().optional().nullable(),
  relatedMaintenanceTicketId: z.string().cuid().optional().nullable(),
  preferredContactMethod: z.enum(['in_app', 'email']).default('in_app'),
});

export async function GET(request: NextRequest) {
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;

  const parsed = querySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams.entries()));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid support filters' }, { status: 400 });
  const { page, limit, q, status, department, scope } = parsed.data;
  const where = {
    ...(auth.user.role === 'admin' && scope === 'all' ? {} : { requesterId: auth.user.id }),
    ...(status ? { status } : {}),
    ...(department ? { department } : {}),
    ...(q ? { OR: [
      { reference: { contains: q, mode: 'insensitive' as const } },
      { subject: { contains: q, mode: 'insensitive' as const } },
      { description: { contains: q, mode: 'insensitive' as const } },
    ] } : {}),
  };
  const [tickets, total] = await Promise.all([
    prisma.supportTicket.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        assignedTo: { select: { id: true, fullName: true } },
        relatedListing: { select: { id: true, title: true } },
        _count: { select: { messages: true, attachments: true } },
      },
    }),
    prisma.supportTicket.count({ where }),
  ]);

  return NextResponse.json({
    success: true,
    data: tickets,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  });
}

async function canUseContext(userId: string, role: string, data: z.infer<typeof createSchema>) {
  if (role === 'admin') return true;
  const checks = await Promise.all([
    data.relatedListingId ? prisma.listing.findFirst({ where: { id: data.relatedListingId, OR: [{ ownerId: userId }, { agentId: userId }, { applications: { some: { tenantId: userId } } }] }, select: { id: true } }) : null,
    data.relatedPropertyId ? prisma.property.findFirst({ where: { id: data.relatedPropertyId, ownerId: userId }, select: { id: true } }) : null,
    data.relatedAgreementId ? prisma.agreement.findFirst({ where: { id: data.relatedAgreementId, OR: [{ tenantId: userId }, { landlordId: userId }, { agentId: userId }] }, select: { id: true } }) : null,
    data.relatedTransactionId ? prisma.transaction.findFirst({ where: { id: data.relatedTransactionId, OR: [{ payerId: userId }, { payeeId: userId }, { agentId: userId }] }, select: { id: true } }) : null,
    data.relatedBookingId ? prisma.booking.findFirst({ where: { id: data.relatedBookingId, guestId: userId }, select: { id: true } }) : null,
    data.relatedMaintenanceTicketId ? prisma.maintenanceTicket.findFirst({ where: { id: data.relatedMaintenanceTicketId, OR: [{ tenantId: userId }, { raisedBy: userId }] }, select: { id: true } }) : null,
  ]);
  const contexts = [data.relatedListingId, data.relatedPropertyId, data.relatedAgreementId, data.relatedTransactionId, data.relatedBookingId, data.relatedMaintenanceTicketId];
  const provided = contexts.filter(Boolean).length;
  return provided === 0 || checks.every((check, index) => !contexts[index] || !!check);
}

export async function POST(request: NextRequest) {
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;
  const body = await request.json().catch(() => null);
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten().fieldErrors }, { status: 400 });
  if (!await canUseContext(auth.user.id, auth.user.role, parsed.data)) {
    return NextResponse.json({ error: 'One or more related records are not accessible to this account.' }, { status: 403 });
  }

  const organisationId = await getPrimaryOrganisationId(auth.user.id);
  const reference = `PB-SUP-${new Date().getFullYear()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const ticket = await prisma.$transaction(async (tx) => {
    const created = await tx.supportTicket.create({
      data: {
        reference,
        requesterId: auth.user.id,
        requesterRole: auth.user.role,
        organisationId,
        ...parsed.data,
      },
    });
    await tx.supportMessage.create({ data: { ticketId: created.id, authorId: auth.user.id, body: parsed.data.description } });
    await tx.supportTicketActivity.create({ data: { ticketId: created.id, actorId: auth.user.id, kind: 'created', toStatus: 'open' } });
    await tx.notification.create({
      data: {
        userId: auth.user.id,
        type: 'system',
        title: 'Support request created',
        body: `${reference} is open. You can follow its conversation from Support.` ,
        data: { ticketId: created.id, reference, messageKey: 'ticket' },
      },
    });
    return created;
  });

  return NextResponse.json({ success: true, data: ticket }, { status: 201 });
}
