import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { getOnboardingSnapshot } from '@/lib/onboarding/status';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { LANDLORD_NAVIGATION } from '@/lib/navigation';
import { prisma } from '@/lib/prisma';
import AddListingClient, { type Props } from './AddListingClient';

export const metadata = {
  title: 'List to Marketplace – Landlord',
  description: 'Create a marketplace listing from your vacant units.',
};

export default async function LandlordAddListingPage({
  searchParams,
}: {
  searchParams: Promise<{ unitId?: string; spaceId?: string }>;
}) {
  const { unitId, spaceId } = await searchParams;
  // Auth check outside try/catch — redirect() throws NEXT_REDIRECT which must
  // not be swallowed by a catch block (see AGENTS.md critical rules).
  const user = await getCurrentUserWithProfile();
  if (!user || user.role !== 'landlord') {
    redirect('/dashboard');
  }

  const listingOnboardingGate = process.env.REQUIRE_ONBOARDING_FOR_LISTINGS === 'true';
  const snapshot = listingOnboardingGate ? await getOnboardingSnapshot(user.id) : null;
  const onboardingBlocked = Boolean(snapshot?.required && snapshot.status !== 'completed');

  let vacantUnits: Props['vacantUnits'] = [];
  let registeredSpaces: Props['registeredSpaces'] = [];

  try {
    const listings = await prisma.listing.findMany({
      // Only parent legacy properties belong in the selector. Unit-level
      // child listings and new registry-space listings are inventory records,
      // not additional properties.
      where: { ownerId: user.id, unitId: null, spaceId: null },
      select: {
        id: true,
        title: true,
        address: true,
        area: true,
        state: true,
        listingType: true,
        propertyType: true,
        units: {
          where: { occupancy: 'VACANT', isListed: false },
          select: {
            id: true,
            unitNumber: true,
            buildingName: true,
            type: true,
            bedrooms: true,
            bathrooms: true,
            sizeSqm: true,
            rent: true,
            cautionDeposit: true,
            serviceCharge: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    vacantUnits = listings.flatMap((listing) =>
      listing.units.map((unit) => ({
        id: unit.id,
        listingId: listing.id,
        unitNumber: unit.unitNumber,
        buildingName: unit.buildingName,
        type: unit.type,
        bedrooms: unit.bedrooms,
        bathrooms: unit.bathrooms,
        sizeSqm: unit.sizeSqm ? unit.sizeSqm.toString() : null,
        rent: unit.rent.toString(),
        cautionDeposit: unit.cautionDeposit?.toString() ?? null,
        serviceCharge: unit.serviceCharge?.toString() ?? null,
        listingTitle: listing.title,
        listingType: listing.listingType,
        propertyType: listing.propertyType,
        address: listing.address,
        area: listing.area,
        state: listing.state,
      }))
    );

    registeredSpaces = await prisma.space.findMany({
      where: {
        property: { ownerId: user.id },
        operationalStatus: 'available',
        listings: { none: { status: 'active' } },
      },
      select: {
        id: true,
        name: true,
        identifier: true,
        capacity: true,

        propertyId: true,
        property: {
          select: { name: true, address: true, city: true, state: true, category: true },
        },
        category: { select: { spaceType: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  } catch (error) {
    console.error('LandlordAddListingPage server render failed', error);
    // Fall through with empty arrays — the client component handles the empty state
  }

  return (
    <DashboardShell
      navigation={LANDLORD_NAVIGATION}
      userRole="landlord"
      userName={user.fullName}
      userAvatar={user.avatarUrl || undefined}
    >
      <ErrorBoundary>
        <AddListingClient
          draftKey={'propatibox:list-draft:' + user.id}
          vacantUnits={vacantUnits}
          registeredSpaces={registeredSpaces}
          initialUnitId={unitId}
          initialSpaceId={spaceId}
          publishBlocked={onboardingBlocked}
        />
      </ErrorBoundary>
    </DashboardShell>
  );
}
