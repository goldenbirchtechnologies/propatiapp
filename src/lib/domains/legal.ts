import type { Prisma } from '@prisma/client';
import { managerScopes } from './management';
import { scopedOrgListings, scopedUnits } from './properties';

/** The agreement list, new agreement options and tenant lookup share one scope. */
export async function estateAgreementScope(userId: string) {
  const scopes = await managerScopes(userId);
  const orgListings = scopedOrgListings(scopes);
  const listing = { orgListings: { some: orgListings } };
  const agreements: Prisma.AgreementWhereInput = {
    OR: [{ landlordId: userId }, { listing }],
  };
  const tenants: Prisma.UserWhereInput = {
    role: 'tenant',
    OR: [
      { tenantApplications: { some: { listing } } },
      { tenantAgreements: { some: { listing } } },
      { currentlyRentingUnits: { some: scopedUnits(scopes) } },
    ],
  };
  return { hasListings: scopes.length > 0, orgListings, agreements, tenants };
}
