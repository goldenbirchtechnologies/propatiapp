import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { LANDLORD_NAVIGATION } from '@/lib/navigation';
import LandlordInspectionsClient, { type LandlordInspection } from './LandlordInspectionsClient';

export const metadata = {
  title: 'Inspections – Landlord',
  description: 'Manage inspection requests for properties without an assigned agent.',
};

export default async function LandlordInspectionsPage() {
  const user = await getCurrentUserWithProfile();
  if (!user || user.role !== 'landlord') redirect('/dashboard');

  const bookings = await prisma.inspectionBooking.findMany({
    where: {
      ownerId: user.id,
      listing: { is: { ownerId: user.id } },
    },
    include: {
      listing: { select: { id: true, title: true, address: true, area: true, state: true } },
      visitor: { select: { id: true, fullName: true, email: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 200,
  });

  const inspections: LandlordInspection[] = bookings.map((booking) => ({
    id: booking.id,
    listingId: booking.listing.id,
    listingTitle: booking.listing.title,
    address: booking.listing.address,
    area: booking.listing.area,
    state: booking.listing.state,
    visitorName: booking.visitor.fullName,
    visitorEmail: booking.visitor.email,
    date: booking.date,
    timeSlot: booking.timeSlot,
    inspectionType: booking.inspectionType,
    notes: booking.notes,
    status: booking.status,
  }));

  return (
    <DashboardShell
      navigation={LANDLORD_NAVIGATION}
      userRole="landlord"
      userName={user.fullName}
      userAvatar={user.avatarUrl || undefined}
    >
      <ErrorBoundary>
        <LandlordInspectionsClient initialInspections={inspections} />
      </ErrorBoundary>
    </DashboardShell>
  );
}
