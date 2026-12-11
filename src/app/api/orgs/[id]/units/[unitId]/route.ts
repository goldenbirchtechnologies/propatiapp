import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { unitListingScope } from '@/lib/unit-detail';
import { getOrgPropertyAccess } from '@/lib/org-property-access';
import { publicationIssues } from '@/lib/public-listing';
import { orgMaintenanceListingScope } from '@/lib/facility/org-access';

const updateUnitSchema = z.object({
  action: z.enum(['archive']).optional(),
  buildingId: z.string().min(1).nullable().optional(),
  buildingName: z.string().optional(),
  unitNumber: z.string().trim().min(1).max(40).optional(),
  floor: z.number().int().min(-10).max(200).nullable().optional(),
  bedrooms: z.number().int().min(0).max(50).optional(),
  bathrooms: z.number().int().min(0).max(50).optional(),
  sizeSqm: z.number().positive().max(100000).nullable().optional(),
  cautionDeposit: z.number().nonnegative().nullable().optional(),
  serviceCharge: z.number().nonnegative().nullable().optional(),
  status: z.enum(['AVAILABLE', 'RENTED', 'MAINTENANCE', 'UNAVAILABLE']).optional(),
  occupancy: z.enum(['VACANT', 'OCCUPIED', 'NOTICE_GIVEN']).optional(),
  rent: z.number().nonnegative().optional(),
  listingType: z.enum(['rent', 'sale', 'short_let', 'share', 'commercial']).optional(),
  pricePeriod: z.enum(['night', 'month', 'year', 'total']).optional(),
  unitCategory: z.string().trim().min(2).max(80).optional(),
  rentalArrangement: z.enum(['long_term', 'shortlet', 'room_share', 'bed_space', 'commercial_lease', 'hospitality']).optional(),
  listingMethod: z.enum(['single_unit', 'multi_arrangement', 'room_or_bed', 'booking_calendar']).optional(),
  occupancyModel: z.enum(['long_term', 'shortlet', 'room_share', 'hotel', 'commercial']).optional(),
  occupancyState: z.enum(['vacant', 'occupied', 'reserved', 'available', 'checked_in', 'checked_out', 'cleaning', 'partially_occupied', 'fully_occupied', 'under_maintenance', 'leased', 'out_of_service']).optional(),
  categoryAttributes: z.record(z.string(), z.unknown()).optional(),
  parentUnitId: z.string().cuid().nullable().optional(),
});

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string; unitId: string }> }) {
  const auth = await withAuth(request, ['estate_manager', 'admin']);
  if (auth instanceof NextResponse) return auth;
  const { id, unitId } = await params;
  const access = await getOrgPropertyAccess(auth.user, id, 'view');
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  const unit = await prisma.unit.findFirst({ where: { id: unitId, organizationId: id }, include: {
    currentTenant: { select: { id: true, fullName: true, email: access.canManage, phone: access.canManage } },
    listing: { select: { id: true, title: true, address: true, area: true, state: true } },
    building: { select: { id: true, name: true, reference: true, category: true, country: true, lga: true, landmark: true, postalCode: true, streetAddress: true, houseNumber: true, city: true, state: true, isArchived: true, operationalStatus: true, assignedManagerId: true, responsibleStaff: true, utilities: true, sharedAmenities: true, facilities: true, coordinates: true, estate: { select: { id: true, title: true } } } },
    images: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] },
  } });
  if (!unit) return NextResponse.json({ error: 'Unit not found' }, { status: 404 });
  const listingScope = unitListingScope(unitId, unit.listingId);
  const maintenanceScope = auth.user.role === 'admin' ? { all: true, listingIds: [] as string[] } : await orgMaintenanceListingScope(auth.user.id, id, 'view');
  const member = await prisma.orgMember.findUnique({ where: { orgId_userId: { orgId: id, userId: auth.user.id } }, select: { role: true, status: true } });
  const canViewFinancials = access.canManage || (member?.status === 'active' && member.role === 'accountant');
  const [listings, tickets, transactions, schedules, viewings, documents, inspections, activity, manager, currentAgreement, inventory] = await Promise.all([
    prisma.listing.findMany({ where: listingScope, select: { id: true, unitId: true, ownerId: true, title: true, description: true, status: true, listingType: true, propertyType: true, price: true, pricePeriod: true, guestsCount: true, bedsCount: true, availableFrom: true, publishedAt: true, expiresAt: true, address: true, area: true, state: true, city: true, amenities: true, viewsCount: true, images: { select: { id: true, url: true, isCover: true, sortOrder: true }, orderBy: { sortOrder: 'asc' }, take: 20 }, owner: { select: { fullName: true, email: true, phone: true } }, agent: { select: { fullName: true, email: true, phone: true } }, verification: { select: { overallStatus: true } } }, orderBy: { createdAt: 'desc' } }),
    maintenanceScope ? prisma.maintenanceTicket.findMany({ where: { orgId: id, OR: [{ unitId }, { unitId: null, listing: listingScope }], ...(maintenanceScope.all ? {} : { listingId: { in: maintenanceScope.listingIds } }) }, select: { id: true, reference: true, title: true, category: true, priority: true, status: true, createdAt: true, resolvedAt: true, preferredAppointmentAt: true, assignedToUser: { select: { fullName: true } } }, orderBy: { createdAt: 'desc' }, take: 30 }) : Promise.resolve([]),
    canViewFinancials ? prisma.transaction.findMany({ where: { listing: listingScope }, select: { id: true, reference: true, amount: true, currency: true, type: true, status: true, paidAt: true, createdAt: true, description: true }, orderBy: { createdAt: 'desc' }, take: 30 }) : Promise.resolve([]),
    canViewFinancials ? prisma.rentSchedule.findMany({ where: { agreement: { listing: listingScope } }, select: { id: true, agreementId: true, dueDate: true, amount: true, status: true }, orderBy: { dueDate: 'asc' } }) : Promise.resolve([]),
    prisma.agentViewing.findMany({ where: { unitId }, select: { id: true, title: true, appointmentType: true, startAt: true, endAt: true, status: true, meetingType: true, agent: { select: { fullName: true } } }, orderBy: { startAt: 'desc' }, take: 30 }),
    unit.buildingId ? prisma.buildingDocument.findMany({ where: { buildingId: unit.buildingId, unitId, ...(access.canManage ? {} : { accessLevel: 'org_view' }) }, select: { id: true, name: true, type: true, mimeType: true, createdAt: true, uploadedById: true }, orderBy: { createdAt: 'desc' }, take: 30 }) : Promise.resolve([]),
    unit.buildingId ? prisma.buildingInspection.findMany({ where: { buildingId: unit.buildingId, unitId }, select: { id: true, title: true, inspectionType: true, conditionRating: true, scheduledFor: true, completedAt: true, status: true, inspectorName: true, notes: true }, orderBy: { createdAt: 'desc' }, take: 30 }) : Promise.resolve([]),
    unit.buildingId ? prisma.buildingActivity.findMany({ where: { buildingId: unit.buildingId, metadata: { path: ['unitId'], equals: unitId } }, select: { id: true, action: true, summary: true, actorId: true, createdAt: true }, orderBy: { createdAt: 'desc' }, take: 100 }) : Promise.resolve([]),
    unit.building?.assignedManagerId ? prisma.user.findUnique({ where: { id: unit.building.assignedManagerId }, select: { fullName: true } }) : Promise.resolve(null),
    canViewFinancials && unit.currentTenantId ? prisma.agreement.findFirst({ where: { listing: listingScope, tenantId: unit.currentTenantId, type: { not: 'sale' }, status: 'fully_signed', OR: [{ endDate: null }, { endDate: { gte: new Date() } }] }, select: { id: true, status: true, rentAmount: true, rentPeriod: true, cautionDeposit: true, startDate: true, endDate: true }, orderBy: { createdAt: 'desc' } }) : Promise.resolve(null),
    prisma.unitInventoryItem.findMany({ where: { unitId }, select: { id: true, name: true, category: true, quantity: true, condition: true, serialNumber: true, acquiredAt: true, replacementNotes: true }, orderBy: [{ category: 'asc' }, { name: 'asc' }], take: 100 }),
  ]);
  const publication = await Promise.all(listings.map(async (listing) => {
    const [otherActive, subscription] = await Promise.all([
      prisma.listing.count({ where: { unitId, status: 'active', id: { not: listing.id } } }),
      prisma.userSubscription.findFirst({ where: { userId: listing.ownerId, status: 'active' }, include: { plan: { select: { maxListings: true, name: true } } }, orderBy: { createdAt: 'desc' } }),
    ]);
    const activeByOwner = subscription?.plan && subscription.plan.maxListings > 0
      ? await prisma.listing.count({ where: { ownerId: listing.ownerId, status: 'active', id: { not: listing.id } } })
      : 0;
    const readinessIssues = [
      ...publicationIssues(listing),
      ...(!listing.images.length ? ['Add at least one listing photograph.'] : []),
      ...(listing.unitId !== unitId ? ['Link this listing to the registered unit.'] : []),
      ...(!unit.building || unit.building.isArchived || unit.building.operationalStatus !== 'operational' || unit.occupancy !== 'VACANT' || unit.status !== 'AVAILABLE' || !['vacant', 'available'].includes(unit.occupancyState) ? ['Make the unit vacant and available in an operational building.'] : []),
      ...(['rejected', 'frozen'].includes(listing.verification?.overallStatus || '') ? ['Resolve listing verification before publication.'] : []),
      ...(listing.status !== 'active' && otherActive ? ['Another listing for this unit is already published.'] : []),
      ...(listing.status !== 'active' && subscription?.plan && subscription.plan.maxListings > 0 && activeByOwner >= subscription.plan.maxListings ? [`Active listing limit reached for the ${subscription.plan.name} plan.`] : []),
    ];
    // Seven shared field checks plus photo, unit, availability, verification,
    // active listing and subscription checks; shortlets and rent add their terms.
    const readinessTotal = 13 + (listing.listingType === 'short_let' ? 2 : listing.listingType === 'rent' ? 1 : 0);
    const { ownerId: _ownerId, owner: _owner, agent: _agent, ...publicListing } = listing;
    return { ...publicListing, imageCount: listing.images.length, readinessIssues, readinessTotal, readinessPercent: Math.round(Math.max(0, readinessTotal - readinessIssues.length) / readinessTotal * 100) };
  }));
  const shortletListingIds = listings.filter((listing) => listing.listingType === 'short_let').map((listing) => listing.id);
  const localToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const shortlet = shortletListingIds.length ? await (async () => {
    const listingId = { in: shortletListingIds };
    const [currentStays, upcomingReservations, pendingRequests, nextBooking, openTurnovers] = await Promise.all([
      prisma.booking.count({ where: { listingId, status: 'confirmed', checkIn: { lte: localToday }, checkOut: { gt: localToday } } }),
      prisma.booking.count({ where: { listingId, status: 'confirmed', checkIn: { gt: localToday } } }),
      prisma.booking.count({ where: { listingId, status: 'pending', checkOut: { gt: localToday } } }),
      prisma.booking.findFirst({ where: { listingId, status: 'confirmed', checkIn: { gt: localToday } }, select: { checkIn: true }, orderBy: { checkIn: 'asc' } }),
      prisma.turnoverTask.count({ where: { OR: [{ listingId }, { booking: { listingId } }], status: { in: ['pending', 'assigned', 'in_progress'] } } }),
    ]);
    return { currentStays, upcomingReservations, pendingRequests, nextCheckIn: nextBooking?.checkIn || null, openTurnovers };
  })() : null;
  const actorIds = [...new Set([...activity.flatMap((event) => event.actorId ? [event.actorId] : []), ...documents.map((document) => document.uploadedById)])];
  const actors = actorIds.length ? await prisma.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, fullName: true } }) : [];
  const actorNames = new Map(actors.map((actor) => [actor.id, actor.fullName]));
  return NextResponse.json({ success: true, data: { ...unit, listings: publication, canManage: access.canManage, canViewFinancials, workspace: {
    tickets, transactions: transactions.map((transaction) => ({ ...transaction, amount: transaction.amount.toString() })), schedules, viewings, currentAgreement,
    documents: documents.map(({ uploadedById, ...document }) => ({ ...document, uploadedByName: actorNames.get(uploadedById) || null })), inspections, inventory, shortlet,
    activity: activity.map((event) => ({ id: event.id, action: event.action, summary: event.summary, createdAt: event.createdAt, actorName: event.actorId ? actorNames.get(event.actorId) || null : null })),
    managerName: manager?.fullName || null,
  } } });
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; unitId: string }> }
) {
  const auth = await withAuth(request, ['estate_manager', 'admin']);
  if (auth instanceof NextResponse) return auth;
  const { id, unitId } = await params;
  const access = await getOrgPropertyAccess(auth.user, id, 'manage');
  if (!access.allowed) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  try {
    const unit = await prisma.unit.findFirst({
      where: { id: unitId, organizationId: id },
      select: {
        id: true,
        unitNumber: true,
        buildingId: true,
        currentTenantId: true,
        rentalArrangement: true,
        unitCategory: true,
        status: true,
        occupancy: true,
        occupancyState: true,
      },
    });

    if (!unit) {
      return NextResponse.json({ error: 'Unit not found' }, { status: 404 });
    }

    const body = await request.json();
    const validated = updateUnitSchema.safeParse(body);
    if (!validated.success) {
      return NextResponse.json({ error: 'Invalid request body', details: validated.error }, { status: 400 });
    }

    if (validated.data.parentUnitId === unitId) {
      return NextResponse.json({ error: 'A unit cannot be its own parent' }, { status: 400 });
    }
    if (validated.data.parentUnitId) {
      const parent = await prisma.unit.findFirst({ where: { id: validated.data.parentUnitId, organizationId: id }, select: { id: true } });
      if (!parent) return NextResponse.json({ error: 'Parent unit not found in this organisation' }, { status: 400 });
    }
    if ((validated.data.rentalArrangement && validated.data.rentalArrangement !== unit.rentalArrangement || validated.data.unitCategory && validated.data.unitCategory !== unit.unitCategory) && unit.currentTenantId) {
      return NextResponse.json({ error: 'Classification cannot change while an active tenant is assigned. End the tenancy first.' }, { status: 409 });
    }

    let buildingName = validated.data.buildingName;
    if (validated.data.buildingId !== undefined) {
      if (validated.data.buildingId) {
        const building = await prisma.building.findFirst({
          where: { id: validated.data.buildingId, organizationId: id, isArchived: false },
          select: { id: true, name: true },
        });
        if (!building) {
          return NextResponse.json({ error: 'Building not found in this organisation' }, { status: 400 });
        }
        buildingName = building.name;
      }
    }

    const { action, ...fields } = validated.data;
    const data: Record<string, unknown> = {
      ...fields,
      ...(buildingName !== undefined ? { buildingName } : {}),
    };

    if (action === 'archive') {
      data.status = 'UNAVAILABLE';
      data.occupancyState = 'out_of_service';
      data.isListed = false;
    }

    const nextBuildingId = fields.buildingId === undefined ? unit.buildingId : fields.buildingId;
    const nextUnitNumber = fields.unitNumber || unit.unitNumber;
    if (nextBuildingId && !action) {
      const duplicate = await prisma.unit.findFirst({
        where: {
          organizationId: id,
          buildingId: nextBuildingId,
          unitNumber: { equals: nextUnitNumber, mode: 'insensitive' },
          NOT: { id: unitId },
        },
        select: { id: true },
      });
      if (duplicate) {
        return NextResponse.json(
          { error: `Unit ${nextUnitNumber} already exists in the selected building.` },
          { status: 409 },
        );
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM units WHERE id = ${unitId} FOR UPDATE`;
      const current = await tx.unit.findUniqueOrThrow({ where: { id: unitId }, select: { status: true, occupancy: true, occupancyState: true } });
      const unavailable = action === 'archive' || (fields.status ?? current.status) !== 'AVAILABLE' || (fields.occupancy ?? current.occupancy) !== 'VACANT' || !['vacant', 'available'].includes(fields.occupancyState ?? current.occupancyState);
      if (unavailable) {
        data.isListed = false;
        await tx.listing.updateMany({ where: { unitId, status: 'active' }, data: { status: 'suspended' } });
      }
      const result = await tx.unit.update({
        where: { id: unitId },
        data,
        include: {
          currentTenant: {
            select: { id: true, fullName: true, email: true, phone: true },
          },
          listing: {
            select: { id: true, title: true, address: true },
          },
          building: {
            select: { id: true, name: true, reference: true },
          },
        },
      });
      if (result.buildingId) {
        await tx.buildingActivity.create({
          data: {
            buildingId: result.buildingId,
            actorId: auth.user.id,
            action: action ? 'unit.archived' : 'unit.updated',
            summary: action
              ? `Unit ${result.unitNumber} was archived from active availability.`
              : `Unit ${result.unitNumber} details were updated.`,
            metadata: { unitId },
          },
        });
      }
      return result;
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    console.error('Units PATCH error:', error);
    if ((error as { code?: string })?.code === 'P2002') {
      return NextResponse.json(
        { error: 'That unit number already exists in this building.' },
        { status: 409 },
      );
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; unitId: string }> },
) {
  const auth = await withAuth(request, ['estate_manager', 'admin']);
  if (auth instanceof NextResponse) return auth;
  const { id, unitId } = await params;
  const access = await getOrgPropertyAccess(auth.user, id, 'manage');
  if (!access.allowed) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const unit = await prisma.unit.findFirst({
    where: { id: unitId, organizationId: id },
    select: {
      id: true,
      unitNumber: true,
      buildingId: true,
      currentTenantId: true,
      _count: {
        select: {
          utilityAllocations: true,
          agentLeads: true,
          agentViewings: true,
          listings: true,
          images: true,
        },
      },
    },
  });
  if (!unit) {
    return NextResponse.json({ error: 'Unit not found' }, { status: 404 });
  }

  const dependencies = Object.values(unit._count).reduce((sum, value) => sum + value, 0);
  if (unit.currentTenantId || dependencies > 0) {
    return NextResponse.json(
      {
        error: 'This unit has tenancy or linked records and cannot be deleted. Archive it instead so its history remains intact.',
      },
      { status: 409 },
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.unit.delete({ where: { id: unitId } });
    if (unit.buildingId) {
      await tx.buildingActivity.create({
        data: {
          buildingId: unit.buildingId,
          actorId: auth.user.id,
          action: 'unit.deleted',
          summary: `Unused unit ${unit.unitNumber} was permanently deleted.`,
          metadata: { unitId },
        },
      });
    }
  });

  return NextResponse.json({ success: true });
}
