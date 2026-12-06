import { prisma } from '@/lib/prisma';
import { matchesAgentPermission } from '@/lib/agent-permissions';

export function jsonStrings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

export async function getActiveAgentAssignment(agentId: string, listingId: string) {
  const now = new Date();
  return prisma.agentAssignment.findFirst({
    where: {
      agentId,
      listingId,
      status: 'active',
      OR: [{ effectiveFrom: null }, { effectiveFrom: { lte: now } }],
      AND: [{ OR: [{ effectiveUntil: null }, { effectiveUntil: { gt: now } }] }],
    },
    include: { listing: { select: { id: true, ownerId: true, title: true, address: true } } },
  });
}

export async function getAgentPermissionListingIds(agentId: string, ...accepted: string[]) {
  const now = new Date();
  const assignments = await prisma.agentAssignment.findMany({
    where: {
      agentId,
      status: 'active',
      OR: [{ effectiveFrom: null }, { effectiveFrom: { lte: now } }],
      AND: [{ OR: [{ effectiveUntil: null }, { effectiveUntil: { gt: now } }] }],
    },
    select: { listingId: true, permissions: true },
  });
  return assignments.filter((assignment) => hasAgentPermission(assignment.permissions, ...accepted)).map((assignment) => assignment.listingId);
}

export function hasAgentPermission(permissions: unknown, ...accepted: string[]) {
  return matchesAgentPermission(permissions, ...accepted);
}

/**
 * Listings reachable through a property-level mandate. Property assignments
 * grant the same capabilities as listing assignments, but the listings belong
 * to the property's spaces rather than to the assignment row.
 */
export async function getAgentPropertyPermissionListingIds(agentId: string, ...accepted: string[]) {
  const now = new Date();
  const assignments = await prisma.agentPropertyAssignment.findMany({
    where: {
      agentId,
      status: 'active',
      OR: [{ effectiveFrom: null }, { effectiveFrom: { lte: now } }],
      AND: [{ OR: [{ effectiveUntil: null }, { effectiveUntil: { gt: now } }] }],
    },
    select: { propertyId: true, permissions: true },
  });
  const propertyIds = assignments
    .filter((assignment) => hasAgentPermission(assignment.permissions, ...accepted))
    .map((assignment) => assignment.propertyId);
  if (propertyIds.length === 0) return [];
  const listings = await prisma.listing.findMany({
    where: { OR: [{ propertyId: { in: propertyIds } }, { space: { propertyId: { in: propertyIds } } }] },
    select: { id: true },
  });
  return listings.map((listing) => listing.id);
}

/** Listings an agent may operate as shortlets through an active mandate. */
export async function getAgentShortletListingIds(agentId: string) {
  const accepted = [
    'manage_shortlets',
    'manage_shortlet_bookings',
    'manage_bookings',
    'edit_listings',
    'add_listings',
    'manage_turnover_tasks',
    'manage_turnover',
  ];
  const [listingIds, propertyListingIds] = await Promise.all([
    getAgentPermissionListingIds(agentId, ...accepted),
    getAgentPropertyPermissionListingIds(agentId, ...accepted),
  ]);
  return [...new Set([...listingIds, ...propertyListingIds])];
}

/** Whether the agent may operate on this listing through either mandate shape. */
export async function hasAgentAccessToListing(agentId: string, listingId: string, ...accepted: string[]) {
  const listingAssignment = await getActiveAgentAssignment(agentId, listingId);
  if (listingAssignment) {
    return hasAgentPermission(listingAssignment.permissions, ...accepted);
  }
  const listing = await prisma.listing.findUnique({ where: { id: listingId }, select: { propertyId: true, space: { select: { propertyId: true } } } });
  const propertyId = listing?.propertyId ?? listing?.space?.propertyId ?? null;
  if (!propertyId) return false;
  const now = new Date();
  const assignment = await prisma.agentPropertyAssignment.findFirst({
    where: {
      agentId,
      propertyId,
      status: 'active',
      OR: [{ effectiveFrom: null }, { effectiveFrom: { lte: now } }],
      AND: [{ OR: [{ effectiveUntil: null }, { effectiveUntil: { gt: now } }] }],
    },
    select: { permissions: true },
  });
  return assignment ? hasAgentPermission(assignment.permissions, ...accepted) : false;
}
