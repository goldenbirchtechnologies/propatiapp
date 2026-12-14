import { prisma } from '@/lib/prisma';
import { unitCounts, type Asset } from './model';

export const photoQuery = {
  select: { id: true, url: true, isCover: true },
  orderBy: [{ isCover: 'desc' as const }, { sortOrder: 'asc' as const }, { createdAt: 'asc' as const }],
};

// Standalone property listings and space listings are disjoint. Do not count the same listing twice.
export async function getPortfolio(ownerId: string): Promise<Asset[]> {
  const properties = await prisma.property.findMany({
    where: { ownerId },
    orderBy: { updatedAt: 'desc' },
    select: {
      id: true,
      name: true,
      category: true,
      city: true,
      state: true,
      address: true,
      updatedAt: true,
      verificationStatus: true,
      onboardingStatus: true,
      photos: { ...photoQuery, take: 1 },
      _count: { select: { listings: { where: { spaceId: null, status: 'active' } } } },
      spaces: {
        select: {
          operationalStatus: true,
          listings: { where: { status: 'active' }, select: { status: true } },
        },
      },
    },
  });
  return properties.map(({ photos, spaces, _count, updatedAt, ...asset }) => ({
    ...asset,
    updatedAt: updatedAt.toISOString(),
    cover: photos[0]?.url ?? null,
    ...unitCounts(spaces, _count.listings),
  }));
}

export async function paymentsFor(ownerId: string, scope: { propertyId: string } | { spaceId: string }) {
  const rows = await prisma.transaction.findMany({
    where: {
      payeeId: ownerId,
      currency: 'NGN',
      OR: [
        scope,
        { listing: scope },
        ...('propertyId' in scope ? [{ space: scope }, { listing: { space: scope } }] : []),
      ],
    },
    select: {
      id: true,
      status: true,
      type: true,
      amount: true,
      paidAt: true,
      createdAt: true,
      description: true,
    },
    orderBy: { createdAt: 'desc' },
  });
  return rows
    .map(({ createdAt, paidAt, amount, ...row }) => ({
      ...row,
      at: (paidAt ?? createdAt).toISOString(),
      amount: Number(amount) / 100,
    }))
    .sort((a, b) => b.at.localeCompare(a.at));
}
