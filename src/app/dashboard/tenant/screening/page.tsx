import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import TenantRailShell from '@/components/layout/TenantRailShell';
import { TENANT_NAVIGATION } from '@/lib/navigation';
import { prisma } from '@/lib/prisma';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import TenantScreeningClient from './TenantScreeningClient';

export default async function TenantScreeningPage() {
  const user = await getCurrentUserWithProfile();

  if (!user || user.role !== 'tenant') {
    redirect('/dashboard');
  }

  const screenings = await prisma.screeningCall.findMany({
    where: { tenantId: user.id },
    include: {
      listing: { select: { id: true, title: true, address: true } },
      landlord: { select: { id: true, fullName: true } },
      tenant: { select: { id: true, fullName: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });

  const initialScreenings = screenings.map((s) => ({
    id: s.id,
    landlord: s.landlord.fullName,
    property: s.listing.title,
    propertyAddress: s.listing.address,
    date: s.scheduledAt.toISOString(),
    status: s.status,
    notes: s.notes || '—',
    meetingMethod: s.meetingMethod || 'Platform appointment',
    meetingLink: s.meetingLink,
    timeZone: s.timeZone,
    consentStatus: s.consentStatus,
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
  }));

  return (
    <TenantRailShell
      navigation={TENANT_NAVIGATION}
      userRole={user.role}
      userName={user.fullName}
      userAvatar={user.avatarUrl || undefined}
    >
      <ErrorBoundary>
        <TenantScreeningClient initialScreenings={initialScreenings} />
      </ErrorBoundary>
    </TenantRailShell>
  );
}
