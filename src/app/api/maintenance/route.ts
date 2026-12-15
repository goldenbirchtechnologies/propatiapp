import { alertData } from '@/i18n/alert-data';
import { randomBytes } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { MaintenanceCategory, MaintenancePriority, Prisma } from '@prisma/client';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { getActiveAgentAssignment, hasAgentPermission } from '@/lib/agent-access';
import { findTenantFacilityLocation } from '@/lib/facility/access';
import { MAINTENANCE_SUBCATEGORIES, calculateServiceDeadlines, getApprovedServiceLevel, getTicketSlaState } from '@/lib/facility/maintenance';
import { maintenanceTicketFilters, tenantTicketWhere, ticketListInclude, ticketOrderBy } from '@/lib/facility/ticket-list';
import { canAccessOrgMaintenance, estateManagerMaintenanceWhere } from '@/lib/facility/org-access';
import { getMaintenanceStaffRecipientIds } from '@/lib/facility/notifications';

const categoryBySubcategory: Record<typeof MAINTENANCE_SUBCATEGORIES[number], MaintenanceCategory> = {
  plumbing: 'plumbing', electrical: 'electrical', hvac: 'other', structural: 'structural',
  roofing: 'structural', doors_windows: 'structural', appliances: 'other',
  water_supply: 'plumbing', drainage: 'plumbing', pest_control: 'plumbing',
  security: 'security', common_area: 'structural', other: 'other',
};

const createBody = z.object({
  title: z.string().trim().min(5).max(200),
  description: z.string().trim().min(10).max(5000),
  category: z.nativeEnum(MaintenanceCategory),
  subcategory: z.enum(MAINTENANCE_SUBCATEGORIES).optional(),
  priority: z.nativeEnum(MaintenancePriority),
  listingId: z.string().min(1).nullish(),
  spaceId: z.string().min(1).nullish(),
  unitId: z.string().min(1).nullish(),
  startedAt: z.string().datetime().nullish(),
  ongoing: z.boolean().nullish(),
  affectsOthers: z.boolean().nullish(),
  visibleDamage: z.boolean().nullish(),
  preferredAppointmentAt: z.string().datetime().nullish(),
  additionalInstructions: z.string().trim().max(2000).nullish(),
  evidenceIds: z.array(z.string().min(1)).max(5).optional().default([]),
  photoUrls: z.array(z.string().url()).max(5).optional().default([]),
  submissionKey: z.string().uuid().optional(),
}).refine((body) => !body.subcategory || body.category === categoryBySubcategory[body.subcategory], {
  path: ['category'], message: 'Category does not match the selected issue type',
});

const toDate = (value: string | null | undefined) => value ? new Date(value) : null;

