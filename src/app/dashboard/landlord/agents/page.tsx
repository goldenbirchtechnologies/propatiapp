import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { prisma } from '@/lib/prisma';
import AgentInviteManagementClient from './AgentInviteManagementClient';
import MarketingApprovalPanel from './MarketingApprovalPanel';

export const dynamic = 'force-dynamic';

export default async function LandlordAgentsPage() {
  const user = await getCurrentUserWithProfile();
  if (!user || (user.role !== 'landlord' && user.role !== 'admin')) {
    redirect('/dashboard');
  }

  const [registryProperties, legacyListings] = await Promise.all([
    prisma.property.findMany({
      where: { ownerId: user.id },
      select: {
        id: true,
        name: true,
        address: true,
        city: true,
        state: true,
        listings: { select: { id: true }, orderBy: { createdAt: 'desc' } },
      },
      orderBy: { updatedAt: 'desc' },
    }),
    prisma.listing.findMany({
      // Registry-backed properties are represented above. Keep legacy listings
      // only when they are not attached to a registry property, so deleted or
      // migrated records cannot repopulate the invite selector.
      where: { ownerId: user.id, propertyId: null },
      select: {
        id: true,
        title: true,
        address: true,
        area: true,
        state: true,
      },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  const listings = [
    ...registryProperties.map((property) => ({
      id: property.id,
      title: property.name,
      address: property.address,
      area: property.city,
      state: property.state,
      listingIds: property.listings.map((listing) => listing.id),
      propertyIds: [property.id],
    })),
    ...legacyListings.map((listing) => ({
      ...listing,
      listingIds: [listing.id],
      propertyIds: [] as string[],
    })),
  ];

  const [invites, marketingListings] = await Promise.all([
    prisma.agentInvite.findMany({
      where: { landlordId: user.id },
      select: {
        id: true,
        email: true,
        status: true,
        scope: true,
        createdAt: true,
        effectiveUntil: true,
        permissions: true,
        propertyIds: true,
        listingIds: true,
        recipient: { select: { fullName: true } },
        assignments: { where: { status: 'active' }, select: { listingId: true } },
        propertyAssignments: { where: { status: 'active' }, select: { propertyId: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.marketingListing.findMany({
      where: { ownerId: user.id, approvalStatus: { in: ['pending', 'rejected'] } },
      select: {
        id: true,
        title: true,
        status: true,
        approvalStatus: true,
        rejectionReason: true,
        agent: { select: { fullName: true } },
        sourceListing: { select: { title: true, address: true } },
      },
      orderBy: { updatedAt: 'desc' },
    }),
  ]);
  const ids = (value: unknown): string[] =>
    Array.isArray(value) ? value.filter((v) => typeof v === 'string') : [];
  const roster = invites.map((invite) => {
    const accepted = invite.status === 'accepted';
    const propertyIds = accepted
      ? invite.propertyAssignments.map((a) => a.propertyId)
      : ids(invite.propertyIds);
    const listingIds = accepted
      ? invite.assignments.map((a) => a.listingId)
      : ids(invite.listingIds);
    const expired = invite.effectiveUntil && invite.effectiveUntil <= new Date();
    return {
      id: invite.id,
      email: invite.email,
      name: invite.recipient?.fullName ?? null,
      createdAt: invite.createdAt.toISOString(),
      status:
        expired && (accepted || invite.status === 'pending')
          ? 'expired'
          : accepted
            ? 'active'
            : invite.status,
      permissions: ids(invite.permissions),
      all: invite.scope === 'all',
      properties: listings
        .filter(
          (item) =>
            (!accepted && invite.scope === 'all') ||
            propertyIds.includes(item.id) ||
            item.listingIds.some((id) => listingIds.includes(id))
        )
        .map((item) => item.id),
    };
  });
  return (
    <ErrorBoundary>
      <AgentInviteManagementClient properties={listings} initialInvites={roster}>
        <MarketingApprovalPanel initialListings={marketingListings} />
      </AgentInviteManagementClient>
    </ErrorBoundary>
  );
}
