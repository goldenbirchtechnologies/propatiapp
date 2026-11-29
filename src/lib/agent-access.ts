import { prisma } from '@/lib/prisma';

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
  const current = jsonStrings(permissions);
  return accepted.some((permission) => current.includes(permission));
}
