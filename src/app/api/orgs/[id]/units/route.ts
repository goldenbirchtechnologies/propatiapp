import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { enforceFeatureAccess } from '@/lib/entitlements';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getOrgPropertyAccess } from '@/lib/org-property-access';
import { UnitStatus, UnitOccupancy, PropertyType, Prisma } from '@prisma/client';

const createUnitSchema = z.object({
  buildingName: z.string().optional(),
  buildingId: z.string().min(1).optional(),
  unitNumber: z.string().min(1, 'Unit number is required'),
  floor: z.number().int().min(-10).max(200).optional(),
  type: z.string().trim().min(2).max(80).default('apartment'),
  unitCategory: z.string().trim().min(2).max(80).optional(),
  rentalArrangement: z.enum(['long_term', 'shortlet', 'room_share', 'bed_space', 'commercial_lease', 'hospitality']).default('long_term'),
  listingMethod: z.enum(['single_unit', 'multi_arrangement', 'room_or_bed', 'booking_calendar']).default('single_unit'),
  occupancyModel: z.enum(['long_term', 'shortlet', 'room_share', 'hotel', 'commercial']).optional(),
  occupancyState: z.enum(['vacant', 'occupied', 'reserved', 'available', 'checked_in', 'checked_out', 'cleaning', 'partially_occupied', 'fully_occupied', 'under_maintenance', 'leased', 'out_of_service']).optional(),
  categoryAttributes: z.record(z.string(), z.unknown()).optional(),
  parentUnitId: z.string().cuid().nullable().optional(),
  bedrooms: z.number().int().min(0).max(20),
  bathrooms: z.number().int().min(0).max(20),
  sizeSqm: z.number().positive().optional(),
  rent: z.number().nonnegative().default(0),
  cautionDeposit: z.number().positive().optional(),
  serviceCharge: z.number().positive().optional(),
  status: z.enum(['AVAILABLE', 'RENTED', 'MAINTENANCE', 'UNAVAILABLE']).optional(),
  occupancy: z.enum(['VACANT', 'OCCUPIED', 'NOTICE_GIVEN']).optional(),
  listingId: z.string().min(1).optional(),
  listingType: z.enum(['rent', 'sale', 'short_let', 'share', 'commercial']).default('rent'),
  pricePeriod: z.enum(['night', 'month', 'year', 'total']).optional(),
  minimumStay: z.number().int().positive().optional(),
  isListed: z.boolean().optional(),
}).refine((value) => Boolean(value.buildingId || value.listingId), {
  message: 'Choose a building or parent property for this unit',
  path: ['buildingId'],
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
    const access = await getOrgPropertyAccess(user, id, 'view');
    if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });

    const searchParams = request.nextUrl.searchParams;
    const page = Math.max(1, parseInt(searchParams.get('page') || '1'));
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '20')));
    const status = searchParams.get('status') as UnitStatus | null;
    const occupancy = searchParams.get('occupancy') as UnitOccupancy | null;
    const buildingName = searchParams.get('buildingName');
    const buildingId = searchParams.get('buildingId');
    const estateListingId = searchParams.get('estateListingId');
    const floor = searchParams.get('floor');
    const availability = searchParams.get('availability');
    const maintenance = searchParams.get('maintenance');
    const query = searchParams.get('q')?.trim();
    const sort = searchParams.get('sort') || '+unitNumber';
    const type = searchParams.get('type') as PropertyType | null;

    const skip = (page - 1) * limit;
    const take = limit;

    const where: Record<string, unknown> = {
      organizationId: id,
    };
    const andFilters: Record<string, unknown>[] = [{ OR: [{ buildingId: null }, { building: { isArchived: false } }] }];

    if (searchParams.get('eligibleForListing') === 'true') {
      where.status = 'AVAILABLE';
      where.occupancy = 'VACANT';
      where.occupancyState = { in: ['vacant', 'available'] };
      where.isListed = false;
      where.building = { is: { isArchived: false, operationalStatus: 'operational' } };
      where.listings = { none: { status: { not: 'deleted' } } };
    }
    if (status) where.status = status;
    if (occupancy) where.occupancy = occupancy;
    if (buildingName) where.buildingName = buildingName;
    if (buildingId) where.buildingId = buildingId;
    if (estateListingId) {
      andFilters.push({
        OR: [
          { building: { estateListingId } },
          { listingId: estateListingId },
        ],
      });
    }
    if (floor) where.floor = Number(floor);
    if (type) where.type = type;
    if (availability === 'reserved') where.occupancyState = 'reserved';
    if (availability === 'available') where.occupancyState = { in: ['vacant', 'available'] };
    if (availability === 'unavailable') where.occupancyState = { in: ['out_of_service', 'unavailable'] };
    if (maintenance === 'under_maintenance') {
      andFilters.push({ OR: [{ status: 'MAINTENANCE' }, { occupancyState: 'under_maintenance' }] });
    }
    if (maintenance === 'clear') {
      where.status = { not: 'MAINTENANCE' };
      where.occupancyState = { not: 'under_maintenance' };
    }
    if (query) {
      andFilters.push({
        OR: [
          { unitNumber: { contains: query, mode: 'insensitive' } },
          { buildingName: { contains: query, mode: 'insensitive' } },
          { building: { name: { contains: query, mode: 'insensitive' } } },
          { listing: { title: { contains: query, mode: 'insensitive' } } },
          { listing: { address: { contains: query, mode: 'insensitive' } } },
          { currentTenant: { fullName: { contains: query, mode: 'insensitive' } } },
          { currentTenant: { email: { contains: query, mode: 'insensitive' } } },
        ],
      });
    }
    if (andFilters.length > 0) where.AND = andFilters;

    const sortField = sort.replace(/^[-+]/, '');
    const sortOrder = sort.startsWith('-') ? 'desc' : 'asc';
    const allowedSort = new Set(['unitNumber', 'buildingName', 'rent', 'floor', 'createdAt', 'updatedAt']);
    const orderBy = allowedSort.has(sortField)
      ? { [sortField]: sortOrder }
      : { unitNumber: 'asc' as const };

    const [units, total] = await Promise.all([
      prisma.unit.findMany({
        where,
        orderBy,
        skip,
        take,
        include: {
          currentTenant: {
            select: {
              id: true,
              fullName: true,
              email: true,
              phone: true,
              avatarUrl: true,
            },
          },
          listing: {
            select: {
              id: true,
              title: true,
              address: true,
              area: true,
            },
          },
          images: {
            orderBy: [{ isCover: 'desc' }, { sortOrder: 'asc' }],
            take: 20,
            select: { id: true, url: true, isCover: true, sortOrder: true, publishApproved: true, category: true },
          },
          building: {
            select: {
              id: true,
              name: true,
              reference: true,
              estateListingId: true,
              coverImageUrl: true,
              streetAddress: true,
              city: true,
              state: true,
            },
          },
        },
      }),
      prisma.unit.count({ where }),
    ]);

    return NextResponse.json({
      success: true,
      data: units.map((unit) => ({
        ...unit,
        rent: Number(unit.rent),
        cautionDeposit: unit.cautionDeposit ? Number(unit.cautionDeposit) : null,
        serviceCharge: unit.serviceCharge ? Number(unit.serviceCharge) : null,
        sizeSqm: unit.sizeSqm ? Number(unit.sizeSqm) : null,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error('Units GET error:', error);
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
    // Check membership and role
    const membership = await prisma.orgMember.findUnique({
      where: { orgId_userId: { orgId: id, userId: user.id } },
      select: { role: true, status: true },
    });

    if (!membership || membership.status !== 'active') {
      return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    }

    const org = await prisma.organisation.findUnique({
      where: { id },
      select: { ownerId: true, maxUnits: true },
    });

    if (!org) {
      return NextResponse.json({ error: 'Organization not found' }, { status: 404 });
    }

    // Only owner or manager can create units
    const isOwner = org.ownerId === user.id;
    if (!isOwner && membership.role !== 'manager') {
      return NextResponse.json({ error: 'FORBIDDEN: Insufficient role' }, { status: 403 });
    }

    const featureGate = await enforceFeatureAccess(

      { id: user.id, role: user.role },

      'estate.create_unit',

      { orgId: id }

    );

    if (featureGate) return featureGate;


    // Check unit limit
    if (org.maxUnits > 0) {
      const currentUnits = await prisma.unit.count({ where: { organizationId: id } });
      if (currentUnits >= org.maxUnits) {
        return NextResponse.json({
          error: `Unit limit reached. Current: ${currentUnits}, Max: ${org.maxUnits}`,
        }, { status: 400 });
      }
    }

    const body = await request.json();
    console.log('Units POST body:', JSON.stringify(body));
    const validated = createUnitSchema.safeParse(body);
    if (!validated.success) {
      console.error('Units POST validation error:', validated.error);
      return NextResponse.json({ error: 'Invalid request body', details: validated.error }, { status: 400 });
    }

    const category = validated.data.unitCategory || validated.data.type;
    if (validated.data.rentalArrangement === 'hospitality' && !['hotel_room', 'suite', 'guest_room', 'serviced_apartment', 'short_stay'].includes(category)) {
      return NextResponse.json({ error: 'Hospitality arrangements require a hospitality unit category' }, { status: 400 });
    }
    if (validated.data.rentalArrangement === 'bed_space' && !['shared_accommodation', 'individual_room', 'room'].includes(category)) {
      return NextResponse.json({ error: 'Bed-space rental requires a shared accommodation or room category' }, { status: 400 });
    }

    if (validated.data.parentUnitId) {
      const parent = await prisma.unit.findFirst({ where: { id: validated.data.parentUnitId, organizationId: id }, select: { id: true } });
      if (!parent) return NextResponse.json({ error: 'Parent unit not found in this organisation' }, { status: 400 });
    }

    let resolvedBuilding: { id: string; name: string; estateListingId: string | null } | null = null;
    if (validated.data.buildingId) {
      resolvedBuilding = await prisma.building.findFirst({
        where: {
          id: validated.data.buildingId,
          organizationId: id,
          isArchived: false,
        },
        select: { id: true, name: true, estateListingId: true },
      });
      if (!resolvedBuilding) {
        return NextResponse.json({ error: 'Building not found in this organisation' }, { status: 400 });
      }
    }

    const resolvedListingId = resolvedBuilding?.estateListingId || validated.data.listingId;

    // Check for duplicate unit number within the stable building parent.
    const existingUnit = await prisma.unit.findFirst({
      where: {
        organizationId: id,
        ...(resolvedBuilding
          ? { buildingId: resolvedBuilding.id }
          : { buildingName: validated.data.buildingName || null }),
        unitNumber: validated.data.unitNumber,
      },
    });

    if (existingUnit) {
      return NextResponse.json({
        error: `Unit ${validated.data.unitNumber} already exists in ${resolvedBuilding?.name || validated.data.buildingName || 'this building'}`,
      }, { status: 400 });
    }

    // Validate listing belongs to org if provided
    if (resolvedListingId) {
      const orgListing = await prisma.orgListing.findFirst({
        where: {
          orgId: id,
          listingId: resolvedListingId,
        },
      });

      if (!orgListing) {
        return NextResponse.json({
          error: 'Listing does not belong to this organization',
        }, { status: 400 });
      }
    }

    const unit = await prisma.unit.create({
      data: {
        organizationId: id,
        unitNumber: validated.data.unitNumber,
        buildingId: resolvedBuilding?.id,
        buildingName: resolvedBuilding?.name || validated.data.buildingName,
        floor: validated.data.floor,
        type: (['apartment', 'house', 'duplex', 'office', 'shop', 'warehouse', 'land'].includes(validated.data.type) ? validated.data.type : 'apartment') as PropertyType,
        unitCategory: category,
        rentalArrangement: validated.data.rentalArrangement,
        listingMethod: validated.data.listingMethod,
        occupancyModel: validated.data.occupancyModel || (validated.data.rentalArrangement === 'shortlet' ? 'shortlet' : validated.data.rentalArrangement === 'hospitality' ? 'hotel' : validated.data.rentalArrangement === 'room_share' || validated.data.rentalArrangement === 'bed_space' ? 'room_share' : validated.data.rentalArrangement === 'commercial_lease' ? 'commercial' : 'long_term'),
        occupancyState: validated.data.occupancyState || (validated.data.rentalArrangement === 'shortlet' || validated.data.rentalArrangement === 'hospitality' ? 'available' : 'vacant'),
        categoryAttributes: validated.data.categoryAttributes as Prisma.InputJsonValue | undefined,
        parentUnitId: validated.data.parentUnitId,
        bedrooms: validated.data.bedrooms,
        bathrooms: validated.data.bathrooms,
        sizeSqm: validated.data.sizeSqm,
        rent: validated.data.rent,
        cautionDeposit: validated.data.cautionDeposit,
        serviceCharge: validated.data.serviceCharge,
        status: (validated.data.status as UnitStatus) || 'AVAILABLE',
        occupancy: (validated.data.occupancy as UnitOccupancy) || 'VACANT',
        listingId: resolvedListingId,
        listingType: validated.data.listingType,
        pricePeriod: validated.data.pricePeriod,
        minimumStay: validated.data.minimumStay,
        isListed: validated.data.isListed ?? false,
      },
      include: {
        currentTenant: {
          select: {
            id: true,
            fullName: true,
            email: true,
            phone: true,
          },
        },
        listing: {
          select: {
            id: true,
            title: true,
            address: true,
          },
        },
        building: {
          select: { id: true, name: true, reference: true },
        },
      },
    });

    return NextResponse.json({
      success: true,
      data: unit,
    }, { status: 201 });
  } catch (error) {
    console.error('Units POST error:', error);
    if (error instanceof Error && error.name === 'ZodError') {
      return NextResponse.json({ error: 'Invalid request body', details: error, step: 'units_body_parse' }, { status: 400 });
    }
    const message = error instanceof Error ? error.message : 'Internal server error';
    const status = /listing does not belong|already exists|limit reached/i.test(message) ? 400 : 500;
    return NextResponse.json({ error: message, step: 'units_create' }, { status });
  }
}
