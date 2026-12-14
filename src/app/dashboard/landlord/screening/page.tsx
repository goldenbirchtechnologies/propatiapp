import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { LANDLORD_NAVIGATION } from '@/lib/navigation';
import { prisma } from '@/lib/prisma';
import LandlordScreeningClient from './LandlordScreeningClient';

export default async function LandlordScreeningPage({
  searchParams,
}: {
  searchParams: Promise<{ application?: string }>;
}) {
  const user = await getCurrentUserWithProfile();

  if (!user || user.role !== 'landlord') {
    redirect('/dashboard');
  }

  const { application } = await searchParams;
  const [screenings, applications] = await Promise.all([
    prisma.screeningCall.findMany({
      where: { landlordId: user.id },
      include: {
        listing: { select: { id: true, title: true, address: true } },
        tenant: { select: { id: true, fullName: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.application.findMany({
      where: { landlordId: user.id, status: { in: ['pending', 'under_review'] } },
      select: {
        id: true,
        tenant: { select: { id: true, fullName: true } },
        listing: { select: { id: true, title: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  const initialScreenings = screenings.map((s) => ({
    id: s.id,
    tenant: s.tenant.fullName,
    property: s.listing.title,
    date: s.scheduledAt.toISOString(),
    status: s.status,
    notes: s.notes || '',
    method: s.meetingMethod || 'Platform appointment',
    link: s.meetingLink || '',
  }));

  return (
    <DashboardShell
      navigation={LANDLORD_NAVIGATION}
      userRole={user.role}
      userName={user.fullName}
      userAvatar={user.avatarUrl || undefined}
    >
      <ErrorBoundary>
        <LandlordScreeningClient
          initialScreenings={initialScreenings}
          applications={applications}
          selectedId={application}
        />
      </ErrorBoundary>
    </DashboardShell>
  );
}
