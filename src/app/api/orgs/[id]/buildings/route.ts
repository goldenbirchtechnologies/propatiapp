import { quotaError } from '@/lib/plans';
import { NextRequest, NextResponse } from 'next/server';
import { PropertyType } from '@prisma/client';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { getOrgPropertyAccess } from '@/lib/org-property-access';
import { prisma } from '@/lib/prisma';

const buildingCategory = z.enum(['residential', 'commercial', 'mixed_use', 'industrial', 'hospitality', 'other']);
const buildingPurpose = z.enum(['residential', 'office', 'retail', 'industrial', 'hospitality', 'mixed_use', 'other']);
const buildingStatus = z.enum(['operational', 'under_maintenance', 'inactive', 'draft']);
const unitType = z.enum(['apartment', 'house', 'duplex', 'land', 'office', 'shop', 'warehouse']);

const unitDraftSchema = z.object({
  unitNumber: z.string().trim().min(1).max(40),
  floor: z.number().int().min(-10).max(200).optional(),
  type: unitType.default('apartment'),
  unitCategory: z.string().trim().min(2).max(80).default('apartment'),
  bedrooms: z.number().int().min(0).max(50).default(1),
  bathrooms: z.number().int().min(0).max(50).default(1),
  sizeSqm: z.number().positive().max(100000).optional(),
  rent: z.number().nonnegative().default(0),
  cautionDeposit: z.number().nonnegative().optional(),
  serviceCharge: z.number().nonnegative().optional(),
});

const buildingSchema = z.object({
  idempotencyKey: z.string().min(12).max(120).optional(),
  name: z.string().trim().min(2).max(120),
  reference: z.string().trim().min(2).max(60).optional(),
  estateListingId: z.string().min(1).nullable().optional(),
  category: buildingCategory.default('residential'),
  purpose: buildingPurpose.default('residential'),
  description: z.string().trim().max(3000).optional(),
  coverImageUrl: z.string().url().optional(),
  gallery: z.array(z.string().url()).max(20).default([]),

  country: z.string().trim().min(2).max(80).default('Nigeria'),
  state: z.string().trim().max(80).optional(),
  lga: z.string().trim().max(100).optional(),
  city: z.string().trim().max(100).optional(),
  streetAddress: z.string().trim().max(240).optional(),
  houseNumber: z.string().trim().max(40).optional(),
  landmark: z.string().trim().max(180).optional(),
  postalCode: z.string().trim().max(20).optional(),
  coordinates: z.object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
  }).optional(),

  configuration: z.string().trim().max(160).optional(),
  floors: z.number().int().min(0).max(200).default(0),
  blocks: z.number().int().min(1).max(100).default(1),
  expectedUnits: z.number().int().min(0).max(100000).default(0),
  condition: z.enum(['new', 'excellent', 'good', 'fair', 'poor']).default('good'),
  constructionYear: z.number().int().min(1800).max(2200).optional(),
  parkingCapacity: z.number().int().min(0).max(100000).default(0),
  facilities: z.array(z.string().trim().min(1).max(80)).max(100).default([]),
  sharedAmenities: z.array(z.string().trim().min(1).max(80)).max(100).default([]),
  utilities: z.object({
    electricity: z.string().trim().max(240).optional(),
    water: z.string().trim().max(240).optional(),
    waste: z.string().trim().max(240).optional(),
  }).default({}),
  security: z.array(z.string().trim().min(1).max(100)).max(50).default([]),
  hasElevator: z.boolean().default(false),

  ownerName: z.string().trim().max(160).optional(),
  assignedManagerId: z.string().min(1).nullable().optional(),
  responsibleStaff: z.array(z.string().min(1)).max(50).default([]),
  managementStartDate: z.string().datetime().optional(),
  managementStatus: z.enum(['active', 'pending', 'expired', 'terminated']).default('active'),
  operationalStatus: buildingStatus.default('operational'),
  saveAsDraft: z.boolean().default(false),

  documents: z.array(z.object({
    name: z.string().trim().min(1).max(180),
    type: z.string().trim().min(1).max(80).default('other'),
    url: z.string().url(),
    publicId: z.string().max(240).optional(),
    mimeType: z.string().max(120).optional(),
    sizeBytes: z.number().int().nonnegative().optional(),
  })).max(100).default([]),
  units: z.array(unitDraftSchema).max(5000).default([]),
});

const ORDER_FIELDS = new Set([
  'createdAt',
  'updatedAt',
  'name',
  'reference',
  'floors',
  'expectedUnits',
  'operationalStatus',
]);

