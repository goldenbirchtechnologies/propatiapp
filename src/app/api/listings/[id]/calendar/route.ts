import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { withAuth, errorResponse } from '@/lib/api-auth';
import { createCalendarSlotSchema, bulkCalendarSlotsSchema } from '@/lib/validators.short-let';
import { hasAgentAccessToListing } from '@/lib/agent-access';

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const searchParams = request.nextUrl.searchParams;
    const start = searchParams.get('start');
    const end = searchParams.get('end');

    const listing = await prisma.listing.findUnique({
      where: { id: id },
      select: { id: true, ownerId: true },
    });

    if (!listing) return NextResponse.json({ error: 'Listing not found' }, { status: 404 });

    const where: Record<string, unknown> = { listingId: id };
    if (start && end) {
      where.date = { gte: start, lte: end };
    }

    const [slots, bookings] = await Promise.all([prisma.calendarSlot.findMany({
      where,
      orderBy: { date: 'asc' },
    }), prisma.booking.findMany({
      where: { listingId: id, status: { not: 'cancelled' }, ...(start && end ? { checkIn: { lte: end }, checkOut: { gt: start } } : {}) },
      select: { checkIn: true, checkOut: true },
    })]);
    const booked = new Set<string>();
    for (const booking of bookings) {
      for (let day = new Date(`${booking.checkIn}T00:00:00Z`); day < new Date(`${booking.checkOut}T00:00:00Z`); day.setUTCDate(day.getUTCDate() + 1)) {
        const date = day.toISOString().slice(0, 10);
        if ((!start || date >= start) && (!end || date <= end)) booked.add(date);
      }
    }

    return NextResponse.json({ slots: [...slots.filter((slot) => !booked.has(slot.date)), ...Array.from(booked, (date) => ({ date, status: 'booked', price: null }))] });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const body = await request.json();
    const isBulk = body.startDate && body.endDate;

    const listing = await prisma.listing.findUnique({
      where: { id: id },
      select: { id: true, ownerId: true, listingType: true },
    });

    if (!listing) return NextResponse.json({ error: 'Listing not found' }, { status: 404 });
    const isAssignedAgent = user.role === 'agent' && await hasAgentAccessToListing(user.id, id, 'manage_shortlets', 'manage_shortlet_bookings', 'manage_bookings', 'edit_listings', 'add_listings');
    if (listing.ownerId !== user.id && !isAssignedAgent && user.role !== 'admin') {
      return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    }

    if (isBulk) {
      const validated = bulkCalendarSlotsSchema.parse(body);
      const start = new Date(validated.startDate);
      const end = new Date(validated.endDate);
      const days: string[] = [];
      for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
        days.push(new Date(d).toISOString().split('T')[0]);
      }

      const results = await prisma.$transaction(async (tx) => {
        // Check the same half-open stay interval as booking creation, including pending requests.
        const overlap = await tx.booking.findFirst({
          where: {
            listingId: id,
            status: { not: 'cancelled' },
            checkIn: { lte: validated.endDate },
            checkOut: { gt: validated.startDate },
          },
          select: { id: true },
        });
        if (overlap) return null;
        return Promise.all(days.map((date) =>
          tx.calendarSlot.upsert({
            where: { listingId_date: { listingId: id, date } },
            update: { status: validated.status, price: validated.price ?? undefined, reason: validated.reason },
            create: { listingId: id, date, status: validated.status, price: validated.price ?? undefined, reason: validated.reason },
          })
        ));
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      if (!results) {
        return NextResponse.json({ error: 'A reservation covers this night. Refresh the calendar.' }, { status: 409 });
      }

      return NextResponse.json({ slots: results }, { status: 201 });
    }

    const validated = createCalendarSlotSchema.parse(body);
    const slot = await prisma.calendarSlot.create({
      data: {
        listingId: id,
        date: validated.date,
        status: validated.status,
        price: validated.price,
        reason: validated.reason,
      },
    });

    return NextResponse.json({ slot }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
