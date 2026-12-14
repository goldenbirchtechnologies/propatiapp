import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import TenantRailShell from '@/components/layout/TenantRailShell';
import { TENANT_NAVIGATION } from '@/lib/navigation';
import { prisma } from '@/lib/prisma';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import TenantSavedPropertiesClient from './TenantSavedPropertiesClient';
import type { Listing } from '@/components/properties/marketplace';

export default async function TenantSavedPage() {
  const user = await getCurrentUser();

  if (!user || user.role !== 'tenant') {
    redirect('/dashboard');
  }

  const saved = await prisma.savedListing.findMany({
    where: { userId: user.id },
    select: {
      listing: {
        select: {
          id: true,
          title: true,
          address: true,
          area: true,
          state: true,
          price: true,
          pricePeriod: true,
          bedrooms: true,
          bathrooms: true,
          toilets: true,
          sizeSqm: true,
          listingType: true,
          propertyType: true,
          guestsCount: true,
          bedsCount: true,
          furnished: true,
          verification: { select: { overallStatus: true } },
          images: { select: { url: true }, take: 1, orderBy: { isCover: 'desc' } },
          _count: { select: { images: true } },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });
  const initialSavedProperties: Listing[] = saved.map(({ listing }) => ({
    id: listing.id,
    title: listing.title,
    address: listing.address,
    area: listing.area,
    state: listing.state,
    price: Number(listing.price),
    pricePeriod: listing.pricePeriod || 'year',
    beds: listing.bedrooms ?? 0,
    baths: listing.bathrooms ?? 0,
    toilets: listing.toilets ?? 0,
    sqm: Number(listing.sizeSqm ?? 0),
    listingType: listing.listingType,
    propertyType: listing.propertyType || '',
    image: listing.images[0]?.url || '',
    imageCount: listing._count.images,
    verified: listing.verification?.overallStatus === 'certified',
    guestsCount: listing.guestsCount ?? 0,
    bedsCount: listing.bedsCount ?? 0,
    furnished: Boolean(listing.furnished),
  }));

  return (
    <TenantRailShell
      navigation={TENANT_NAVIGATION}
      userRole={user.role}
      userName={user.fullName}
      userAvatar={user.avatarUrl || undefined}
    >
      <ErrorBoundary>
        <TenantSavedPropertiesClient initialSavedProperties={initialSavedProperties} />
      </ErrorBoundary>
    </TenantRailShell>
  );
}
