import { alertData } from '@/i18n/alert-data';
import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { createMaintenanceTicketSchema } from '@/lib/validators';
import { prisma } from '@/lib/prisma';
import { canAccessOrgMaintenance, orgMaintenanceListingScope } from '@/lib/facility/org-access';
import { z } from 'zod';
import { notificationService } from '@/lib/notification-service';
import { randomBytes } from 'node:crypto';

const ticketFilterSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  sort: z.enum(['createdAt', 'updatedAt', 'title', 'priority', 'status']).optional(),
  order: z.enum(['asc', 'desc']).default('desc'),
  status: z.enum(['open', 'assigned', 'in_progress', 'resolved', 'closed']).optional(),
  category: z.enum(['plumbing', 'electrical', 'structural', 'security', 'cleaning', 'other']).optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  listingId: z.string().min(1).optional(),
  buildingId: z.string().min(1).optional(),
  assignedTo: z.string().min(1).optional(),
});

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  const { id } = await params;

  try {
    const scope = await orgMaintenanceListingScope(user.id, id, 'view');
    if (!scope) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });

    const searchParams = request.nextUrl.searchParams;
    const paramsObj = Object.fromEntries(searchParams.entries());
    const validated = ticketFilterSchema.parse(paramsObj);

    const { page, limit, sort, order, ...filters } = validated;
    const skip = (page - 1) * limit;
    const take = limit;

    const where: Record<string, unknown> = { orgId: id };
    if (!scope.all) where.listingId = { in: scope.listingIds };

    if (filters.status) where.status = filters.status;
    if (filters.category) where.category = filters.category;
    if (filters.priority) where.priority = filters.priority;
    if (filters.listingId) {
      if (!scope.all && !scope.listingIds.includes(filters.listingId)) {
        return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
      }
      where.listingId = filters.listingId;
    }
    if (filters.buildingId) where.buildingId = filters.buildingId;
    if (filters.assignedTo) where.assignedTo = filters.assignedTo;

    const orderBy: Record<string, string> = { [sort ?? 'createdAt']: order };

    const [tickets, total] = await Promise.all([
      prisma.maintenanceTicket.findMany({
        where,
        orderBy,
        skip,
        take,
        include: {
          listing: { select: { id: true, title: true, address: true } },
          building: { select: { id: true, name: true, reference: true } },
          tenant: { select: { id: true, fullName: true, email: true, phone: true } },
          raisedByUser: { select: { id: true, fullName: true, email: true } },
          assignedToUser: { select: { id: true, fullName: true, email: true, avatarUrl: true } },
        },
      }),
      prisma.maintenanceTicket.count({ where }),
    ]);

    return NextResponse.json({
      success: true,
      data: tickets,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) {
    console.error('Org Tickets GET error:', error);
    if (error instanceof Error && error.name === 'ZodError') {
      return NextResponse.json({ error: 'Invalid query parameters', details: error }, { status: 400 });
    }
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
    const org = await prisma.organisation.findUnique({
      where: { id },
      select: { ownerId: true },
    });

    if (!org) {
      return NextResponse.json({ error: 'Organization not found' }, { status: 404 });
    }

    const body = await request.json();
    const validated = createMaintenanceTicketSchema.parse({ ...body, orgId: id, raisedBy: user.id });
    if (validated.photoUrls?.length) {
      return NextResponse.json({ error: 'Attach files through secure evidence upload, not external URLs' }, { status: 400 });
    }

    if (validated.unitId) {
      const unit = await prisma.unit.findFirst({ where: { id: validated.unitId, organizationId: id }, select: { id: true, buildingId: true } });
      if (!unit) return NextResponse.json({ error: 'Unit not found in organisation.' }, { status: 404 });
      if (validated.buildingId && validated.buildingId !== unit.buildingId) return NextResponse.json({ error: 'The selected building does not contain this unit.' }, { status: 400 });
      const unitListing = await prisma.listing.findFirst({ where: { unitId: unit.id, orgListings: { some: { orgId: id } } }, select: { id: true }, orderBy: { createdAt: 'desc' } });
      if (validated.listingId && validated.listingId !== unitListing?.id) return NextResponse.json({ error: 'The selected listing does not belong to this unit.' }, { status: 400 });
      validated.buildingId = unit.buildingId || undefined;
      validated.listingId = unitListing?.id || undefined;
    }

    if (validated.buildingId) {
      const building = await prisma.building.findFirst({
        where: {
          id: validated.buildingId,
          organizationId: id,
          isArchived: false,
        },
        select: { id: true, name: true, estateListingId: true },
      });
      if (!building) {
        return NextResponse.json({ error: 'Building not found in organization' }, { status: 404 });
      }
      if (building.estateListingId && validated.listingId && building.estateListingId !== validated.listingId && !validated.unitId) {
        return NextResponse.json({ error: 'The building does not belong to the selected estate.' }, { status: 400 });
      }
      if (!validated.listingId && building.estateListingId) {
        validated.listingId = building.estateListingId;
      }
    }

    // A building can supply its estate listing, so check the final listing after resolution.
    if (validated.listingId) {
      const orgListing = await prisma.orgListing.findUnique({
        where: { orgId_listingId: { orgId: id, listingId: validated.listingId } },
      });
      if (!orgListing) {
        return NextResponse.json({ error: 'Listing not found in organization' }, { status: 404 });
      }
    }

    if (!await canAccessOrgMaintenance(user.id, id, validated.listingId ?? null, 'create')) {
      return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    }
    if (validated.assignedTo && !await canAccessOrgMaintenance(user.id, id, validated.listingId ?? null, 'assign')) {
      return NextResponse.json({ error: 'FORBIDDEN: Cannot assign tickets for this property' }, { status: 403 });
    }

    // Verify tenant belongs to org's listings if provided (check agreements)
    if (validated.tenantId) {
      if (!validated.listingId) return NextResponse.json({ error: 'Select a property for this tenant' }, { status: 400 });
      const agreement = await prisma.agreement.findFirst({
        where: {
          tenantId: validated.tenantId,
          listingId: validated.listingId,
          listing: { orgListings: { some: { orgId: id } } },
          status: 'fully_signed',
          AND: [
            { OR: [{ startDate: null }, { startDate: { lte: new Date() } }] },
            { OR: [{ endDate: null }, { endDate: { gte: new Date() } }] },
          ],
        },
      });
      if (!agreement) {
        return NextResponse.json({ error: 'Tenant not found in organization listings' }, { status: 404 });
      }
    }

    // Verify assignedTo is an org member with maintenance role if provided
    if (validated.assignedTo) {
      const assignee = await prisma.orgMember.findFirst({
        where: { orgId: id, userId: validated.assignedTo, status: 'active', role: 'maintenance' },
      });
      if (!assignee || !await canAccessOrgMaintenance(validated.assignedTo, id, validated.listingId ?? null, 'view')) {
        return NextResponse.json({ error: 'Assigned user must be an active maintenance member' }, { status: 400 });
      }
    }

    const createdAt = new Date();
    const reference = `MNT-${createdAt.getUTCFullYear()}-${randomBytes(6).toString('hex').toUpperCase()}`;
    const ticket = await prisma.$transaction(async (tx) => {
      const saved = await tx.maintenanceTicket.create({
        data: { ...validated, raisedBy: user.id, reference, status: 'open', photoUrls: validated.photoUrls ?? [], createdAt },
        include: {
          listing: { select: { id: true, title: true, address: true } },
          building: { select: { id: true, name: true, reference: true } },
          raisedByUser: { select: { id: true, fullName: true, email: true } },
          assignedToUser: { select: { id: true, fullName: true, email: true, avatarUrl: true } },
        },
      });
      await tx.maintenanceActivity.create({ data: { ticketId: saved.id, actorId: user.id, kind: 'submitted' } });
      if (saved.unitId && saved.buildingId) await tx.buildingActivity.create({ data: { buildingId: saved.buildingId, actorId: user.id, action: 'unit.maintenance.created', summary: `${reference} was opened for the unit.`, metadata: { unitId: saved.unitId, ticketId: saved.id } } });
      if (validated.tenantId) await tx.notification.create({ data: {
        userId: validated.tenantId, type: 'maintenance', title: 'Maintenance request received',
        body: `${reference} was opened for your property.`, data: { alert: alertData('opened', { reference }), ticketId: saved.id, reference },
      } });
      return saved;
    });

    // Notify assigned user and org managers
    const managerIds = await prisma.orgMember.findMany({
      where: { orgId: id, status: 'active', role: { in: ['manager', 'maintenance'] } },
      select: { userId: true },
    });
    const visibleManagerIds = (await Promise.all(managerIds.map(async (member) =>
      member.userId && await canAccessOrgMaintenance(member.userId, id, ticket.listingId, 'view') ? member.userId : null,
    ))).filter((memberId): memberId is string => !!memberId);
    const notifyUserIds = [...new Set([validated.assignedTo, ...visibleManagerIds].filter((value): value is string => !!value))];

    if (notifyUserIds.length > 0) {
      notificationService.notifyUsersForEvent({
        userIds: notifyUserIds,
        type: 'maintenance',
        event: { name: 'repairCreated', property: ticket.building?.name || ticket.listing?.title || '', priority: validated.priority },
        actionUrl: `/dashboard/estate-manager/maintenance/${ticket.id}`,
        metadata: { ticketId: ticket.id, listingId: ticket.listingId, buildingId: ticket.buildingId },
        channels: ['inapp'],
      }).catch(() => undefined);
    }

    return NextResponse.json({ success: true, data: ticket }, { status: 201 });
  } catch (error) {
    console.error('Org Tickets POST error:', error);
    if (error instanceof Error && error.name === 'ZodError') {
      return NextResponse.json({ error: 'Invalid request body', details: error }, { status: 400 });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
