import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ExternalLink, LayoutGrid } from 'lucide-react';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { getCachedAgentEstate, formatDate, formatNaira } from '@/lib/agent-workspace';
import { ReadOnlyNotice, SectionCard, StatusPill, statusTone } from '@/components/agent/workspace/workspace-ui';

export const dynamic = 'force-dynamic';

export default async function EstateListingsPage({ params }: { params: Promise<{ id: string }> }) {
  const copyText = await getTranslations();

  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'agent') redirect(getRoleRedirectPath(user.role));
  const { id } = await params;
  const estate = await getCachedAgentEstate(user.id, id);
  if (!estate) return null;

  const canList = estate.permissions.can('add_listings');
  const canPublish = estate.permissions.can('publish_listings');

  return (
    <div className="space-y-4">
      {!canList && (
        <ReadOnlyNotice message="Your mandate does not include creating marketplace listings. You can review listing activity and direct listing questions to the owner." />
      )}

      <SectionCard
        title="Marketplace listings"
        description="Listings linked to this estate. Listing status is controlled by the marketplace publishing workflow."
      >
        {estate.listings.length === 0 ? (
          <div className="rounded-lg border border-dashed border-zinc-200 px-4 py-8 text-center dark:border-zinc-700">
            <LayoutGrid className="mx-auto h-8 w-8 text-zinc-400" />
            <p className="mt-2 text-sm font-medium text-zinc-900 dark:text-white">No marketplace listings yet</p>
            <p className="mt-1 text-xs text-zinc-500">
              {canList ? 'Open a vacant unit workspace to prepare its listing.' : 'The owner must publish a listing for this estate.'}
            </p>
            {canList && (
              <Link href={`/dashboard/agent/properties/${estate.id}/units`} className="mt-3 inline-flex h-9 items-center rounded-lg bg-emerald-600 px-3.5 text-sm font-medium text-white hover:bg-emerald-500">
                Choose a unit
              </Link>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-left text-[11px] text-zinc-500 dark:border-[#27272a]">
                  <th className="px-2 py-2 font-medium">{copyText('common.listing')}</th>
                  <th className="px-2 py-2 font-medium">{copyText('common.type')}</th>
                  <th className="px-2 py-2 font-medium">{copyText('common.price')}</th>
                  <th className="px-2 py-2 font-medium">{copyText('common.status')}</th>
                  <th className="px-2 py-2 font-medium">{copyText('discovery.views')}</th>
                  <th className="px-2 py-2 font-medium">{copyText('common.created')}</th>
                  <th className="px-2 py-2 text-right font-medium">{copyText('common.open')}</th>
                </tr>
              </thead>
              <tbody>
                {estate.listings.map((listing) => (
                  <tr key={listing.id} className="border-b border-zinc-100 last:border-0 dark:border-zinc-800/60">
                    <td className="px-2 py-3">
                      <p className="font-medium text-zinc-900 dark:text-zinc-100">{listing.title}</p>
                      <p className="text-xs text-zinc-500">{listing.address}</p>
                    </td>
                    <td className="px-2 py-3 capitalize text-zinc-600 dark:text-zinc-300">{listing.listingType.replaceAll('_', ' ')}</td>
                    <td className="px-2 py-3 text-zinc-600 dark:text-zinc-300">{formatNaira(listing.price)}{listing.pricePeriod ? ` /${listing.pricePeriod}` : ''}</td>
                    <td className="px-2 py-3"><StatusPill tone={statusTone(listing.status)}>{listing.status.replaceAll('_', ' ')}</StatusPill></td>
                    <td className="px-2 py-3 text-zinc-600 dark:text-zinc-300">{listing.viewsCount}</td>
                    <td className="px-2 py-3 text-zinc-600 dark:text-zinc-300">{formatDate(listing.createdAt)}</td>
                    <td className="px-2 py-3 text-right">
                      {listing.status === 'active' ? (
                        <a href={`/listings/${listing.id}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-300">
                          {copyText('common.viewListing')} <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      ) : (
                        <span className="text-xs text-zinc-400">Not public</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <SectionCard title="Unit listing state" description="Each unit can carry its own listing status.">
        {estate.units.length === 0 ? (
          <p className="text-sm text-zinc-500">No units registered.</p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {estate.units.map((unit) => (
              <div key={unit.id} className="rounded-lg border border-zinc-200 p-3 dark:border-[#27272a]">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">{unit.ref}</p>
                  <StatusPill tone={unit.isListed ? 'success' : unit.listingStatus ? 'warning' : 'neutral'}>
                    {unit.isListed ? 'listed' : unit.listingStatus?.replaceAll('_', ' ') ?? 'not listed'}
                  </StatusPill>
                </div>
                <p className="mt-1 text-xs capitalize text-zinc-500">{unit.occupancy.toLowerCase()} · {unit.type.replaceAll('_', ' ')}</p>
                <Link href={`/dashboard/agent/properties/${estate.id}/units/${unit.id}/listing`} className="mt-2 inline-flex text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-300">
                  {copyText('workflow.listing')} {canPublish ? '' : '(view only)'}
                </Link>
              </div>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
}
