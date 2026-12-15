import { alertData } from '@/i18n/alert-data';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';

const decisionSchema = z.object({ decision: z.enum(['confirm', 'decline', 'complete']) });

const DECISION_STATUS = {
  confirm: { from: 'pending', to: 'confirmed' },
  decline: { from: 'pending', to: 'declined' },
  complete: { from: 'confirmed', to: 'completed' },
} as const;

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await withAuth(request, ['landlord']);
  if (auth instanceof NextResponse) return auth;

  const { id } = await params;
  try {
    const { decision } = decisionSchema.parse(await request.json());
    const transition = DECISION_STATUS[decision];
    const booking = await prisma.inspectionBooking.findFirst({
      where: {
        id,
        ownerId: auth.user.id,
        listing: { is: { ownerId: auth.user.id } },
      },
      include: {
        listing: { select: { id: true, title: true } },
        visitor: { select: { id: true } },
      },
    });

    if (!booking) return NextResponse.json({ error: 'Inspection request not found.' }, { status: 404 });
    if (booking.status !== transition.from) {
      return NextResponse.json({ error: 'This inspection request has already changed.' }, { status: 409 });
    }

    const updated = await prisma.inspectionBooking.updateMany({
      where: {
        id,
        ownerId: auth.user.id,
        status: transition.from,
        listing: { is: { ownerId: auth.user.id } },
      },
      data: { status: transition.to },
    });
    if (!updated.count) return NextResponse.json({ error: 'This inspection request has already changed.' }, { status: 409 });

    const saved = await prisma.inspectionBooking.findUniqueOrThrow({ where: { id } });
    const notice = {
      confirm: { title: 'Inspection confirmed', body: `Your inspection request for ${booking.listing.title} on ${booking.date} (${booking.timeSlot}) was confirmed.` },
      decline: { title: 'Inspection request declined', body: `Your inspection request for ${booking.listing.title} on ${booking.date} (${booking.timeSlot}) was declined.` },
      complete: { title: 'Inspection marked completed', body: `The inspection for ${booking.listing.title} on ${booking.date} was marked completed.` },
    }[decision];

    await prisma.notification.create({
      data: {
        userId: booking.visitor.id,
        type: 'system',
        title: notice.title,
        body: notice.body,
        data: { alert: alertData(decision, { property: booking.listing.title, date: String(booking.date), slot: booking.timeSlot }), inspectionBookingId: booking.id, listingId: booking.listing.id, status: saved.status },
      },
    }).catch((error) => console.error('Landlord inspection notification error', error));

    return NextResponse.json({ success: true, booking: saved });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Choose a valid inspection action.' }, { status: 400 });
    console.error('Landlord inspection update error', error);
    return NextResponse.json({ error: 'Could not update this inspection.' }, { status: 500 });
  }
}
