import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { managerScopes } from './domains/management';
import { scopedOrgListings } from './domains/properties';

/** Data scope only. The calling application or agreement still authorizes the action. */
export async function managedListingWhere(userId: string): Promise<Prisma.ListingWhereInput> {
  const scopes = await managerScopes(userId);
  if (!scopes.length) return { ownerId: userId };
  return { OR: [{ ownerId: userId }, { orgListings: { some: scopedOrgListings(scopes) } }] };
}

export async function userManagesListing(userId: string, listingId: string): Promise<boolean> {
  const listing = await prisma.listing.findFirst({
    where: { id: listingId, ...await managedListingWhere(userId) },
    select: { id: true },
  });
  return !!listing;
}
