import { getCurrentUserWithProfile } from '@/lib/auth';
import { redirect } from 'next/navigation';
import {
  TENANT_NAVIGATION,
  AGENT_NAVIGATION,
  LANDLORD_NAVIGATION,
  ADMIN_NAVIGATION,
  ESTATE_MANAGER_NAVIGATION,
  ACCOUNTANT_NAVIGATION,
} from '@/lib/navigation';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { PageHeader } from '@/components/ui';
import { prisma } from '@/lib/prisma';
import VerificationStep2IdentityClient from './VerificationStep2IdentityClient';

export const dynamic = 'force-dynamic';

export default async function VerificationStep2IdentityPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getCurrentUserWithProfile();
  if (!user) {
    redirect('/sign-in');
  }

  const sp = await searchParams;
  const listingId = sp.listingId as string | undefined;

  if (!listingId) {
    redirect('/dashboard/verification/dojah-kyc');
  }

  const listing = await prisma.listing.findUnique({
    where: { id: listingId },
    select: { id: true, title: true, ownerId: true },
  });

  if (!listing || (listing.ownerId !== user.id && user.role !== 'admin')) {
    redirect('/dashboard/landlord/verify');
  }

  const verification = await prisma.verification.findUnique({
    where: { listingId },
    select: {
      id: true,
      l2IdType: true,
      l2Status: true,
      currentLayer: true,
      overallStatus: true,
      l1Status: true,
    },
  });

  const role = user.role.toLowerCase();
  const navigation =
    role === 'landlord'
      ? LANDLORD_NAVIGATION
      : role === 'agent'
        ? AGENT_NAVIGATION
        : role === 'admin'
          ? ADMIN_NAVIGATION
          : role === 'estate_manager'
            ? ESTATE_MANAGER_NAVIGATION
            : role === 'accountant'
              ? ACCOUNTANT_NAVIGATION
              : TENANT_NAVIGATION;

  return (
    <DashboardShell
      navigation={navigation}
      userRole={user.role}
      userName={user.fullName || 'User'}
      userAvatar={user.avatarUrl || undefined}
    >
      <ErrorBoundary>
        <div className="p-6 space-y-6">
          <PageHeader
            title="Step 2: Identity"
            description={`Verify the property owner securely with Dojah for ${listing.title}.`}
          />
          <VerificationStep2IdentityClient
            listingId={listingId}
            verificationId={verification?.id || null}
            l2IdType={verification?.l2IdType || null}
            l2Status={verification?.l2Status || null}
            currentLayer={verification?.currentLayer || 1}
            overallStatus={verification?.overallStatus || null}
            l1Status={verification?.l1Status || null}
          />
        </div>
      </ErrorBoundary>
    </DashboardShell>
  );
}
