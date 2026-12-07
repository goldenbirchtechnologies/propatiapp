import type { Prisma } from '@prisma/client';
import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { AGENT_NAVIGATION } from '@/lib/navigation';
import { prisma } from '@/lib/prisma';
import { getAgentShortletListingIds } from '@/lib/agent-access';
import ShortletOperationsClient, { type ShortletReservation } from './ShortletOperationsClient';

export const dynamic = 'force-dynamic';

export default async function AgentShortletPage() {
  const user = await getCurrentUserWithProfile();
  if (!user || user.role !== 'agent') redirect('/dashboard');

  const assignedListingIds = await getAgentShortletListingIds(user.id);
  const listingScope: Prisma.ListingWhereInput = { listingType: 'short_let', OR: [{ agentId: user.id }, { id: { in: assignedListingIds } }] };
  const [listingCount, pendingCount, upcomingCount, completedCount, bookings] = await Promise.all([
    prisma.listing.count({ where: listingScope }),
    prisma.booking.count({ where: { listing: listingScope, status: 'pending' } }),
    prisma.booking.count({ where: { listing: listingScope, status: { in: ['pending', 'confirmed'] }, checkIn: { gte: new Date().toISOString().slice(0, 10) } } }),
    prisma.booking.count({ where: { listing: listingScope, status: 'completed' } }),
    prisma.booking.findMany({ where: { listing: listingScope, status: { not: 'cancelled' } }, orderBy: [{ checkIn: 'asc' }, { createdAt: 'desc' }], take: 8, select: { id: true, checkIn: true, checkOut: true, nights: true, totalPrice: true, status: true, paymentStatus: true, guestName: true, guest: { select: { fullName: true } }, listing: { select: { id: true, title: true, address: true } } } }),
  ]);

  const reservations: ShortletReservation[] = bookings.map((booking) => ({ id: booking.id, propertyId: booking.listing.id, property: booking.listing.title, address: booking.listing.address, guest: booking.guestName || booking.guest.fullName || 'Guest', checkIn: booking.checkIn, checkOut: booking.checkOut, nights: booking.nights, total: Number(booking.totalPrice), status: booking.status, paymentStatus: booking.paymentStatus }));

  return <DashboardShell navigation={AGENT_NAVIGATION} userRole={user.role} userName={user.fullName} userAvatar={user.avatarUrl || undefined}><ErrorBoundary><ShortletOperationsClient metrics={{ listingCount, pendingCount, upcomingCount, completedCount }} reservations={reservations} /></ErrorBoundary></DashboardShell>;
}
