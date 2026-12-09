import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { getOrgPropertyAccess } from '@/lib/org-property-access';
import { prisma } from '@/lib/prisma';

const assetUrl = z.string().refine((value) => /^https?:\/\//i.test(value) || /^\/uploads\/estate-manager\//.test(value), 'Invalid asset URL');
const updateBuildingSchema = z.object({
  action: z.enum(['archive', 'restore']).optional(),
  name: z.string().trim().min(2).max(120).optional(),
  reference: z.string().trim().min(2).max(60).optional(),
  category: z.enum(['residential', 'commercial', 'mixed_use', 'industrial', 'hospitality', 'other']).optional(),
  purpose: z.enum(['residential', 'office', 'retail', 'industrial', 'hospitality', 'mixed_use', 'other']).optional(),
  description: z.string().trim().max(3000).nullable().optional(),
  estateListingId: z.string().min(1).nullable().optional(),
  coverImageUrl: assetUrl.nullable().optional(),
  gallery: z.array(assetUrl).max(20).optional(),
  country: z.string().trim().min(2).max(80).optional(),
  state: z.string().trim().max(80).nullable().optional(),
  lga: z.string().trim().max(100).nullable().optional(),
  city: z.string().trim().max(100).nullable().optional(),
  streetAddress: z.string().trim().max(240).nullable().optional(),
  houseNumber: z.string().trim().max(40).nullable().optional(),
  landmark: z.string().trim().max(180).nullable().optional(),
  postalCode: z.string().trim().max(20).nullable().optional(),
  configuration: z.string().trim().max(160).nullable().optional(),
  floors: z.number().int().min(0).max(200).optional(),
  blocks: z.number().int().min(1).max(100).optional(),
  expectedUnits: z.number().int().min(0).max(100000).optional(),
  condition: z.enum(['new', 'excellent', 'good', 'fair', 'poor']).optional(),
  constructionYear: z.number().int().min(1800).max(2200).nullable().optional(),
  parkingCapacity: z.number().int().min(0).max(100000).optional(),
  facilities: z.array(z.string().trim().min(1).max(80)).max(100).optional(),
  sharedAmenities: z.array(z.string().trim().min(1).max(80)).max(100).optional(),
  utilities: z.object({
    electricity: z.string().trim().max(240).optional(),
    water: z.string().trim().max(240).optional(),
    waste: z.string().trim().max(240).optional(),
  }).optional(),
  security: z.array(z.string().trim().min(1).max(100)).max(50).optional(),
  hasElevator: z.boolean().optional(),
  ownerName: z.string().trim().max(160).nullable().optional(),
  assignedManagerId: z.string().min(1).nullable().optional(),
  responsibleStaff: z.array(z.string().min(1)).max(50).optional(),
  managementStartDate: z.string().datetime().nullable().optional(),
  managementStatus: z.enum(['active', 'pending', 'expired', 'terminated']).optional(),
  operationalStatus: z.enum(['operational', 'under_maintenance', 'inactive', 'draft']).optional(),
});

async function getBuilding(orgId: string, buildingId: string) {
  return prisma.building.findFirst({
    where: { id: buildingId, organizationId: orgId },
    include: {
      estate: {
        select: { id: true, title: true, address: true, city: true, state: true, status: true },
      },
      units: {
        orderBy: [{ floor: 'asc' }, { unitNumber: 'asc' }],
        include: {
          currentTenant: {
            select: { id: true, fullName: true, email: true, phone: true, avatarUrl: true },
          },
          listing: { select: { id: true, title: true, status: true } },
        },
      },
      documents: { orderBy: { createdAt: 'desc' } },
      inspections: { orderBy: [{ scheduledFor: 'desc' }, { createdAt: 'desc' }] },
      maintenanceTickets: {
        orderBy: { createdAt: 'desc' },
        include: {
          assignedToUser: { select: { id: true, fullName: true, email: true } },
          raisedByUser: { select: { id: true, fullName: true, email: true } },
        },
      },
      activity: { orderBy: { createdAt: 'desc' }, take: 100 },
    },
  });
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; buildingId: string }> },
) {
  const auth = await withAuth(request, ['estate_manager', 'admin']);
  if (auth instanceof NextResponse) return auth;
  const { id, buildingId } = await params;
  const access = await getOrgPropertyAccess(auth.user, id, 'view');
  if (!access.allowed) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const building = await getBuilding(id, buildingId);
  if (!building) {
    return NextResponse.json({ error: 'Building not found' }, { status: 404 });
  }

  const [staff, transactionTotals, agreementCount] = await Promise.all([
    prisma.orgMember.findMany({
      where: { orgId: id, status: 'active' },
      select: {
        id: true,
        role: true,
        user: { select: { id: true, fullName: true, email: true, avatarUrl: true } },
      },
      orderBy: { createdAt: 'asc' },
    }),
    building.estateListingId
      ? prisma.transaction.aggregate({
          where: {
            listingId: building.estateListingId,
            status: { in: ['released', 'commission_held', 'in_escrow'] },
          },
          _sum: { amount: true },
          _count: true,
        })
      : Promise.resolve({ _sum: { amount: BigInt(0) }, _count: 0 }),
    building.estateListingId
      ? prisma.agreement.count({ where: { listingId: building.estateListingId } })
      : Promise.resolve(0),
  ]);

  const occupiedUnits = building.units.filter((unit) => unit.occupancy === 'OCCUPIED').length;
  const vacantUnits = building.units.filter((unit) => unit.occupancy === 'VACANT').length;
  const reservedUnits = building.units.filter((unit) => unit.occupancyState === 'reserved').length;
  const maintenanceUnits = building.units.filter((unit) =>
    unit.status === 'MAINTENANCE' || unit.occupancyState === 'under_maintenance',
  ).length;
  const expectedMonthlyRent = building.units.reduce((sum, unit) => sum + Number(unit.rent || 0), 0);
  const occupiedRent = building.units
    .filter((unit) => unit.occupancy === 'OCCUPIED')
    .reduce((sum, unit) => sum + Number(unit.rent || 0), 0);

  return NextResponse.json({
    success: true,
    data: {
      building: { ...building, documents: building.documents.map((document) => ({ ...document, sizeBytes: document.sizeBytes?.toString() ?? null })) },
      metrics: {
        totalUnits: building.units.length,
        occupiedUnits,
        vacantUnits,
        reservedUnits,
        maintenanceUnits,
        occupancyRate: building.units.length > 0
          ? Math.round((occupiedUnits / building.units.length) * 1000) / 10
          : 0,
        expectedMonthlyRent,
        occupiedMonthlyRent: occupiedRent,
        collectedKobo: Number(transactionTotals._sum.amount || 0),
        transactionCount: transactionTotals._count,
        agreementCount,
        openMaintenance: building.maintenanceTickets.filter(
          (ticket) => !['resolved', 'closed'].includes(ticket.status),
        ).length,
      },
      staff,
    },
  });
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; buildingId: string }> },
) {
  const auth = await withAuth(request, ['estate_manager', 'admin']);
  if (auth instanceof NextResponse) return auth;
  const { id, buildingId } = await params;
  const access = await getOrgPropertyAccess(auth.user, id, 'manage');
  if (!access.allowed) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  try {
    const validated = updateBuildingSchema.safeParse(await request.json());
    if (!validated.success) {
      return NextResponse.json(
        { error: 'Please correct the highlighted fields.', details: validated.error.flatten() },
        { status: 400 },
      );
    }

    const existing = await prisma.building.findFirst({
      where: { id: buildingId, organizationId: id },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Building not found' }, { status: 404 });
    }

    const { action, managementStartDate, ...fields } = validated.data;
    if (fields.estateListingId) {
      const linked = await prisma.orgListing.findUnique({
        where: { orgId_listingId: { orgId: id, listingId: fields.estateListingId } },
        select: { id: true, listing: { select: { unitId: true } } },
      });
      if (!linked || linked.listing.unitId) {
        return NextResponse.json({ error: 'Choose a valid estate in this organization.' }, { status: 400 });
      }
    }

    if (fields.assignedManagerId && fields.assignedManagerId !== access.org.ownerId) {
      const manager = await prisma.orgMember.findFirst({ where: { orgId: id, userId: fields.assignedManagerId, status: 'active', role: 'manager' } });
      if (!manager) return NextResponse.json({ error: 'The selected manager is not an active manager in this organisation.' }, { status: 400 });
    }

    const data: Record<string, unknown> = {
      ...fields,
      ...(managementStartDate !== undefined
        ? { managementStartDate: managementStartDate ? new Date(managementStartDate) : null }
        : {}),
    };

    if (action === 'archive') {
      data.isArchived = true;
      data.archivedAt = new Date();
      data.operationalStatus = 'inactive';
    }
    if (action === 'restore') {
      data.isArchived = false;
      data.archivedAt = null;
      data.operationalStatus = 'operational';
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`estate:${id}`}))::text`;
      if (action === 'archive' || (fields.operationalStatus && fields.operationalStatus !== 'operational')) {
        await tx.$queryRaw`SELECT id FROM units WHERE building_id = ${buildingId} ORDER BY id FOR UPDATE`;
        await tx.listing.updateMany({ where: { status: 'active', unit: { buildingId } }, data: { status: 'suspended' } });
        await tx.unit.updateMany({ where: { buildingId }, data: { isListed: false } });
      }
      const building = await tx.building.update({
        where: { id: buildingId },
        data,
      });
      await tx.buildingActivity.create({
        data: {
          buildingId,
          actorId: auth.user.id,
          action: action ? `building.${action}` : 'building.updated',
          summary: action === 'archive'
            ? `Building ${building.name} was archived. Its units and history were preserved.`
            : action === 'restore'
              ? `Building ${building.name} was restored to the active portfolio.`
              : `Building ${building.name} details were updated.`,
        },
      });
      return building;
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    console.error('Building PATCH error:', error);
    if ((error as { code?: string })?.code === 'P2002') {
      return NextResponse.json({ error: 'That building reference is already in use.' }, { status: 409 });
    }
    return NextResponse.json({ error: 'Could not update the building.' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; buildingId: string }> },
) {
  const auth = await withAuth(request, ['estate_manager', 'admin']);
  if (auth instanceof NextResponse) return auth;
  const { id, buildingId } = await params;
  const access = await getOrgPropertyAccess(auth.user, id, 'manage');
  if (!access.allowed) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  if (!access.isOwner && auth.user.role !== 'admin') {
    return NextResponse.json(
      { error: 'Only the organisation owner can permanently delete a building.' },
      { status: 403 },
    );
  }

  const building = await prisma.building.findFirst({
    where: { id: buildingId, organizationId: id },
    select: {
      id: true,
      name: true,
      _count: {
        select: {
          units: true,
          documents: true,
          inspections: true,
          maintenanceTickets: true,
        },
      },
    },
  });
  if (!building) {
    return NextResponse.json({ error: 'Building not found' }, { status: 404 });
  }

  const dependencies = Object.values(building._count).reduce((sum, value) => sum + value, 0);
  if (dependencies > 0) {
    return NextResponse.json(
      {
        error: 'This building has linked records and cannot be deleted. Archive it instead so residents, agreements, payments and maintenance history remain intact.',
        dependencies: building._count,
      },
      { status: 409 },
    );
  }

  await prisma.building.delete({ where: { id: buildingId } });
  return NextResponse.json({ success: true });
}
