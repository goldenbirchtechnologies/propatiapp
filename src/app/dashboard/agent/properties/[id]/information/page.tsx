import { getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { getCachedAgentEstate, formatDate } from '@/lib/agent-workspace';
import { InfoGrid, ReadOnlyNotice, SectionCard, StatusPill, statusTone } from '@/components/agent/workspace/workspace-ui';
import EstateInformationForm from './EstateInformationForm';

export const dynamic = 'force-dynamic';

export default async function EstateInformationPage({ params }: { params: Promise<{ id: string }> }) {
  const copyText = await getTranslations();

  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'agent') redirect(getRoleRedirectPath(user.role));
  const { id } = await params;
  const estate = await getCachedAgentEstate(user.id, id);
  if (!estate) return null;

  const physical = (estate.physicalAttributes ?? {}) as Record<string, unknown>;
  const canEdit = estate.permissions.can('edit_property');

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        {canEdit ? (
          <EstateInformationForm estateId={estate.id} name={estate.name} description={estate.description ?? ''} />
        ) : (
          <>
            <ReadOnlyNotice message="Your mandate does not include editing property information. You can review the registered details below." />
            <SectionCard title="Property information">
              <InfoGrid items={[
                { label: 'Property name', value: estate.name },
                { label: 'Category', value: estate.category.replaceAll('_', ' ') },
                { label: 'Subtype', value: estate.subtype ? estate.subtype.replaceAll('_', ' ') : null },
                { label: 'Address', value: estate.address },
                { label: 'City / area', value: estate.city ?? estate.area },
                { label: 'State', value: estate.state },
                { label: 'Postal code', value: estate.postalCode },
                { label: 'Verification', value: <StatusPill tone={statusTone(estate.verificationStatus)}>{estate.verificationStatus.replaceAll('_', ' ')}</StatusPill> },
                { label: 'Registered', value: formatDate(estate.createdAt) },
              ]} />
              {estate.description && (
                <div className="mt-5 border-t border-zinc-100 pt-4 dark:border-zinc-800/70">
                  <p className="text-[11px] font-medium text-zinc-500">{copyText('common.description')}</p>
                  <p className="mt-1 whitespace-pre-line text-sm text-zinc-700 dark:text-zinc-300">{estate.description}</p>
                </div>
              )}
            </SectionCard>
          </>
        )}

        <SectionCard title="Physical attributes" description="Recorded during property registration.">
          {Object.keys(physical).length === 0 ? (
            <p className="text-sm text-zinc-500">No physical attributes were recorded for this property.</p>
          ) : (
            <InfoGrid items={Object.entries(physical).map(([key, value]) => ({
              label: key.replaceAll('_', ' '),
              value: typeof value === 'string' || typeof value === 'number' ? String(value) : JSON.stringify(value),
            }))} />
          )}
        </SectionCard>

        <SectionCard title="Amenities & facilities" description="Facilities recorded against this property.">
          {estate.amenities.length === 0 && !estate.facilities ? (
            <p className="text-sm text-zinc-500">No amenities or facilities have been recorded.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {(estate.amenities.length ? estate.amenities : Object.keys(estate.facilities ?? {})).map((item) => (
                <span key={item} className="rounded-md bg-zinc-100 px-2 py-1 text-xs text-zinc-600 dark:bg-zinc-900 dark:text-zinc-300">
                  {item.replaceAll('_', ' ')}
                </span>
              ))}
            </div>
          )}
        </SectionCard>
      </div>

      <div className="space-y-4">
        <SectionCard title="Ownership & verification">
          <InfoGrid items={[
            { label: 'Owner', value: estate.owner?.fullName || estate.owner?.email || 'Not provided' },
            { label: 'Verification status', value: <StatusPill tone={statusTone(estate.verificationStatus)}>{estate.verificationStatus.replaceAll('_', ' ')}</StatusPill> },
            { label: 'Verification tier', value: estate.verificationTier },
            { label: 'Property reference', value: estate.id },
          ]} />
        </SectionCard>

        <SectionCard title="Media" description={`${estate.photos.length} ${estate.photos.length === 1 ? 'photo' : 'photos'} on record.`}>
          {estate.photos.length === 0 ? (
            <p className="text-sm text-zinc-500">No photos have been uploaded for this property.</p>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {estate.photos.map((photo) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={photo.id} src={photo.url} alt={estate.name} className="aspect-square w-full rounded-lg object-cover" />
              ))}
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
