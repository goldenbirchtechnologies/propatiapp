import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { estateListingIds, getCachedAgentEstate, unitById, formatDate, formatNaira, jsonStrings } from '@/lib/agent-workspace';
import { prisma } from '@/lib/prisma';
import { InfoGrid, ReadOnlyNotice, RestrictedNotice, SectionCard, StatLine, StatusPill, statusTone } from '@/components/agent/workspace/workspace-ui';
import { UnitListingActions } from './UnitListingActions';

export const dynamic = 'force-dynamic';

export default async function UnitListingPage({ params }: { params: Promise<{ id: string; unitId: string }> }) {
  const copyText = await getTranslations();

  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'agent') redirect(getRoleRedirectPath(user.role));
  const { id, unitId } = await params;
  const estate = await getCachedAgentEstate(user.id, id);
  if (!estate) return null;
  const unit = unitById(estate, unitId);
  if (!unit) return null;

  const listing = await prisma.listing.findFirst({
    where: {
      id: { in: estateListingIds(estate).length ? estateListingIds(estate) : ['__none__'] },
      ...(unit.kind === 'space' ? { spaceId: unit.id } : { unitId: unit.id }),
    },
    include: {
      images: { where: { isCover: true }, take: 1 },
      marketingListings: { select: { id: true, status: true, approvalStatus: true, rejectionReason: true, title: true }, orderBy: { updatedAt: 'desc' } },
    },
    orderBy: { createdAt: 'desc' },
  });

  const canCreate = estate.permissions.can('add_listings');
  const canPublish = estate.permissions.can('publish_listings');
  const createBlockedReason = unit.occupancy === 'OCCUPIED' ? 'Only vacant units can be listed.' : undefined;

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        {!unit.managed && <RestrictedNotice message="This unit is outside your mandate scope, so listing actions are disabled." />}
        {unit.managed && !canCreate && !canPublish && (
          <ReadOnlyNotice message="Listing management is read-only in your mandate. Ask the owner to delegate listing creation or publishing." />
        )}

        <SectionCard
          title={copyText('common.listingStatus')}
          description="Marketplace publication state for this unit."
          action={unit.managed ? (
            <UnitListingActions
              propertyId={estate.id}
              unitId={unit.id}
              listingId={listing?.id ?? null}
              listingStatus={listing?.status ?? null}
              canCreate={canCreate}
              canPublish={canPublish}
              createBlockedReason={createBlockedReason}
            />
          ) : undefined}
        >
          {!listing ? (
            <div className="rounded-lg border border-dashed border-zinc-200 px-4 py-8 text-center dark:border-zinc-700">
              <p className="text-sm font-medium text-zinc-900 dark:text-white">{copyText('common.notListed')}</p>
              <p className="mt-1 text-xs text-zinc-500">
                {unit.occupancy === 'OCCUPIED'
                  ? 'Occupied units cannot be listed on the marketplace.'
                  : canCreate
                    ? 'Create a draft listing, then publish it when ready.'
                    : 'No listing exists and your mandate does not allow creating one.'}
              </p>
            </div>
          ) : (
            <InfoGrid items={[
              { label: 'Title', value: listing.title },
              { label: 'Status', value: <StatusPill tone={statusTone(listing.status)}>{listing.status.replaceAll('_', ' ')}</StatusPill> },
              { label: 'Listing type', value: listing.listingType.replaceAll('_', ' ') },
              { label: 'Price', value: `${formatNaira(Number(listing.price))}${listing.pricePeriod ? ` /${listing.pricePeriod}` : ''}` },
              { label: 'Created', value: formatDate(listing.createdAt.toISOString()) },
              { label: 'Marketplace views', value: listing.viewsCount },
              { label: 'Address', value: listing.address },
              { label: 'Verification tier', value: listing.verificationTier },
            ]} />
          )}
        </SectionCard>

        {listing && (
          <SectionCard title="Owner approval" description="Marketing listings submitted for owner approval.">
            {listing.marketingListings.length === 0 ? (
              <p className="text-sm text-zinc-500">No approval requests have been submitted for this listing.</p>
            ) : (
              <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/60">
                {listing.marketingListings.map((request) => (
                  <li key={request.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <div>
                      <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">{request.title}</p>
                      {request.rejectionReason && <p className="text-xs text-red-600 dark:text-red-300">{request.rejectionReason}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusPill tone={statusTone(request.status)}>{request.status.replaceAll('_', ' ')}</StatusPill>
                      <StatusPill tone={statusTone(request.approvalStatus)}>{request.approvalStatus.replaceAll('_', ' ')}</StatusPill>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        )}
      </div>

      <div className="space-y-4">
        <SectionCard title={copyText('common.unit')}>
          <div className="space-y-1">
            <StatLine label={copyText('common.reference')} value={unit.ref} />
            <StatLine label={copyText('common.occupancy')} value={unit.occupancy.toLowerCase()} />
            <StatLine label={copyText('navigation.rent')} value={`${formatNaira(unit.rent)}${unit.pricePeriod ? ` /${unit.pricePeriod}` : ''}`} />
            <StatLine label="Marketplace eligible" value={unit.occupancy === 'VACANT' ? 'Yes — vacant' : 'No — occupied'} />
          </div>
        </SectionCard>

        <SectionCard title="Publishing rules">
          <ul className="list-disc space-y-1 pl-4 text-xs text-zinc-500">
            <li>Only vacant units can be listed.</li>
            <li>A unit cannot hold two draft or active listings at once.</li>
            <li>Publishing requires the publish-listings permission from the owner.</li>
            <li>Pausing a listing removes it from the public marketplace.</li>
          </ul>
          <Link href={`/dashboard/agent/properties/${estate.id}/mandate`} className="mt-3 inline-flex text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-300">
            Review your permissions
          </Link>
        </SectionCard>
      </div>
    </div>
  );
}
