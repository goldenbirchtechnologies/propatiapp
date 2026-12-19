import { stayWindow } from './domains/shortlets';
import { prisma } from '@/lib/prisma';
import type { Prisma } from '@prisma/client';

export async function quoteShortletStay(listingId: string, checkIn: string, checkOut: string, guests: number, database: Prisma.TransactionClient = prisma, unitId?: string) {
  const stay = stayWindow(checkIn, checkOut);
  if (!stay.ok) return stay;
  const { start, end, nights } = stay;
  const listing = await database.listing.findUnique({ where: { id: listingId }, select: { status: true, listingType: true, price: true, minimumStay: true, guestsCount: true } });
  if (!listing || listing.status !== 'active' || listing.listingType !== 'short_let') return { ok: false as const, error: 'This stay is not available.' };
  let nightlyPrice = Number(listing.price);
  if (unitId) {
    const unit = await database.unit.findFirst({
      where: { id: unitId, listingId, isListed: true },
      select: { rent: true },
    });
    if (!unit) return { ok: false as const, error: 'That hotel room is not available.' };
    nightlyPrice = Number(unit.rent);
  }
  if (!Number.isInteger(guests) || guests < 1 || (listing.guestsCount && guests > listing.guestsCount)) return { ok: false as const, error: `This stay allows up to ${listing.guestsCount || 1} guests.` };
  if (nights < (listing.minimumStay || 1)) return { ok: false as const, error: `Minimum stay is ${listing.minimumStay} nights.` };
  const [slots, overlap] = await Promise.all([
    database.calendarSlot.findMany({ where: { listingId, date: stay.dates }, select: { date: true, status: true, price: true } }),
    database.booking.findFirst({ where: { listingId, ...(unitId ? { unitId } : {}), ...stay.overlap }, select: { id: true } }),
  ]);
  if (overlap || slots.some((slot) => slot.status !== 'available')) return { ok: false as const, error: 'Selected dates include unavailable nights.' };
  const rates = new Map(slots.map((slot) => [slot.date, slot.price ? Number(slot.price) : null]));
  let totalPrice = 0;
  for (let day = new Date(start); day < end; day.setUTCDate(day.getUTCDate() + 1)) {
    const override = rates.get(day.toISOString().slice(0, 10));
    totalPrice += override === null || override === undefined ? nightlyPrice : override;
  }
  return { ok: true as const, nights, totalPrice, basePrice: nightlyPrice };
}
