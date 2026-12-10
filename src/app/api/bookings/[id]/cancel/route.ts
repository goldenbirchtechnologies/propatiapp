import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { withAuth } from '@/lib/api-auth';

const cancellationSchema = z.object({
  reason: z.enum(['travel_plans_changed', 'dates_changed', 'found_another_place', 'no_longer_travelling', 'other']),
  explanation: z.string().trim().max(1000).optional(),
});

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await withAuth(request, ['tenant']);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;

  try {
    const body = cancellationSchema.parse(await request.json());
    const booking = await prisma.booking.findFirst({
      where: { id, guestId: auth.user.id },
      select: { id: true, status: true, paymentStatus: true, transactionId: true },
    });
    if (!booking) return NextResponse.json({ error: 'Reservation not found.' }, { status: 404 });

    if (booking.status !== 'pending' || booking.paymentStatus !== 'pending' || booking.transactionId) {
      return NextResponse.json({
        error: 'This reservation is not eligible for self-service cancellation. Contact the host for help.',
      }, { status: 409 });
    }

    const updated = await prisma.booking.updateMany({
      where: {
        id,
        guestId: auth.user.id,
        status: 'pending',
        paymentStatus: 'pending',
        transactionId: null,
      },
      data: {
        status: 'cancelled',
        cancelledAt: new Date(),
        cancellationReason: body.reason,
        cancellationNote: body.explanation || null,
      },
    });
    if (!updated.count) {
      return NextResponse.json({ error: 'This reservation has changed. Refresh the page and try again.' }, { status: 409 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Choose a cancellation reason and try again.' }, { status: 400 });
    console.error('POST /api/bookings/[id]/cancel error', error);
    return NextResponse.json({ error: 'We could not cancel this reservation. Please try again.' }, { status: 500 });
  }
}
