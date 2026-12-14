import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { prisma } from '@/lib/prisma';
import MoveIn from './MoveIn';

export const metadata = {
  title: 'Commercial move-in – Landlord',
  description: 'Coordinate commercial move-in appointments.',
};

export default async function CommercialMoveInPage() {
  const user = await getCurrentUserWithProfile();
  if (!user || user.role !== 'landlord') redirect('/dashboard');

  const bookings = await prisma.booking.findMany({
    where: {
      listing: { ownerId: user.id, listingType: 'commercial' },
      status: { in: ['pending', 'confirmed'] },
      checkedInAt: null,
      checkedOutAt: null,
      cancelledAt: null,
    },
    select: {
      id: true,
      status: true,
      checkIn: true,
      paymentStatus: true,
      guestName: true,
      guestPhone: true,
      guestEmail: true,
      guest: { select: { fullName: true, email: true, phone: true } },
      listing: { select: { title: true, address: true } },
    },
    orderBy: { checkIn: 'asc' },
  });
  return (
    <ErrorBoundary>
      <MoveIn
        bookings={bookings.map((b) => ({
          id: b.id,
          checkIn: b.checkIn,
          status: b.status,
          payment: b.paymentStatus,
          tenant: b.guestName || b.guest.fullName,
          email: b.guestEmail || b.guest.email,
          phone: b.guestPhone || b.guest.phone,
          property: b.listing.title,
          address: b.listing.address,
        }))}
      />
    </ErrorBoundary>
  );
}
