import type { Prisma } from '@prisma/client';
import { prisma } from './prisma';
import { hasPermission, memberListingScope, portfolioScope, type ListingScope } from './domains/management';
import { listingLinks } from './domains/properties';
import { ledgerScope } from './domains/payments';
import { maintenanceScope } from './domains/services';
import { resolveWorkspaceContext, type Actor, type WorkspaceContext, type WorkspaceSeat } from './workspace-context';

type Granted = Extract<WorkspaceContext, { allowed: true; access: 'owner' | 'member' }>;

export function canOpenEstateDashboard(actor: Actor, seat: WorkspaceSeat) {
  return actor.role === 'estate_manager' && (seat === 'owner' || seat === 'manager' || seat === 'maintenance');
}

/** Permissions are independent. A right to count ledger rows does not reveal property details. */
export function workspacePermissions(context: Granted) {
  const full = { all: true, listingIds: [] };
  const { member } = context;
  const scope = member ? memberListingScope(member) : full;
  return {
    portfolio: member ? portfolioScope(member) : full,
    maintenance: member ? maintenanceScope(member, 'view') : full,
    ledger: ledgerScope(context),
    leases: !member || (member.role === 'manager' && hasPermission(member, 'view_leases')) ? scope : null,
  };
}

export async function workspaceOverview(actor: Actor, orgId: string) {
  const context = await resolveWorkspaceContext(actor, orgId);
  if (!context.allowed || context.access === 'platform_admin') return null;
  const seat = context.member?.role ?? 'owner';
  const grants = workspacePermissions(context);
  // Check the current organisation link as well as the assignment snapshot for every metric.
  const listing = (scope: ListingScope) => ({ orgListings: { some: listingLinks(orgId, scope) } });
  const portfolio = grants.portfolio && {
    ...listingLinks(orgId, grants.portfolio), listing: { status: { not: 'deleted' } },
  } satisfies Prisma.OrgListingWhereInput;
  const [properties, total, maintenance, ledger, leases] = await Promise.all([
    portfolio ? prisma.orgListing.findMany({
      where: portfolio, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 8,
      select: { listing: { select: { id: true, title: true, status: true, expiresAt: true } } },
    }) : [],
    portfolio ? prisma.orgListing.count({ where: portfolio }) : null,
    grants.maintenance ? prisma.maintenanceTicket.count({ where: {
      orgId, status: { in: ['open', 'assigned', 'in_progress'] },
      ...(!grants.maintenance.all ? { listing: listing(grants.maintenance) } : {}),
    } }) : null,
    grants.ledger ? prisma.transaction.count({ where: { listing: listing(grants.ledger) } }) : null,
    grants.leases ? prisma.agreement.count({ where: {
      type: 'rental', status: 'fully_signed', listing: listing(grants.leases),
    } }) : null,
  ]);
  return {
    id: orgId, name: context.org.name, seat, canOpenEstate: canOpenEstateDashboard(actor, seat),
    metrics: { total, tickets: maintenance, ledger, leases },
    properties: properties.map(({ listing }) => ({
      id: listing.id, title: listing.title,
      published: listing.status === 'active' && (!listing.expiresAt || listing.expiresAt > new Date()),
    })),
  } as const;
}
