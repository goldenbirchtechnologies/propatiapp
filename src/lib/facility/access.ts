import { prisma } from '@/lib/prisma';

export type TenantFacilityLocation = {
  id: string;
  title: string;
  name: string;
  address: string;
  unitLabel: string | null;
  listingId: string | null;
  spaceId: string | null;
  unitId: string | null;
  propertyId: string | null;
};

/** An active signed agreement or a current registered space is the source of access. */
export async function getTenantFacilityLocations(tenantId: string): Promise<TenantFacilityLocation[]> {
  const now = new Date();
  const [agreements, spaces, units] = await Promise.all([
    prisma.agreement.findMany({
      where: {
        tenantId,
        status: 'fully_signed',
        OR: [{ endDate: null }, { endDate: { gte: now } }],
        AND: [{ OR: [{ startDate: null }, { startDate: { lte: now } }] }],
      },
      select: {
        listing: {
          select: {
            id: true, title: true, address: true, propertyId: true, spaceId: true, unitId: true,
            unit: { select: { unitNumber: true } },
            space: { select: { identifier: true, propertyId: true } },
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
    }),
    prisma.space.findMany({
      where: {
        currentTenantId: tenantId,
        OR: [{ leaseEndDate: null }, { leaseEndDate: { gte: now } }],
        AND: [{ OR: [{ leaseStartDate: null }, { leaseStartDate: { lte: now } }] }],
      },
      select: {
        id: true, identifier: true,
        property: { select: { id: true, name: true, address: true } },
        listings: { select: { id: true }, take: 1, orderBy: { createdAt: 'desc' } },
      },
    }),
    prisma.unit.findMany({
      where: {
        currentTenantId: tenantId,
        OR: [{ leaseEndDate: null }, { leaseEndDate: { gte: now } }],
        AND: [{ OR: [{ leaseStartDate: null }, { leaseStartDate: { lte: now } }] }],
      },
      select: {
        id: true, unitNumber: true,
        listing: { select: { id: true, title: true, address: true, propertyId: true, spaceId: true } },
        building: { select: { name: true, streetAddress: true, city: true } },
        organization: { select: { name: true, address: true } },
      },
    }),
  ]);

  const locations = new Map<string, TenantFacilityLocation>();
  for (const agreement of agreements) {
    const listing = agreement.listing;
    if (!listing) continue;
    const location: TenantFacilityLocation = {
      id: listing.id,
      title: listing.title,
      name: listing.title,
      address: listing.address,
      unitLabel: listing.space?.identifier ?? listing.unit?.unitNumber ?? null,
      listingId: listing.id,
      spaceId: listing.spaceId,
      unitId: listing.unitId,
      propertyId: listing.propertyId ?? listing.space?.propertyId ?? null,
    };
    locations.set(`listing:${listing.id}`, location);
  }
  for (const space of spaces) {
    const listingId = space.listings[0]?.id ?? null;
    if (listingId && locations.has(`listing:${listingId}`)) continue;
    locations.set(`space:${space.id}`, {
      id: space.id,
      title: space.property.name,
      name: space.property.name,
      address: space.property.address,
      unitLabel: space.identifier,
      listingId,
      spaceId: space.id,
      unitId: null,
      propertyId: space.property.id,
    });
  }
  for (const unit of units) {
    if (unit.listing?.id && locations.has(`listing:${unit.listing.id}`)) continue;
    const name = unit.listing?.title ?? unit.building?.name ?? unit.organization.name;
    const address = unit.listing?.address ?? unit.building?.streetAddress ?? unit.organization.address ?? 'Address not recorded';
    locations.set(`unit:${unit.id}`, {
      id: unit.id,
      title: name,
      name,
      address,
      unitLabel: unit.unitNumber,
      listingId: unit.listing?.id ?? null,
      spaceId: unit.listing?.spaceId ?? null,
      unitId: unit.id,
      propertyId: unit.listing?.propertyId ?? null,
    });
  }
  return [...locations.values()];
}

export async function findTenantFacilityLocation(
  tenantId: string,
  input: { locationId?: string | null; listingId?: string | null; spaceId?: string | null; unitId?: string | null },
): Promise<TenantFacilityLocation | null> {
  const locations = await getTenantFacilityLocations(tenantId);
  return locations.find((location) =>
    (!input.locationId || location.id === input.locationId) &&
    (!input.listingId || location.listingId === input.listingId) &&
    (!input.spaceId || location.spaceId === input.spaceId) &&
    (!input.unitId || location.unitId === input.unitId)
  ) ?? null;
}
