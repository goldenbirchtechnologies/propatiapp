import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { hasPermission, includesListing, managerListingScope, managerScopes, membershipSelect } from './management';

const readMessages = 'view_communications';

/** Called with an organisation from the stored conversation or listing relationship. */
export async function canEstateManagerAccessListing(userId: string, orgId: string, listingId: string | null) {
  const org = await prisma.organisation.findUnique({ where: { id: orgId }, select: { ownerId: true } });
  if (!org) return false;
  if (org.ownerId === userId) return true;
  const member = await prisma.orgMember.findUnique({
    where: { orgId_userId: { orgId, userId } },
    select: membershipSelect,
  });
  return !!member && hasPermission(member, readMessages) && includesListing(managerListingScope(member), listingId);
}

/** Both inboxes narrow candidates before pagination. Each record is authorized again. */
export async function managerConversationFilter(userId: string) {
  const scopes = await managerScopes(userId, readMessages);
  const participant = JSON.stringify([{ userId, role: 'estate_manager' }]);
  const direct = Prisma.sql`(org_id IS NULL AND participants @> ${participant}::jsonb)`;
  if (!scopes.length) return direct;
  const conditions = scopes.map(scope => scope.all
    ? Prisma.sql`org_id = ${scope.orgId}`
    : Prisma.sql`(org_id = ${scope.orgId} AND listing_id IN (${Prisma.join(scope.listingIds)}))`);
  return Prisma.sql`${direct} OR (${Prisma.join(conditions, ' OR ')})`;
}
