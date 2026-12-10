import { MaintenanceCategory, MaintenancePriority, MaintenanceStatus, Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { MAINTENANCE_SUBCATEGORIES } from '@/lib/facility/maintenance';

const statusGroups: Record<string, MaintenanceStatus[]> = {
  open: ['open'], progress: ['assigned', 'in_progress'], awaiting: ['resolved'], resolved: ['closed'],
};

export function tenantTicketWhere(tenantId: string, params: URLSearchParams): Prisma.MaintenanceTicketWhereInput {
  const and: Prisma.MaintenanceTicketWhereInput[] = [{ tenantId }];
  const q = params.get('q')?.trim().slice(0, 200);
  if (q) and.push({ OR: [
    { reference: { contains: q, mode: 'insensitive' } },
    { id: { contains: q, mode: 'insensitive' } },
    { title: { contains: q, mode: 'insensitive' } },
    { description: { contains: q, mode: 'insensitive' } },
    { listing: { title: { contains: q, mode: 'insensitive' } } },
    { listing: { address: { contains: q, mode: 'insensitive' } } },
    { space: { identifier: { contains: q, mode: 'insensitive' } } },
    { space: { property: { name: { contains: q, mode: 'insensitive' } } } },
    { unit: { unitNumber: { contains: q, mode: 'insensitive' } } },
    { unit: { building: { name: { contains: q, mode: 'insensitive' } } } },
    { unit: { organization: { name: { contains: q, mode: 'insensitive' } } } },
    { assignedToUser: { fullName: { contains: q, mode: 'insensitive' } } },
  ] });

  const property = params.get('property')?.trim();
  if (property) and.push({ OR: [
    { listing: { title: property } },
    { space: { property: { name: property } } },
    { unit: { building: { name: property } } },
    { unit: { organization: { name: property } } },
  ] });
  const unit = params.get('unit')?.trim();
  if (unit) and.push({ OR: [
    { space: { identifier: unit } }, { space: { name: unit } }, { unit: { unitNumber: unit } },
  ] });
  const category = params.get('category');
  if (category && (MAINTENANCE_SUBCATEGORIES.includes(category as typeof MAINTENANCE_SUBCATEGORIES[number]) || Object.values(MaintenanceCategory).includes(category as MaintenanceCategory))) {
    const legacy = Object.values(MaintenanceCategory).includes(category as MaintenanceCategory);
    and.push(legacy ? { OR: [
      { subcategory: category }, { subcategory: null, category: category as MaintenanceCategory },
    ] } : { subcategory: category });
  }
  const priority = params.get('priority');
  if (priority && Object.values(MaintenancePriority).includes(priority as MaintenancePriority)) {
    and.push({ priority: priority as MaintenancePriority });
  }
  const status = params.get('status');
  if (statusGroups[status ?? '']) and.push({ status: { in: statusGroups[status!] } });
  else if (status && Object.values(MaintenanceStatus).includes(status as MaintenanceStatus)) and.push({ status: status as MaintenanceStatus });
  const date = params.get('date');
  if (date === '7d' || date === '30d') and.push({ createdAt: { gte: new Date(Date.now() - Number(date.slice(0, -1)) * 86_400_000) } });
  const contractor = params.get('contractor')?.trim();
  if (contractor) and.push({ assignedToUser: { fullName: contractor } });
  const target = params.get('target');
  const now = new Date();
  if (target === 'not_recorded') and.push({ resolutionDueAt: null });
  if (target === 'on_track') and.push({ resolutionDueAt: { gte: now }, resolvedAt: null });
  if (target === 'overdue') and.push({ resolutionDueAt: { lt: now }, resolvedAt: null });
  if (target === 'met') and.push({ resolutionDueAt: { not: null }, resolvedAt: { lte: prisma.maintenanceTicket.fields.resolutionDueAt } });
  if (target === 'missed') and.push({ resolutionDueAt: { not: null }, resolvedAt: { gt: prisma.maintenanceTicket.fields.resolutionDueAt } });
  return { AND: and };
}

export function ticketOrderBy(sort: string | null): Prisma.MaintenanceTicketOrderByWithRelationInput[] {
  if (sort === 'oldest') return [{ createdAt: 'asc' }, { id: 'asc' }];
  if (sort === 'title') return [{ title: 'asc' }, { createdAt: 'desc' }];
  if (sort === 'priority') return [{ priority: 'desc' }, { createdAt: 'desc' }];
  if (sort === 'status') return [{ status: 'asc' }, { createdAt: 'desc' }];
  return [{ createdAt: 'desc' }, { id: 'desc' }];
}

export const ticketListInclude = {
  listing: { select: { id: true, title: true, address: true, area: true } },
  space: { select: { id: true, identifier: true, name: true, property: { select: { name: true, address: true } } } },
  unit: { select: { id: true, unitNumber: true, building: { select: { name: true, streetAddress: true } }, organization: { select: { name: true, address: true } } } },
  assignedToUser: { select: { id: true, fullName: true } },
} satisfies Prisma.MaintenanceTicketInclude;
