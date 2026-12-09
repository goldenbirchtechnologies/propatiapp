import type { Prisma } from '@prisma/client';

/** Legacy estate listings can be shared. Never attribute a whole estate's records to one unit. */
export function unitListingScope(unitId: string, legacyListingId?: string | null): Prisma.ListingWhereInput {
  return { OR: [
    { unitId },
    ...(legacyListingId ? [{ id: legacyListingId, unitId: null, units: { none: { id: { not: unitId } } }, estateBuildings: { none: {} } }] : []),
  ] };
}

export function occupancyLabel(unit: { status: string; occupancy: string; occupancyState: string }) {
  if (unit.status === 'MAINTENANCE' || unit.occupancyState === 'under_maintenance') return 'Under maintenance';
  if (unit.occupancyState === 'reserved') return 'Reserved';
  if (unit.occupancy === 'NOTICE_GIVEN') return 'Notice given';
  if (unit.occupancy === 'OCCUPIED' || ['occupied', 'checked_in', 'fully_occupied', 'leased'].includes(unit.occupancyState)) return 'Occupied';
  if (unit.occupancyState === 'partially_occupied') return 'Partially occupied';
  if (unit.status === 'UNAVAILABLE' || unit.occupancyState === 'out_of_service') return 'Unavailable';
  if (unit.occupancyState === 'cleaning') return 'Cleaning';
  return 'Vacant';
}

export function marketplaceLabel(listings: { status: string }[]) {
  if (listings.some((listing) => listing.status === 'active')) return 'Published';
  if (listings.some((listing) => listing.status === 'draft')) return 'Draft';
  return listings.length ? 'Unpublished' : 'Not listed';
}

export function tenancyStatus(agreement: { status: string; startDate: string | Date | null; endDate: string | Date | null }, now = new Date()) {
  if (['terminated', 'expired'].includes(agreement.status)) return 'ended';
  if (agreement.status !== 'fully_signed') return 'pending';
  if (agreement.endDate && new Date(agreement.endDate) < now) return 'ended';
  if (agreement.startDate && new Date(agreement.startDate) > now) return 'upcoming';
  return 'active';
}

export function tenancyStatusWhere(status: string, now: Date): Prisma.AgreementWhereInput {
  if (status === 'pending') return { status: { notIn: ['fully_signed', 'terminated', 'expired'] } };
  if (status === 'ended') return { OR: [{ status: { in: ['terminated', 'expired'] } }, { status: 'fully_signed', endDate: { lt: now } }] };
  const notEnded = { OR: [{ endDate: null }, { endDate: { gte: now } }] };
  if (status === 'upcoming') return { status: 'fully_signed', startDate: { gt: now }, ...notEnded };
  if (status === 'active') return { status: 'fully_signed', AND: [notEnded, { OR: [{ startDate: null }, { startDate: { lte: now } }] }] };
  return {};
}

export function csvCell(value: unknown) {
  const text = String(value ?? '');
  // Spreadsheet programs may execute formula-like cells even inside CSV quotes.
  const safe = /^[\s]*[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}