async function generateReference(orgName: string) {
  const initials = orgName
    .replace(/[^a-zA-Z0-9 ]/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 3)
    .map((part) => part[0]?.toUpperCase())
    .join('') || 'ORG';
  const year = new Date().getFullYear();

  for (let sequence = 1; sequence < 10000; sequence += 1) {
    const reference = `BLD-${initials}-${year}-${String(sequence).padStart(4, '0')}`;
    const exists = await prisma.building.findUnique({ where: { reference }, select: { id: true } });
    if (!exists) return reference;
  }

  return `BLD-${initials}-${year}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await withAuth(request, ['estate_manager', 'admin']);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const access = await getOrgPropertyAccess(auth.user, id, 'view');
  if (!access.allowed) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const query = request.nextUrl.searchParams;
  const page = Math.max(1, Number.parseInt(query.get('page') || '1', 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.get('limit') || '24', 10) || 24));
  const search = query.get('q')?.trim() || '';
  const estateId = query.get('estateId')?.trim() || '';
  const category = query.get('category')?.trim() || '';
  const location = query.get('location')?.trim() || '';
  const status = query.get('status')?.trim() || '';
  const floors = query.get('floors')?.trim() || '';
  const includeArchived = query.get('includeArchived') === 'true';
  const requestedSort = query.get('sort') || '-createdAt';
  const sortField = requestedSort.replace(/^[-+]/, '');
  const sort = ORDER_FIELDS.has(sortField) ? sortField : 'createdAt';
  const order = requestedSort.startsWith('+') ? 'asc' : 'desc';

  const where: Record<string, unknown> = {
    organizationId: id,
    ...(includeArchived ? {} : { isArchived: false }),
  };
  if (search) {
    where.OR = [
      { name: { contains: search, mode: 'insensitive' } },
      { reference: { contains: search, mode: 'insensitive' } },
      { streetAddress: { contains: search, mode: 'insensitive' } },
      { houseNumber: { contains: search, mode: 'insensitive' } },
      { city: { contains: search, mode: 'insensitive' } },
      { estate: { title: { contains: search, mode: 'insensitive' } } },
    ];
  }
  if (location) where.AND = [{ OR: [
    { city: { contains: location, mode: 'insensitive' } },
    { state: { contains: location, mode: 'insensitive' } },
    { lga: { contains: location, mode: 'insensitive' } },
  ] }];
  if (estateId) where.estateListingId = estateId;
  if (category) where.category = category;
  if (status) where.operationalStatus = status;
  if (floors === '1') where.floors = { lte: 1 };
  if (floors === '2-4') where.floors = { gte: 2, lte: 4 };
  if (floors === '5+') where.floors = { gte: 5 };

  const [buildings, total, totalBuildings, estateCount, unitGroups, attentionBuildings, recentActivity] =
    await Promise.all([
      prisma.building.findMany({
        where,
        orderBy: { [sort]: order },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          estate: { select: { id: true, title: true, address: true, city: true, state: true } },
          units: {
            select: {
              id: true,
              status: true,
              occupancy: true,
              occupancyState: true,
              rent: true,
              currentTenantId: true,
            },
          },
          documents: { select: { id: true } },
          maintenanceTickets: {
            where: { status: { notIn: ['resolved', 'closed'] } },
            select: { id: true, title: true, priority: true, status: true },
          },
        },
      }),
      prisma.building.count({ where }),
      prisma.building.count({ where: { organizationId: id, isArchived: false } }),
      prisma.orgListing.count({ where: { orgId: id, listing: { unitId: null } } }),
      prisma.unit.groupBy({
        by: ['status', 'occupancy', 'occupancyState'],
        where: { organizationId: id, OR: [{ buildingId: null }, { building: { isArchived: false } }] },
        _count: true,
        _sum: { rent: true },
      }),
      prisma.building.findMany({
        where: {
          organizationId: id,
          isArchived: false,
          OR: [
            { operationalStatus: { in: ['under_maintenance', 'inactive'] } },
            { maintenanceTickets: { some: { status: { notIn: ['resolved', 'closed'] } } } },
            { units: { some: { OR: [{ status: 'MAINTENANCE' }, { occupancyState: 'under_maintenance' }] } } },
          ],
        },
        orderBy: [{ operationalStatus: 'desc' }, { updatedAt: 'desc' }],
        take: 6,
        select: {
          id: true,
          name: true,
          reference: true,
          operationalStatus: true,
          updatedAt: true,
          _count: {
            select: {
              units: true,
              maintenanceTickets: { where: { status: { notIn: ['resolved', 'closed'] } } },
            },
          },
          estate: { select: { title: true } },
        },
      }),
      prisma.buildingActivity.findMany({
        where: { building: { organizationId: id } },
        orderBy: { createdAt: 'desc' },
        take: 10,
        select: {
          id: true,
          action: true,
          summary: true,
          createdAt: true,
          building: { select: { id: true, name: true } },
        },
      }),
    ]);

  const totalUnits = unitGroups.reduce((sum, row) => sum + row._count, 0);
  // Match the occupancy filters in the unit directory; availability is tracked separately.
  const occupiedUnits = unitGroups.filter((row) => row.occupancy === 'OCCUPIED').reduce((sum, row) => sum + row._count, 0);
  const vacantUnits = unitGroups.filter((row) => row.occupancy === 'VACANT').reduce((sum, row) => sum + row._count, 0);
  const reservedUnits = unitGroups
    .filter((row) => row.occupancyState === 'reserved')
    .reduce((sum, row) => sum + row._count, 0);
  const underMaintenanceUnits = unitGroups
    .filter((row) => row.status === 'MAINTENANCE' || row.occupancyState === 'under_maintenance')
    .reduce((sum, row) => sum + row._count, 0);
  const totalMonthlyRent = unitGroups.reduce((sum, row) => sum + Number(row._sum.rent || 0), 0);

  return NextResponse.json({
    success: true,
    data: buildings,
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    summary: {
      totalBuildings,
      totalEstates: estateCount,
      totalUnits,
      occupiedUnits,
      vacantUnits,
      reservedUnits,
      underMaintenanceUnits,
      occupancyRate: totalUnits > 0 ? Math.round((occupiedUnits / totalUnits) * 1000) / 10 : 0,
      totalMonthlyRent,
    },
    attentionBuildings,
    recentActivity,
  });
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await withAuth(request, ['estate_manager', 'admin']);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const access = await getOrgPropertyAccess(auth.user, id, 'manage');
  if (!access.allowed) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  try {
    const validated = buildingSchema.safeParse(await request.json());
    if (!validated.success) {
      return NextResponse.json(
        { error: 'Please correct the highlighted fields.', details: validated.error.flatten() },
        { status: 400 },
      );
    }
    const input = validated.data;

    if (input.idempotencyKey) {
      const existing = await prisma.building.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        include: { units: { select: { id: true } } },
      });
      if (existing && existing.organizationId === id) {
        return NextResponse.json({ success: true, data: existing, duplicateSubmission: true });
      }
      if (existing) {
        return NextResponse.json({ error: 'This request key is already in use.' }, { status: 409 });
      }
    }

    if (input.estateListingId) {
      const linked = await prisma.orgListing.findUnique({
        where: { orgId_listingId: { orgId: id, listingId: input.estateListingId } },
        select: { id: true, listing: { select: { unitId: true } } },
      });
      if (!linked || linked.listing.unitId) {
        return NextResponse.json({ error: 'Choose a valid estate in this organization.' }, { status: 400 });
      }
    }

    if (input.assignedManagerId && input.assignedManagerId !== access.org.ownerId) {
      const manager = await prisma.orgMember.findFirst({ where: { orgId: id, userId: input.assignedManagerId, status: 'active', role: 'manager' } });
      if (!manager) return NextResponse.json({ error: 'The selected manager is not an active manager in this organisation.' }, { status: 400 });
    }

    const duplicate = await prisma.building.findFirst({
      where: {
        organizationId: id,
        isArchived: false,
        name: { equals: input.name, mode: 'insensitive' },
        ...(input.city ? { city: { equals: input.city, mode: 'insensitive' } } : {}),
        ...(input.streetAddress ? { streetAddress: { equals: input.streetAddress, mode: 'insensitive' } } : {}),
      },
      select: { id: true, name: true, reference: true },
    });
    if (duplicate) {
      return NextResponse.json(
        {
          error: 'A matching building already exists. Open the existing record or change the name/address.',
          existing: duplicate,
        },
        { status: 409 },
      );
    }

    const normalisedUnits = new Map<string, (typeof input.units)[number]>();
    for (const unit of input.units) {
      const key = unit.unitNumber.trim().toLowerCase();
      if (normalisedUnits.has(key)) {
        return NextResponse.json(
          { error: `Unit ${unit.unitNumber} appears more than once in this building.` },
          { status: 400 },
        );
      }
      normalisedUnits.set(key, unit);
    }

    if (access.org.maxUnits > 0) {
      const currentUnits = await prisma.unit.count({ where: { organizationId: id } });
      if (currentUnits + input.units.length > access.org.maxUnits) {
        return NextResponse.json(
          {
            error: `This would exceed the plan limit of ${access.org.maxUnits} units. The building can still be saved without units.`,
          },
          { status: 400 },
        );
      }
    }

    const reference = input.reference || await generateReference(access.org.name);
    const building = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`estate:${id}`}))::text`;
      const duplicateNow = await tx.building.findFirst({ where: { organizationId: id, isArchived: false, name: { equals: input.name, mode: 'insensitive' }, ...(input.city ? { city: { equals: input.city, mode: 'insensitive' } } : {}), ...(input.streetAddress ? { streetAddress: { equals: input.streetAddress, mode: 'insensitive' } } : {}) }, select: { id: true } });
      if (duplicateNow) throw new Error('A matching building already exists.');
      const created = await tx.building.create({
        data: {
          organizationId: id,
          estateListingId: input.estateListingId || null,
          name: input.name,
          reference,
          category: input.category,
          purpose: input.purpose,
          description: input.description,
          coverImageUrl: input.coverImageUrl,
          gallery: input.gallery,
          country: input.country,
          state: input.state,
          lga: input.lga,
          city: input.city,
          streetAddress: input.streetAddress,
          houseNumber: input.houseNumber,
          landmark: input.landmark,
          postalCode: input.postalCode,
          coordinates: input.coordinates,
          configuration: input.configuration,
          floors: input.floors,
          blocks: input.blocks,
          expectedUnits: input.expectedUnits,
          condition: input.condition,
          constructionYear: input.constructionYear,
          parkingCapacity: input.parkingCapacity,
          facilities: input.facilities,
          sharedAmenities: input.sharedAmenities,
          utilities: input.utilities,
          security: input.security,
          hasElevator: input.hasElevator,
          ownerName: input.ownerName,
          assignedManagerId: input.assignedManagerId || null,
          responsibleStaff: input.responsibleStaff,
          managementStartDate: input.managementStartDate ? new Date(input.managementStartDate) : null,
          managementStatus: input.managementStatus,
          operationalStatus: input.saveAsDraft ? 'draft' : input.operationalStatus,
          idempotencyKey: input.idempotencyKey,
          createdById: auth.user.id,
        },
      });

      if (input.units.length > 0) {
        await tx.unit.createMany({
          data: input.units.map((unit) => ({
            organizationId: id,
            buildingId: created.id,
            buildingName: created.name,
            listingId: input.estateListingId || null,
            unitNumber: unit.unitNumber,
            floor: unit.floor,
            type: unit.type as PropertyType,
            unitCategory: unit.unitCategory,
            rentalArrangement: 'long_term',
            listingMethod: 'single_unit',
            occupancyModel: 'long_term',
            occupancyState: 'vacant',
            bedrooms: unit.bedrooms,
            bathrooms: unit.bathrooms,
            sizeSqm: unit.sizeSqm,
            rent: unit.rent,
            cautionDeposit: unit.cautionDeposit,
            serviceCharge: unit.serviceCharge,
            listingType: 'rent',
            status: 'AVAILABLE',
            occupancy: 'VACANT',
            isListed: false,
          })),
        });
      }

      if (input.documents.length > 0) {
        await tx.buildingDocument.createMany({
          data: input.documents.map((document) => ({
            buildingId: created.id,
            name: document.name,
            type: document.type,
            url: document.url,
            publicId: document.publicId,
            mimeType: document.mimeType,
            sizeBytes: document.sizeBytes,
            uploadedById: auth.user.id,
          })),
        });
      }

      await tx.buildingActivity.create({
        data: {
          buildingId: created.id,
          actorId: auth.user.id,
          action: input.saveAsDraft ? 'building.draft_created' : 'building.created',
          summary: input.saveAsDraft
            ? `Draft building ${created.name} was created.`
            : `Building ${created.name} was added with ${input.units.length} registered unit${input.units.length === 1 ? '' : 's'}.`,
          metadata: { unitCount: input.units.length },
        },
      });

      return tx.building.findUniqueOrThrow({
        where: { id: created.id },
        include: {
          estate: { select: { id: true, title: true, address: true } },
          units: { select: { id: true, unitNumber: true, floor: true, occupancy: true } },
          documents: true,
        },
      });
    });

    return NextResponse.json({ success: true, data: building }, { status: 201 });
  } catch (error) {
    const limitResponse = quotaError(error);
    if (limitResponse) return limitResponse;
    console.error('Buildings POST error:', error);
    if (error instanceof Error && error.message === 'A matching building already exists.') return NextResponse.json({ error: error.message }, { status: 409 });
    if ((error as { code?: string })?.code === 'P2002') {
      return NextResponse.json(
        { error: 'A building with this reference or idempotency key already exists.' },
        { status: 409 },
      );
    }
    return NextResponse.json({ error: 'Could not create the building.' }, { status: 500 });
  }
}
