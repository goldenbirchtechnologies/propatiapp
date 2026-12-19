import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import TenantRailShell from '@/components/layout/TenantRailShell';
import { TENANT_NAVIGATION } from '@/lib/navigation';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { prisma } from '@/lib/prisma';
import { publicListingWhere } from '@/lib/public-listing';
import MarketplacePage from '@/components/properties/MarketplacePage';

export default async function TenantSearchPage() {
  const user = await getCurrentUserWithProfile();

  if (!user || user.role !== 'tenant') {
    redirect('/dashboard');
  }

  const saved = await prisma.savedListing.findMany({
    where: { userId: user.id, listing: publicListingWhere },
    select: { listingId: true },
  });

  return (
    <TenantRailShell
      navigation={TENANT_NAVIGATION}
      userRole={user.role}
      userName={user.fullName}
      userAvatar={user.avatarUrl || undefined}
    >
      <ErrorBoundary>
        <MarketplacePage tenantSavedIds={saved.map((item) => item.listingId)} />
      </ErrorBoundary>
    </TenantRailShell>
  );
}