export async function GET(request: NextRequest) {
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;
  const { user } = auth;
  try {
    const scopeWhere: Prisma.MaintenanceTicketWhereInput = {};
    if (user.role === 'landlord') scopeWhere.OR = [
      { listing: { ownerId: user.id } },
      { space: { property: { ownerId: user.id } } },
      { unit: { listing: { ownerId: user.id } } },
    ];
    else if (user.role === 'estate_manager') Object.assign(scopeWhere, await estateManagerMaintenanceWhere(user.id));
    else if (user.role === 'agent') {
      const now = new Date();
      const assignments = await prisma.agentAssignment.findMany({
        where: {
          agentId: user.id, status: 'active',
          OR: [{ effectiveFrom: null }, { effectiveFrom: { lte: now } }],
          AND: [{ OR: [{ effectiveUntil: null }, { effectiveUntil: { gt: now } }] }],
        }, select: { listingId: true, permissions: true },
      });
      const listingIds = assignments.filter((assignment) => hasAgentPermission(
        assignment.permissions, 'manage_maintenance_tickets', 'manage_maintenance',
      )).map((assignment) => assignment.listingId);
      scopeWhere.listingId = { in: listingIds };
    } else if (user.role !== 'admin' && user.role !== 'tenant') return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });

    const where = user.role === 'tenant'
      ? tenantTicketWhere(user.id, request.nextUrl.searchParams)
      : user.role === 'estate_manager'
        ? { AND: [scopeWhere, maintenanceTicketFilters(request.nextUrl.searchParams)] }
        : scopeWhere;
    const summaryWhere = user.role === 'tenant' ? { tenantId: user.id } : scopeWhere;

    const page = Math.max(1, Math.min(100000, Number(request.nextUrl.searchParams.get('page')) || 1));
    const limit = Math.max(1, Math.min(100, Number(request.nextUrl.searchParams.get('limit')) || 25));
    const now = new Date();
    const reportingDays = [30, 90, 365].includes(Number(request.nextUrl.searchParams.get('periodDays'))) ? Number(request.nextUrl.searchParams.get('periodDays')) : 90;
    const reportingStart = new Date(now.getTime() - reportingDays * 86_400_000);
    const [tickets, total, summaryRows, priorityRows, filteredStatusRows, overdueCount, optionRows, awaitingApprovalCount, expenditureSummary] = await Promise.all([
      prisma.maintenanceTicket.findMany({
        where, orderBy: ticketOrderBy(request.nextUrl.searchParams.get('sort')), skip: (page - 1) * limit, take: limit,
        include: ticketListInclude,
      }),
      prisma.maintenanceTicket.count({ where }),
      prisma.maintenanceTicket.groupBy({ by: ['status'], where: summaryWhere, _count: { _all: true } }),
      prisma.maintenanceTicket.groupBy({ by: ['priority'], where: summaryWhere, _count: { _all: true } }),
      prisma.maintenanceTicket.groupBy({ by: ['status'], where, _count: { _all: true } }),
      prisma.maintenanceTicket.count({
        where: { AND: [summaryWhere, { resolutionDueAt: { lt: now }, status: { notIn: ['resolved', 'closed'] } }] },
      }),
      user.role === 'tenant' ? prisma.$queryRaw<Array<{
        properties: string[]; units: string[]; categories: string[]; contractors: string[]; statuses: string[];
      }>>`
        SELECT
          array_remove(array_agg(DISTINCT COALESCE(sp.name, l.title, b.name, o.name)), NULL) AS properties,
          array_remove(array_agg(DISTINCT COALESCE(s.identifier, u.unit_number, s.name)), NULL) AS units,
          array_remove(array_agg(DISTINCT COALESCE(mt.subcategory, mt.category::text)), NULL) AS categories,
          array_remove(array_agg(DISTINCT ass.full_name), NULL) AS contractors,
          array_remove(array_agg(DISTINCT mt.status::text), NULL) AS statuses
        FROM maintenance_tickets mt
        LEFT JOIN listings l ON l.id = mt.listing_id
        LEFT JOIN spaces s ON s.id = mt.space_id
        LEFT JOIN properties sp ON sp.id = s.property_id
        LEFT JOIN units u ON u.id = mt.unit_id
        LEFT JOIN buildings b ON b.id = u.building_id
        LEFT JOIN organisations o ON o.id = u.organization_id
        LEFT JOIN users ass ON ass.id = mt.assigned_to
        WHERE mt.tenant_id = ${user.id}
      ` : Promise.resolve([]),
      user.role === 'estate_manager' ? prisma.maintenanceWorkOrder.count({ where: { ticket: { is: scopeWhere }, approvalStatus: 'pending' } }) : Promise.resolve(0),
      user.role === 'estate_manager' ? prisma.maintenanceWorkOrder.aggregate({ where: { ticket: { is: scopeWhere }, status: 'completed', completedAt: { gte: reportingStart } }, _sum: { finalCost: true } }) : Promise.resolve({ _sum: { finalCost: null } }),
    ]);
    const counts = { open: 0, progress: 0, awaiting: 0, resolved: 0 };
    let inProgressCount = 0;
    for (const row of summaryRows) {
      if (row.status === 'open') counts.open += row._count._all;
      else if (row.status === 'assigned' || row.status === 'in_progress') {
        counts.progress += row._count._all;
        if (row.status === 'in_progress') inProgressCount = row._count._all;
      }
      else if (row.status === 'resolved') counts.awaiting += row._count._all;
      else if (row.status === 'closed') counts.resolved += row._count._all;
    }
    const urgentCount = priorityRows.find((row) => row.priority === 'urgent')?._count._all ?? 0;
    const statusCounts = { open: 0, assigned: 0, in_progress: 0, resolved: 0, closed: 0 };
    for (const row of filteredStatusRows) statusCounts[row.status] = row._count._all;
    const sorted = (values?: string[]) => (values ?? []).sort((a, b) => a.localeCompare(b));
    const filterOptions = {
      properties: sorted(optionRows[0]?.properties),
      units: sorted(optionRows[0]?.units),
      categories: sorted(optionRows[0]?.categories),
      contractors: sorted(optionRows[0]?.contractors),
      statuses: sorted(optionRows[0]?.statuses),
    };
    return NextResponse.json({
      success: true,
      data: tickets.map((ticket) => ({ ...ticket, slaState: getTicketSlaState(ticket) })),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      summary: {
        all: counts.open + counts.progress + counts.awaiting + counts.resolved,
        totalOpen: counts.open + counts.progress,
        newRequests: counts.open,
        inProgress: inProgressCount,
        overdue: overdueCount,
        urgent: urgentCount,
        awaitingApproval: awaitingApprovalCount,
        expenditure: Number(expenditureSummary._sum.finalCost ?? 0),
        reportingDays,
        awaitingVerification: counts.awaiting,
        ...counts,
      },
      statusCounts,
      filterOptions,
    }, {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (error) {
    console.error('[GET /api/maintenance] failed', error);
    return NextResponse.json({ error: 'Maintenance requests are temporarily unavailable' }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;
  const { user } = auth;
  try {
    const body = createBody.parse(await request.json());
    if (body.submissionKey) {
      const existing = await prisma.maintenanceTicket.findUnique({ where: { submissionKey: body.submissionKey } });
      if (existing) return existing.raisedBy === user.id
        ? NextResponse.json({ success: true, data: existing })
        : NextResponse.json({ error: 'Submission key already used' }, { status: 409 });
    }

    let listingId = body.listingId ?? null;
    let spaceId = body.spaceId ?? null;
    let unitId = body.unitId ?? null;
    let propertyId: string | null = null;
    let orgId: string | null = null;
    if (user.role === 'tenant') {
      if (!listingId && !spaceId && !unitId) return NextResponse.json({ error: 'Select a registered property or unit' }, { status: 400 });
      const location = await findTenantFacilityLocation(user.id, { listingId, spaceId, unitId });
      if (!location) return NextResponse.json({ error: 'You cannot submit a request for this property or unit' }, { status: 403 });
      listingId = location.listingId;
      spaceId = location.spaceId;
      unitId = location.unitId;
      propertyId = location.propertyId;
      if (body.photoUrls.length) return NextResponse.json({ error: 'Upload evidence through the secure upload control' }, { status: 400 });
    } else if (listingId) {
      const listing = await prisma.listing.findUnique({
        where: { id: listingId },
        select: { ownerId: true, propertyId: true, spaceId: true, orgListings: { select: { orgId: true } } },
      });
      if (!listing) return NextResponse.json({ error: 'Listing not found' }, { status: 404 });
      if (user.role === 'agent') {
        const assignment = await getActiveAgentAssignment(user.id, listingId);
        if (!assignment || !hasAgentPermission(assignment.permissions, 'manage_maintenance_tickets', 'manage_maintenance')) {
          return NextResponse.json({ error: 'Your assignment does not include maintenance permission' }, { status: 403 });
        }
      } else if (user.role === 'landlord') {
        if (listing.ownerId !== user.id) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
      } else if (user.role === 'estate_manager') {
        let authorisedOrgId: string | null = null;
        for (const org of listing.orgListings) {
          if (await canAccessOrgMaintenance(user.id, org.orgId, listingId, 'create')) {
            authorisedOrgId = org.orgId;
            break;
          }
        }
        if (!authorisedOrgId) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
        orgId = authorisedOrgId;
      } else if (user.role !== 'admin') {
        return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
      }
      propertyId = listing.propertyId;
      spaceId = listing.spaceId;
      unitId = null;
      orgId ??= listing.orgListings[0]?.orgId ?? null;
    } else return NextResponse.json({ error: 'Select a property or unit' }, { status: 400 });

    if (listingId && !orgId) {
      orgId = (await prisma.orgListing.findFirst({ where: { listingId }, select: { orgId: true } }))?.orgId ?? null;
    }
    if (unitId && !orgId) {
      orgId = (await prisma.unit.findUnique({ where: { id: unitId }, select: { organizationId: true } }))?.organizationId ?? null;
    }
    const evidenceIds = [...new Set(body.evidenceIds)];
    if (evidenceIds.length !== body.evidenceIds.length) return NextResponse.json({ error: 'Duplicate evidence selected' }, { status: 400 });
    if (evidenceIds.length) {
      const count = await prisma.facilityEvidence.count({
        where: { id: { in: evidenceIds }, ownerId: user.id, kind: 'maintenance', ticketId: null, incidentId: null, deletedAt: null },
      });
      if (count !== evidenceIds.length) return NextResponse.json({ error: 'Evidence is unavailable or belongs to another user' }, { status: 403 });
    }

    const createdAt = new Date();
    const deadlines = calculateServiceDeadlines(await getApprovedServiceLevel(propertyId, body.priority), createdAt);
    const reference = `MNT-${createdAt.getUTCFullYear()}-${randomBytes(6).toString('hex').toUpperCase()}`;
    const staffIds = await getMaintenanceStaffRecipientIds({
      id: '', orgId, listingId, spaceId, unitId,
      tenantId: user.role === 'tenant' ? user.id : null, raisedBy: user.id, assignedTo: null,
    });
    const ticket = await prisma.$transaction(async (tx) => {
      const saved = await tx.maintenanceTicket.create({ data: {
        reference, title: body.title, description: body.description, category: body.category,
        subcategory: body.subcategory ?? null, priority: body.priority, status: 'open',
        raisedBy: user.id, tenantId: user.role === 'tenant' ? user.id : null,
        listingId, spaceId, unitId, orgId, startedAt: toDate(body.startedAt), ongoing: body.ongoing ?? null,
        affectsOthers: body.affectsOthers ?? null, visibleDamage: body.visibleDamage ?? null,
        preferredAppointmentAt: toDate(body.preferredAppointmentAt),
        additionalInstructions: body.additionalInstructions ?? null,
        photoUrls: user.role === 'tenant' ? [] : body.photoUrls,
        submissionKey: body.submissionKey ?? null, createdAt, ...deadlines,
      } });
      await tx.maintenanceActivity.create({ data: { ticketId: saved.id, actorId: user.id, kind: 'submitted' } });
      if (evidenceIds.length) {
        const updated = await tx.facilityEvidence.updateMany({
          where: { id: { in: evidenceIds }, ownerId: user.id, ticketId: null, incidentId: null, deletedAt: null, kind: 'maintenance' },
          data: { ticketId: saved.id },
        });
        if (updated.count !== evidenceIds.length) throw new Error('Evidence changed during submission');
      }
      if (user.role === 'tenant') await tx.notification.create({ data: {
        userId: user.id, type: 'maintenance', title: 'Maintenance request received',
        body: `${reference} was submitted. You can follow updates in Maintenance Requests.`,
        data: { ticketId: saved.id, reference, messageKey: 'repair' },
      } });
      if (staffIds.length) await tx.notification.createMany({ data: staffIds.map((userId) => ({
        userId, type: 'maintenance',
        title: body.priority === 'urgent' ? 'Urgent maintenance response required' : 'Maintenance request submitted',
        body: body.priority === 'urgent' ? `${reference} is marked urgent. Review the safety risk and dispatch path now.` : `${reference} needs review.`,
        data: { alert: alertData(body.priority === 'urgent' ? 'urgent' : 'repair', { reference }), ticketId: saved.id, reference, priority: body.priority, escalated: body.priority === 'urgent' },
      })) });
      return saved;
    });
    return NextResponse.json({ success: true, data: ticket }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Validation error', details: error.flatten() }, { status: 400 });
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return NextResponse.json({ error: 'Request already submitted. Refresh your list.' }, { status: 409 });
    }
    console.error('[POST /api/maintenance] failed', error);
    return NextResponse.json({ error: 'The request could not be saved. Please try again.' }, { status: 503 });
  }
}
