import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';

const schema = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), timeSlot: z.enum(['morning', 'afternoon', 'evening']), inspectionType: z.enum(['in_person', 'virtual']), notes: z.string().max(1000).optional() });
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await withAuth(request); if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    const input = schema.parse(await request.json());
    if (input.date <= new Date().toISOString().slice(0, 10)) return NextResponse.json({ error: 'Choose a future date.' }, { status: 400 });
    const result = await prisma.inspectionBooking.updateMany({ where: { id, visitorId: auth.user.id, status: { in: ['pending', 'confirmed'] } }, data: { ...input, status: 'pending' } });
    if (!result.count) return NextResponse.json({ error: 'Booking not found or cannot be rescheduled.' }, { status: 404 });
    const booking = await prisma.inspectionBooking.findUnique({ where: { id } });
    if (booking) await prisma.notification.create({ data: { userId: booking.ownerId, type: 'system', title: 'Inspection rescheduled', body: `An inspection request was moved to ${booking.date} (${booking.timeSlot}).`, data: { inspectionBookingId: booking.id, listingId: booking.listingId, messageKey: 'movedInspection', date: String(booking.date), slot: booking.timeSlot } } }).catch(error => console.error('Inspection reschedule notification error', error));
    return NextResponse.json({ booking });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Invalid inspection details.' }, { status: 400 });
    if ((error as { code?: string })?.code === 'P2002') return NextResponse.json({ error: 'That slot is no longer available.' }, { status: 409 });
    console.error('Inspection reschedule error', error); return NextResponse.json({ error: 'Could not reschedule inspection.' }, { status: 500 });
  }
}
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await withAuth(request); if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const result = await prisma.inspectionBooking.updateMany({ where: { id, visitorId: auth.user.id, status: { in: ['pending', 'confirmed'] } }, data: { status: 'cancelled' } });
  if (!result.count) return NextResponse.json({ error: 'Booking not found or cannot be cancelled.' }, { status: 404 });
  const booking = await prisma.inspectionBooking.findUnique({ where: { id } });
  if (booking) await prisma.notification.create({ data: { userId: booking.ownerId, type: 'system', title: 'Inspection cancelled', body: 'An inspection request was cancelled by the visitor.', data: { messageKey: 'cancelInspection', inspectionBookingId: booking.id, listingId: booking.listingId } } }).catch(error => console.error('Inspection cancellation notification error', error));
  return NextResponse.json({ success: true });
}
