import { prisma } from '@/lib/prisma';
import { photoQuery, paymentsFor } from './data';
import { unitCounts } from './model';

const listingQuery = {
  select: {
    id: true,
    title: true,
    price: true,
    pricePeriod: true,
    listingType: true,
    status: true,
    createdAt: true,
    verification: {
      select: {
        overallStatus: true,
        l1Status: true,
        l2Status: true,
        l3Status: true,
        l4Status: true,
        l5Status: true,
      },
    },
  },
  orderBy: { createdAt: 'desc' },
} as const;

export async function getProperty(ownerId: string, id: string) {
  const property = await prisma.property.findFirst({
    where: { id, ownerId },
    select: {
      id: true,
      name: true,
      category: true,
      subtype: true,
      address: true,
      city: true,
      state: true,
      description: true,
      intendedUse: true,
      facilities: true,
      createdAt: true,
      updatedAt: true,
      verificationStatus: true,
      onboardingStatus: true,
      photos: photoQuery,
      listings: { ...listingQuery, where: { spaceId: null } },
      spaces: {
        orderBy: { identifier: 'asc' },
        select: {
          id: true,
          identifier: true,
          operationalStatus: true,
          createdAt: true,
          category: { select: { spaceType: true } },
          _count: { select: { photos: true } },
          listings: listingQuery,
        },
      },
    },
  });
  if (!property) return null;
  const { spaces, facilities, listings, createdAt, updatedAt, ...rest } = property;
  const summary = unitCounts(spaces, listings.filter((l) => l.status === 'active').length);
  const linked = [
    ...listings.map((l) => ({ ...l, unit: null })),
    ...spaces.flatMap((u) => u.listings.map((l) => ({ ...l, unit: u.identifier }))),
  ].filter((l) => l.status !== 'deleted');
  const selected =
    facilities && typeof facilities === 'object' && !Array.isArray(facilities)
      ? facilities.selected
      : facilities;
  return {
    ...rest,
    summary,
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
    amenities: Array.isArray(selected) ? selected.filter((a): a is string => typeof a === 'string') : [],
    units: spaces.map((u) => ({
      id: u.id,
      identifier: u.identifier,
      type: u.category.spaceType,
      photos: u._count.photos,
      status: u.operationalStatus,
      live: u.listings.filter((l) => l.status === 'active').length,
      createdAt: u.createdAt.toISOString(),
    })),
    listings: linked.map((l) => ({
      ...l,
      price: Number(l.price),
      createdAt: l.createdAt.toISOString(),
    })),
    payments: await paymentsFor(ownerId, { propertyId: id }),
  };
}

export type PropertyView = NonNullable<Awaited<ReturnType<typeof getProperty>>>;
