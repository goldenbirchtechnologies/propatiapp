import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { LANDLORD_NAVIGATION } from '@/lib/navigation';
import { prisma } from '@/lib/prisma';
import ShortLetClient from './ShortLetClient';

import type { ShortLetView } from './ShortLetClient';

export default async function ShortLetWorkspace({ view }: { view: ShortLetView }) {
  const user = await getCurrentUserWithProfile();
  if (!user || user.role !== 'landlord') redirect('/dashboard');

  const scope = { ownerId: user.id, listingType: 'short_let' } as const;
  const [bookings, listings, slots] = await Promise.all([
    prisma.booking.findMany({
      where: { listing: scope },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        status: true,
        paymentStatus: true,
        checkIn: true,
        checkOut: true,
        guestName: true,
        guestPhone: true,
        guestEmail: true,
        specialRequests: true,
        nights: true,
        totalPrice: true,
        transaction: { select: { payeeId: true, payeeAmount: true, status: true, currency: true } },
        listing: { select: { id: true, title: true, address: true } },
        guest: { select: { id: true, fullName: true, email: true, phone: true } },
      },
    }),
    prisma.listing.findMany({
      where: scope,
      select: { id: true, title: true },
      orderBy: { title: 'asc' },
    }),
    view === 'calendar'
      ? prisma.calendarSlot.findMany({
          where: { listing: scope, status: { not: 'available' } },
          select: { listingId: true, date: true, status: true, reason: true },
        })
      : [],
  ]);

  const normalized = bookings.map((b) => ({
    id: b.id,
    status: b.status,
    paymentStatus: b.paymentStatus,
    checkIn: b.checkIn,
    checkOut: b.checkOut,
    nights: b.nights,
    totalPrice: Number(b.totalPrice || 0),
    ownerAmount:
      b.transaction?.payeeId === user.id &&
      b.transaction.payeeAmount != null &&
      (b.transaction.currency ?? 'NGN') === 'NGN'
        ? Number(b.transaction.payeeAmount) / 100
        : null,
    transactionStatus: b.transaction?.status ?? null,
    guestName: b.guestName || b.guest?.fullName || 'Guest',
    guestPhone: b.guestPhone || b.guest?.phone,
    guestEmail: b.guestEmail || b.guest?.email,
    guestId: b.guest?.id,
    specialRequests: b.specialRequests,
    listingId: b.listing?.id,
    listingTitle: b.listing?.title || 'Property',
    listingAddress: b.listing?.address,
  }));

  return (
    <DashboardShell
      navigation={LANDLORD_NAVIGATION}
      userRole="landlord"
      userName={user.fullName}
      userAvatar={user.avatarUrl || undefined}
    >
      <ErrorBoundary>
        <ShortLetClient
          view={view}
          bookings={normalized}
          slots={slots}
          today={new Date().toLocaleDateString('sv-SE', { timeZone: 'Africa/Lagos' })}
          listings={listings}
        />
      </ErrorBoundary>
    </DashboardShell>
  );
}
