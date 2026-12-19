import type { Prisma } from '@prisma/client';

/** Stay dates are UTC calendar days. The departure day is available for another stay. */
export function stayWindow(checkIn: string, checkOut: string, now = new Date()) {
  const validDate = /^\d{4}-\d{2}-\d{2}$/;
  if (!validDate.test(checkIn) || !validDate.test(checkOut) || checkOut <= checkIn) {
    return { ok: false as const, error: 'Choose valid check-in and check-out dates.' };
  }
  const start = new Date(`${checkIn}T00:00:00Z`);
  const end = new Date(`${checkOut}T00:00:00Z`);
  const nights = (end.getTime() - start.getTime()) / 86400000;
  if (!Number.isInteger(nights) || nights < 1 || nights > 365 ||
    start.toISOString().slice(0, 10) !== checkIn || end.toISOString().slice(0, 10) !== checkOut) {
    return { ok: false as const, error: 'Choose a stay between 1 and 365 nights.' };
  }
  if (checkIn < now.toISOString().slice(0, 10)) {
    return { ok: false as const, error: 'Check-in must be today or later.' };
  }
  const overlap = {
    status: { not: 'cancelled' }, checkIn: { lt: checkOut }, checkOut: { gt: checkIn },
  } satisfies Prisma.BookingWhereInput;
  return { ok: true as const, start, end, nights, dates: { gte: checkIn, lt: checkOut }, overlap };
}
