import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { unitListingScope } from '@/lib/unit-detail';
import { getOrgPropertyAccess } from '@/lib/org-property-access';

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
    building: { select: { id: true, name: true, reference: true, streetAddress: true, houseNumber: true, city: true, state: true } },
    images: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] },
  } });
  if (!unit) return NextResponse.json({ error: 'Unit not found' }, { status: 404 });
  const listings = await prisma.listing.findMany({ where: unitListingScope(unitId, unit.listingId), select: { id: true, title: true, status: true, listingType: true }, orderBy: { createdAt: 'desc' } });
  return NextResponse.json({ success: true, data: { ...unit, listings, canManage: access.canManage } });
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
