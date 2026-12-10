import type { UserRole } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { getActiveAgentAssignment, hasAgentPermission } from '@/lib/agent-access';
import { canAccessOrgMaintenance, type MaintenanceOrgAction } from '@/lib/facility/org-access';

type TicketAccess = {
  id: string;
  tenantId: string | null;
  raisedBy: string;
  assignedTo: string | null;
  listingId: string | null;
  spaceId: string | null;
  unitId?: string | null;
  orgId: string | null;
};

type Actor = { id: string; role: UserRole };

export async function canViewMaintenanceTicket(actor: Actor, ticket: TicketAccess) {
  if (actor.role === 'admin') return true;
  if (actor.role === 'tenant') return ticket.tenantId === actor.id || ticket.raisedBy === actor.id;
  if (actor.role === 'landlord') {
    if (ticket.listingId) {
      const listing = await prisma.listing.findFirst({ where: { id: ticket.listingId, ownerId: actor.id }, select: { id: true } });
      if (listing) return true;
    }
    if (ticket.spaceId) {
      const space = await prisma.space.findFirst({
        where: { id: ticket.spaceId, property: { ownerId: actor.id } }, select: { id: true },
      });
      if (space) return true;
    }
    if (ticket.unitId && await prisma.unit.findFirst({
      where: { id: ticket.unitId, listing: { ownerId: actor.id } }, select: { id: true },
    })) return true;
    return false;
  }
  if (actor.role === 'estate_manager') {
    if (ticket.orgId && await canAccessOrgMaintenance(actor.id, ticket.orgId, ticket.listingId, 'view')) return true;
    if (ticket.spaceId && await prisma.space.findFirst({
      where: { id: ticket.spaceId, property: { ownerId: actor.id } }, select: { id: true },
    })) return true;
    if (ticket.unitId) {
      const unit = await prisma.unit.findUnique({ where: { id: ticket.unitId }, select: { organizationId: true, listingId: true } });
      if (unit && await canAccessOrgMaintenance(actor.id, unit.organizationId, unit.listingId, 'view')) return true;
    }
    return false;
  }
  if (actor.role === 'agent' && ticket.listingId) {
    const assignment = await getActiveAgentAssignment(actor.id, ticket.listingId);
    return !!assignment && hasAgentPermission(assignment.permissions, 'manage_maintenance_tickets', 'manage_maintenance');
  }
  return false;
}

export async function canManageMaintenanceTicket(actor: Actor, ticket: TicketAccess, action: MaintenanceOrgAction = 'update') {
  if (actor.role === 'admin') return true;
  if (actor.role === 'landlord') {
    if (ticket.listingId && await prisma.listing.findFirst({
      where: { id: ticket.listingId, ownerId: actor.id }, select: { id: true },
    })) return true;
    if (ticket.spaceId && await prisma.space.findFirst({
      where: { id: ticket.spaceId, property: { ownerId: actor.id } }, select: { id: true },
    })) return true;
    if (ticket.unitId && await prisma.unit.findFirst({
      where: { id: ticket.unitId, listing: { ownerId: actor.id } }, select: { id: true },
    })) return true;
    return false;
  }
  if (actor.role === 'estate_manager') {
    if (ticket.orgId && await canAccessOrgMaintenance(actor.id, ticket.orgId, ticket.listingId, action)) return true;
    if (ticket.spaceId && await prisma.space.findFirst({
      where: { id: ticket.spaceId, property: { ownerId: actor.id } }, select: { id: true },
    })) return true;
    if (ticket.unitId) {
      const unit = await prisma.unit.findUnique({ where: { id: ticket.unitId }, select: { organizationId: true, listingId: true } });
      if (unit && await canAccessOrgMaintenance(actor.id, unit.organizationId, unit.listingId, action)) return true;
    }
    return false;
  }
  if (actor.role === 'agent' && ticket.listingId) {
    const assignment = await getActiveAgentAssignment(actor.id, ticket.listingId);
    return !!assignment && hasAgentPermission(assignment.permissions, 'manage_maintenance_tickets', 'manage_maintenance');
  }
  return false;
}
