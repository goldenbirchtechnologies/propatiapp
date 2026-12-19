import type { Prisma } from '@prisma/client';
import type { ListingFilters } from '@/lib/validators';
import { normalizeCompareIds } from '@/lib/compare-selection';
import { publicListingWhere } from '@/lib/public-listing';
import { stayWindow } from './shortlets';

export function comparisonQuery(ids: string[]) {
  const unique = normalizeCompareIds(ids);
  return { ids: unique, where: { ...publicListingWhere, id: { in: unique } } };
}

const ordering = {
  newest: { createdAt: 'desc' },
  price_asc: { price: 'asc' },
  price_desc: { price: 'desc' },
  most_verified: { verificationTier: 'desc' },
} satisfies Record<ListingFilters['sortBy'], Prisma.ListingOrderByWithRelationInput>;

/** Validated public filters can only narrow the publication rules, including for counts. */
export function listingSearch(filters: ListingFilters, boosts: string[] = [], now = new Date()) {
  const { page, limit, sortBy, q, ids, ownerId, location, collection } = filters;
  const where: Prisma.ListingWhereInput = ids !== undefined
    ? comparisonQuery(ids.split(',')).where : { ...publicListingWhere };
  const and: Prisma.ListingWhereInput[] = [];
  if (ownerId) where.ownerId = ownerId;
  if (q) {
    const text = { contains: q, mode: 'insensitive' as const };
    where.OR = [{ id: q.trim() }, { title: text }, { description: text }, { area: text }, { address: text }];
  }
  if (filters.listingType) where.listingType = filters.listingType;
  if (filters.listingType === 'rent' && filters.pricePeriod) {
    where.pricePeriod = { in: filters.pricePeriod === 'month' ? ['month', 'monthly'] : ['year', 'yearly'] };
  }
  if (collection === 'featured') and.push({ OR: [{ isFeatured: true }, { id: { in: boosts } }] });
  if (collection === 'land') and.push({ propertyType: 'land' });
  if (collection === 'commercial') and.push({ OR: [
    { listingType: 'commercial' }, { propertyType: { in: ['office', 'shop', 'warehouse'] } },
  ] });
  if (filters.availability === 'now') and.push({ OR: [{ availableFrom: null }, { availableFrom: { lte: now } }] });
  if (filters.availability === 'upcoming') where.availableFrom = { gt: now };
  if (filters.propertyType) where.propertyType = filters.propertyType;
  if (filters.area) where.area = { contains: filters.area, mode: 'insensitive' };
  if (filters.state) where.state = filters.state;
  if (location) {
    const text = { contains: location, mode: 'insensitive' as const };
    and.push({ OR: [{ area: text }, { city: text }, { state: text }, { address: text }] });
  }
  if (filters.minPrice !== undefined || filters.maxPrice !== undefined) {
    and.push({ price: { gte: filters.minPrice, lte: filters.maxPrice } });
  }
  if (filters.minBedrooms !== undefined || filters.maxBedrooms !== undefined) {
    where.bedrooms = { gte: filters.minBedrooms, lte: filters.maxBedrooms };
  }
  if (filters.minBathrooms !== undefined) where.bathrooms = { gte: filters.minBathrooms };
  if (filters.minSize !== undefined || filters.maxSize !== undefined) {
    where.sizeSqm = { gte: filters.minSize, lte: filters.maxSize };
  }
  if (filters.verificationTier) where.verificationTier = filters.verificationTier;
  if (filters.verifiedOnly || filters.titleReviewed) {
    where.verification = {
      ...(filters.verifiedOnly ? { overallStatus: 'certified' } : {}),
      ...(filters.titleReviewed ? { l1Status: 'approved' } : {}),
    };
  }
  if (filters.furnished !== undefined) where.furnished = filters.furnished;
  if (filters.minGuests !== undefined) where.guestsCount = { gte: filters.minGuests };
  if (filters.instantBook) where.bookingModel = 'instant_book';
  if (filters.amenities) where.amenities = { array_contains: filters.amenities.split(',').filter(Boolean) };
  if (filters.checkIn !== undefined || filters.checkOut !== undefined) {
    const stay = stayWindow(filters.checkIn ?? '', filters.checkOut ?? '', now);
    if (!stay.ok) return stay;
    where.calendarSlots = { none: { date: stay.dates, status: { not: 'available' } } };
    where.bookings = { none: stay.overlap };
    and.push({ OR: [{ minimumStay: null }, { minimumStay: { lte: stay.nights } }] });
  }
  if (and.length) where.AND = and;
  return { ok: true as const, where, orderBy: ordering[sortBy], skip: (page - 1) * limit, take: limit };
}
