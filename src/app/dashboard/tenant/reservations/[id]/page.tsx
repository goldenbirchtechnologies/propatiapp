import { notFound, redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { paymentMethod } from '@/lib/tenant-payments';
import { TENANT_NAVIGATION } from '@/lib/navigation';
import TenantRailShell from '@/components/layout/TenantRailShell';
import TenantReservationDetailClient, { type ReservationDetails } from '../TenantReservationDetailClient';

type PageProps = { params: Promise<{ id: string }> };

export default async function TenantReservationDetailPage({ params }: PageProps) {
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'tenant') redirect(getRoleRedirectPath(user.role));
  const { id } = await params;

  const booking = await prisma.booking.findFirst({
    where: { id, guestId: user.id },
    include: {
      listing: {
        select: {
          id: true, title: true, address: true, area: true, city: true, state: true,
          images: { orderBy: [{ isCover: 'desc' }, { createdAt: 'asc' }], take: 8, select: { id: true, url: true, isCover: true } },
          owner: { select: { id: true, fullName: true, avatarUrl: true, email: true, phone: true } },
        },
      },
      guest: { select: { fullName: true, email: true, phone: true } },
      transaction: {
        select: { id: true, reference: true, paystackRef: true, type: true, status: true, amount: true, currency: true, createdAt: true, updatedAt: true, paidAt: true, paystackData: true },
      },
    },
  });
  if (!booking) notFound();

  const reservation: ReservationDetails = {
    id: booking.id,
    status: booking.status,
    paymentStatus: booking.paymentStatus,
    checkIn: booking.checkIn,
    checkOut: booking.checkOut,
    nights: booking.nights,
    adults: booking.adults,
    children: booking.children,
    totalPrice: Number(booking.totalPrice),
    specialRequests: booking.specialRequests,
    createdAt: booking.createdAt.toISOString(),
    updatedAt: booking.updatedAt.toISOString(),
    cancelledAt: booking.cancelledAt?.toISOString() || null,
    cancellationReason: booking.cancellationReason,
    cancellationNote: booking.cancellationNote,
    transactionId: booking.transactionId,
    guest: {
      name: booking.guestName || booking.guest.fullName,
      email: booking.guestEmail || booking.guest.email,
      phone: booking.guestPhone || booking.guest.phone,
    },
    listing: {
      id: booking.listing.id,
      title: booking.listing.title,
      address: booking.listing.address,
      area: booking.listing.area,
      city: booking.listing.city,
      state: booking.listing.state,
      images: booking.listing.images.map((image) => ({ id: image.id, url: image.url, isCover: image.isCover })),
      host: {
        id: booking.listing.owner.id,
        name: booking.listing.owner.fullName,
        avatarUrl: booking.listing.owner.avatarUrl,
        email: booking.listing.owner.email,
        phone: booking.listing.owner.phone,
      },
    },
    transaction: booking.transaction ? {
      id: booking.transaction.id,
      reference: booking.transaction.reference || booking.transaction.paystackRef,
      method: paymentMethod(booking.transaction.paystackData),
      type: booking.transaction.type,
      status: booking.transaction.status,
      amount: Number(booking.transaction.amount) / 100,
      currency: booking.transaction.currency || 'NGN',
      createdAt: booking.transaction.createdAt.toISOString(),
      updatedAt: booking.transaction.updatedAt.toISOString(),
      paidAt: booking.transaction.paidAt?.toISOString() || null,
    } : null,
  };

  return <TenantRailShell navigation={TENANT_NAVIGATION} userRole="tenant" userName={user.fullName} userAvatar={user.avatarUrl || undefined} hideOnboardingOverlay>
    <TenantReservationDetailClient reservation={reservation} />
  </TenantRailShell>;
}
