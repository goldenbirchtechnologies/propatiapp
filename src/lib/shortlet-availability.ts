import { prisma } from '@/lib/prisma';
import type { Prisma } from '@prisma/client';

export async function quoteShortletStay(listingId: string, checkIn: string, checkOut: string, guests: number, database: Prisma.TransactionClient = prisma) {
  const validDate = /^\d{4}-\d{2}-\d{2}$/;
  if (!validDate.test(checkIn) || !validDate.test(checkOut) || checkOut <= checkIn) return { ok: false as const, error: 'Choose valid check-in and check-out dates.' };
  const start = new Date(`${checkIn}T00:00:00Z`);
  const end = new Date(`${checkOut}T00:00:00Z`);
  const nights = Math.round((end.getTime() - start.getTime()) / 86400000);
  if (!Number.isFinite(nights) || nights < 1 || nights > 365 || start.toISOString().slice(0, 10) !== checkIn || end.toISOString().slice(0, 10) !== checkOut) return { ok: false as const, error: 'Choose a stay between 1 and 365 nights.' };
  if (checkIn < new Date().toISOString().slice(0, 10)) return { ok: false as const, error: 'Check-in must be today or later.' };
  const listing = await database.listing.findUnique({ where: { id: listingId }, select: { status: true, listingType: true, price: true, minimumStay: true, guestsCount: true } });
  if (!listing || listing.status !== 'active' || listing.listingType !== 'short_let') return { ok: false as const, error: 'This stay is not available.' };
  if (!Number.isInteger(guests) || guests < 1 || (listing.guestsCount && guests > listing.guestsCount)) return { ok: false as const, error: `This stay allows up to ${listing.guestsCount || 1} guests.` };
  if (nights < (listing.minimumStay || 1)) return { ok: false as const, error: `Minimum stay is ${listing.minimumStay} nights.` };
  const [slots, overlap] = await Promise.all([
    database.calendarSlot.findMany({ where: { listingId, date: { gte: checkIn, lt: checkOut } }, select: { date: true, status: true, price: true } }),
    database.booking.findFirst({ where: { listingId, status: { not: 'cancelled' }, checkIn: { lt: checkOut }, checkOut: { gt: checkIn } }, select: { id: true } }),
  ]);
  if (overlap || slots.some((slot) => slot.status !== 'available')) return { ok: false as const, error: 'Selected dates include unavailable nights.' };
  const rates = new Map(slots.map((slot) => [slot.date, slot.price ? Number(slot.price) : null]));
  let totalPrice = 0;
  for (let day = new Date(start); day < end; day.setUTCDate(day.getUTCDate() + 1)) {
    const override = rates.get(day.toISOString().slice(0, 10));
    totalPrice += override === null || override === undefined ? Number(listing.price) : override;
  }
  return { ok: true as const, nights, totalPrice, basePrice: Number(listing.price) };
}
