import type { Prisma } from '@prisma/client';
import type { ListingScope, OrganisationScope } from './management';

export function listingLinks(orgId: string, scope: ListingScope): Prisma.OrgListingWhereInput {
  return scope.all ? { orgId } : { orgId, listingId: { in: scope.listingIds } };
}

/** Applying a snapshot in org A must never unlock the same ID in org B. */
export function scopedOrgListings(scopes: OrganisationScope[]): Prisma.OrgListingWhereInput {
  return {
    OR: scopes.map(scope => listingLinks(scope.orgId, scope)),
  };
}

export function scopedUnits(scopes: OrganisationScope[]): Prisma.UnitWhereInput {
  return {
    OR: scopes.map(({ orgId, all, listingIds }) =>
      all ? { organizationId: orgId } : { organizationId: orgId, listingId: { in: listingIds } }),
  };
}
