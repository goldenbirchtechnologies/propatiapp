import type { UserRole } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { canAccessOrgMaintenance } from '@/lib/facility/org-access';
import { canViewMaintenanceTicket } from '@/lib/facility/tickets';

type TicketLocation = {
  id: string;
  orgId: string | null;
  listingId: string | null;
  spaceId: string | null;
  unitId: string | null;
  tenantId: string | null;
  raisedBy: string;
  assignedTo: string | null;
};

/** Recipients are resolved from current property authority, never from a stale ticket label. */
export async function getMaintenanceStaffRecipientIds(ticket: TicketLocation): Promise<string[]> {
  const recipients = new Set<string>();
  const [org, listing, space, unit] = await Promise.all([
    ticket.orgId ? prisma.organisation.findUnique({ where: { id: ticket.orgId }, select: { ownerId: true } }) : null,
    ticket.listingId ? prisma.listing.findUnique({ where: { id: ticket.listingId }, select: { ownerId: true } }) : null,
    ticket.spaceId ? prisma.space.findUnique({ where: { id: ticket.spaceId }, select: { property: { select: { ownerId: true } } } }) : null,
    ticket.unitId ? prisma.unit.findUnique({ where: { id: ticket.unitId }, select: { listing: { select: { ownerId: true } } } }) : null,
  ]);
  if (org?.ownerId) recipients.add(org.ownerId);
  if (listing?.ownerId) recipients.add(listing.ownerId);
  if (space?.property.ownerId) recipients.add(space.property.ownerId);
  if (unit?.listing?.ownerId) recipients.add(unit.listing.ownerId);

  if (ticket.orgId) {
    const members = await prisma.orgMember.findMany({
      where: { orgId: ticket.orgId, status: 'active', role: { in: ['manager', 'maintenance'] } },
      select: { userId: true },
    });
    const scoped = await Promise.all(members.map(async (member) =>
      member.userId && await canAccessOrgMaintenance(member.userId, ticket.orgId!, ticket.listingId, 'view')
        ? member.userId : null,
    ));
    scoped.forEach((id) => { if (id) recipients.add(id); });
  }

  if (ticket.assignedTo) {
    const assignee = await prisma.user.findUnique({ where: { id: ticket.assignedTo }, select: { id: true, role: true } });
    if (assignee && assignee.role !== 'tenant' && await canViewMaintenanceTicket(
      { id: assignee.id, role: assignee.role as UserRole }, ticket,
    )) recipients.add(assignee.id);
  }
  recipients.delete(ticket.tenantId ?? '');
  recipients.delete(ticket.raisedBy);
  return [...recipients];
}
