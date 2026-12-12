import type { Prisma, UserRole } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { getAgentPermissionListingIds, getAgentPropertyPermissionListingIds, hasAgentAccessToListing } from '@/lib/agent-access';
import { matchesAgentPermission } from '@/lib/agent-permissions';

export async function getElectricityMeterScope(userId: string, role: UserRole): Promise<Prisma.ElectricityMeterWhereInput> {
  if (role === 'admin') return {};

  if (role === 'tenant') {
    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    return {
      OR: [
        { assignments: { some: { occupantId: userId, endsAt: null } } },
        {
          AND: [
            { listing: { is: { electricityBookingArrangements: { some: { guestAccess: true } } } } },
            {
              listing: {
                is: {
                  bookings: {
                    some: {
                      guestId: userId,
                      status: 'confirmed',
                      checkIn: { lte: today },
                      checkOut: { gt: today },
                    },
                  },
                },
              },
            },
          ],
        },
      ],
    };
  }

  if (role === 'landlord') {
    return {
      OR: [
        { property: { is: { ownerId: userId } } },
        { listing: { is: { ownerId: userId } } },
        { unit: { is: { organization: { is: { ownerId: userId } } } } },
        { building: { is: { organization: { is: { ownerId: userId } } } } },
      ],
    };
  }

  if (role === 'estate_manager') {
    return {
      OR: [
        { unit: { is: { organization: { is: { ownerId: userId } } } } },
        { building: { is: { organization: { is: { ownerId: userId } } } } },
        {
          listing: {
            is: {
              orgListings: {
                some: { org: { is: { ownerId: userId } } },
              },
            },
          },
        },
      ],
    };
  }

  if (role === 'agent') {
    const listingIds = await getAgentPermissionListingIds(userId, 'manage_units', 'manage_tenancy');
    const now = new Date();
    const assignments = await prisma.agentPropertyAssignment.findMany({
      where: {
        agentId: userId,
        status: 'active',
        AND: [
          { OR: [{ effectiveFrom: null }, { effectiveFrom: { lte: now } }] },
          { OR: [{ effectiveUntil: null }, { effectiveUntil: { gt: now } }] },
        ],
      },
      select: { propertyId: true, permissions: true },
    });
    const propertyIds = assignments
      .filter(({ permissions }) => matchesAgentPermission(permissions, 'manage_units', 'manage_tenancy'))
      .map(({ propertyId }) => propertyId);

    return {
      OR: [
        ...(listingIds.length
          ? [
              { listingId: { in: listingIds } },
              { unit: { is: { listingId: { in: listingIds } } } },
            ]
          : []),
        ...(propertyIds.length
          ? [
              { propertyId: { in: propertyIds } },
              { listing: { is: { propertyId: { in: propertyIds } } } },
              {
                unit: {
                  is: {
                    listing: { is: { propertyId: { in: propertyIds } } },
                  },
                },
              },
            ]
          : []),
      ],
    };
  }

  return { id: '__no_electricity_access__' };
}

export type ElectricityLocationInput = {
  propertyId?: string;
  listingId?: string;
  buildingId?: string;
  unitId?: string;
};

export async function resolveElectricityLocation(
  userId: string,
  role: UserRole,
  input: ElectricityLocationInput,
  forRegistration: boolean,
) {
  const keys = ['propertyId', 'listingId', 'buildingId', 'unitId'] as const;
  const selected = keys.filter((key) => Boolean(input[key]));
  if (selected.length !== 1) return null;

  if (input.unitId) {
    const unit = await prisma.unit.findUnique({
      where: { id: input.unitId },
      select: {
        id: true,
        buildingId: true,
        listingId: true,
        currentTenantId: true,
        leaseStartDate: true,
        leaseEndDate: true,
        organization: { select: { ownerId: true } },
        listing: { select: { ownerId: true, propertyId: true } },
      },
    });
    if (!unit) return null;
    const now = new Date();
    if (role === 'tenant' && !forRegistration && (
      unit.currentTenantId !== userId
      || (unit.leaseStartDate && unit.leaseStartDate > now)
      || (unit.leaseEndDate && unit.leaseEndDate <= now)
    )) return null;
    const isOwner = unit.organization.ownerId === userId || unit.listing?.ownerId === userId;
    let canManage = role === 'admin' || ((role === 'landlord' || role === 'estate_manager') && isOwner);
    if (role === 'agent' && unit.listingId) {
      canManage = await hasAgentAccessToListing(userId, unit.listingId, 'manage_units', 'manage_tenancy');
    }
    if (forRegistration && !canManage) return null;
    return {
      propertyId: unit.listing?.propertyId ?? null,
      listingId: unit.listingId,
      buildingId: unit.buildingId,
      unitId: unit.id,
      occupantId: unit.currentTenantId && (!unit.leaseStartDate || unit.leaseStartDate <= new Date()) && (!unit.leaseEndDate || unit.leaseEndDate > new Date()) ? unit.currentTenantId : null,
      kind: 'unit' as const,
    };
  }

  if (input.listingId) {
    const listing = await prisma.listing.findUnique({
      where: { id: input.listingId },
      select: {
        id: true,
        ownerId: true,
        propertyId: true,
        orgListings: { select: { org: { select: { ownerId: true } } } },
      },
    });
    if (!listing) return null;
    const ownerAllowed = listing.ownerId === userId || listing.orgListings.some(({ org }) => org.ownerId === userId);
    let canManage = role === 'admin' || ((role === 'landlord' || role === 'estate_manager') && ownerAllowed);
    if (role === 'agent') canManage = await hasAgentAccessToListing(userId, listing.id, 'manage_units', 'manage_tenancy');
    if (forRegistration && !canManage) return null;
    return { propertyId: listing.propertyId, listingId: listing.id, buildingId: null, unitId: null, occupantId: null, kind: 'property' as const };
  }

  if (input.propertyId) {
    const property = await prisma.property.findUnique({ where: { id: input.propertyId }, select: { id: true, ownerId: true } });
    if (!property || (role !== 'admin' && property.ownerId !== userId)) return null;
    return { propertyId: property.id, listingId: null, buildingId: null, unitId: null, occupantId: null, kind: 'property' as const };
  }

  if (input.buildingId) {
    const building = await prisma.building.findUnique({
      where: { id: input.buildingId },
      select: { id: true, organization: { select: { ownerId: true } } },
    });
    if (!building || (role !== 'admin' && building.organization.ownerId !== userId)) return null;
    return { propertyId: null, listingId: null, buildingId: building.id, unitId: null, occupantId: null, kind: 'common_area' as const };
  }

  return null;
}

