import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { getEstateManagerOrganizationIds } from '@/lib/shortlet-management';

export async function getScopedShortletListing(userId: string, role: string, listingId: string) {
  const organizations = role === 'admin' ? [] : await getEstateManagerOrganizationIds(userId);
  const organizationIds = organizations.map((organization) => organization.id);
  return prisma.listing.findFirst({
    where: {
      id: listingId,
      listingType: 'short_let',
      ...(role === 'admin' ? {} : {
        OR: [
          { ownerId: userId },
          { orgListings: { some: { orgId: { in: organizationIds } } } },
        ],
      }),
    },
    select: {
      id: true,
      ownerId: true,
      propertyId: true,
      unitId: true,
      orgListings: {
        where: role === 'admin' ? {} : { orgId: { in: organizationIds } },
        take: 1, select: { orgId: true, org: { select: { ownerId: true } } },
      },
    },
  });
}

export function money(value: Prisma.Decimal | number | string | null | undefined) {
  return new Prisma.Decimal(value ?? 0);
}

export function decimalToNumber(value: Prisma.Decimal | number | string | null | undefined) {
  return Number(money(value).toFixed(2));
}

export function startOfUtcDay(value: Date) {
  return new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()));
}

export function endExclusiveUtcDay(value: Date) {
  const start = startOfUtcDay(value);
  start.setUTCDate(start.getUTCDate() + 1);
  return start;
}
