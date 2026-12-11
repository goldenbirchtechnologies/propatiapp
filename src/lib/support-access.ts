import type { UserRole } from '@prisma/client';
import { prisma } from '@/lib/prisma';

export async function getPrimaryOrganisationId(userId: string) {
  const membership = await prisma.orgMember.findFirst({
    where: { userId, status: 'active' },
    select: { orgId: true },
    orderBy: { createdAt: 'asc' },
  });
  if (membership) return membership.orgId;

  const owned = await prisma.organisation.findFirst({ where: { ownerId: userId }, select: { id: true }, orderBy: { createdAt: 'asc' } });
  return owned?.id ?? null;
}

export function canAccessSupportTicket(actor: { id: string; role: UserRole }, ticket: { requesterId: string; assignedToId: string | null }) {
  return actor.role === 'admin' || ticket.requesterId === actor.id || ticket.assignedToId === actor.id;
}

export function canManageSupportTicket(role: UserRole) {
  return role === 'admin';
}