export async function getElectricityLocationOptions(userId: string, role: UserRole) {
  if (role === 'tenant') {
    const now = new Date();
    const units = await prisma.unit.findMany({
      where: {
        currentTenantId: userId,
        AND: [
          { OR: [{ leaseStartDate: null }, { leaseStartDate: { lte: now } }] },
          { OR: [{ leaseEndDate: null }, { leaseEndDate: { gt: now } }] },
        ],
      },
      orderBy: { unitNumber: 'asc' },
      take: 100,
      select: {
        id: true,
        unitNumber: true,
        buildingName: true,
        listing: { select: { title: true, address: true } },
      },
    });
    return units.map((unit) => ({
      id: unit.id,
      kind: 'unit' as const,
      label: [unit.listing?.title || unit.listing?.address, unit.buildingName, unit.unitNumber].filter(Boolean).join(' · '),
    }));
  }

  let listingWhere: Prisma.ListingWhereInput = {};
  if (role === 'landlord') listingWhere = { ownerId: userId };
  if (role === 'estate_manager') {
    listingWhere = { orgListings: { some: { org: { ownerId: userId } } } };
  }
  if (role === 'agent') {
    const [explicit, propertyListings] = await Promise.all([
      getAgentPermissionListingIds(userId, 'manage_units', 'manage_tenancy'),
      getAgentPropertyPermissionListingIds(userId, 'manage_units', 'manage_tenancy'),
    ]);
    listingWhere = { id: { in: [...new Set([...explicit, ...propertyListings])] } };
  }
  if (role === 'admin') listingWhere = {};
  if (!['landlord', 'estate_manager', 'agent', 'admin'].includes(role)) return [];

  const listings = await prisma.listing.findMany({
    where: listingWhere,
    orderBy: { title: 'asc' },
    take: role === 'admin' ? 100 : 200,
    select: {
      id: true,
      title: true,
      address: true,
      units: { select: { id: true, unitNumber: true, buildingName: true }, orderBy: { unitNumber: 'asc' }, take: 50 },
    },
  });
  const options: Array<{ id: string; kind: 'listing' | 'unit' | 'building' | 'property'; label: string }> = listings.flatMap((listing) => [
    { id: listing.id, kind: 'listing' as const, label: listing.title || listing.address },
    ...listing.units.map((unit) => ({
      id: unit.id,
      kind: 'unit' as const,
      label: `${unit.buildingName ? `${unit.buildingName} · ` : ''}${unit.unitNumber} · ${listing.title}`,
    })),
  ]);

  const assetOwnerWhere: Prisma.PropertyWhereInput = role === 'admin' ? {} : { ownerId: userId };
  const propertyAssets = await prisma.property.findMany({
    where: ['admin', 'landlord'].includes(role) ? assetOwnerWhere : { id: '__no_property_access__' },
    orderBy: { name: 'asc' },
    take: 100,
    select: { id: true, name: true, address: true },
  });
  options.push(...propertyAssets.map((property) => ({ id: property.id, kind: 'property' as const, label: property.name || property.address })));

  if (role === 'estate_manager' || role === 'admin') {
    const [standaloneUnits, buildings] = await Promise.all([
      prisma.unit.findMany({
        where: { listingId: null, ...(role === 'estate_manager' ? { organization: { ownerId: userId } } : {}) },
        orderBy: { unitNumber: 'asc' },
        take: 100,
        select: { id: true, unitNumber: true, buildingName: true },
      }),
      prisma.building.findMany({
        where: role === 'estate_manager' ? { organization: { ownerId: userId } } : {},
        orderBy: { name: 'asc' },
        take: 100,
        select: { id: true, name: true },
      }),
    ]);
    options.push(...standaloneUnits.map((unit) => ({ id: unit.id, kind: 'unit' as const, label: `${unit.buildingName ? `${unit.buildingName} · ` : ''}${unit.unitNumber}` })));
    options.push(...buildings.map((building) => ({ id: building.id, kind: 'building' as const, label: `${building.name} · common area` })));
  }
  return role === 'agent' ? options.filter((option) => option.kind === 'unit') : options;
}
