import { getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { FileCheck2, FileText } from 'lucide-react';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { estateListingIds, formatDate, getCachedAgentEstate, loadEstateDocuments } from '@/lib/agent-workspace';
import { RestrictedNotice, SectionCard, StatusPill, statusTone } from '@/components/agent/workspace/workspace-ui';
import { UploadEstateDocument } from '../documents/UploadEstateDocument';

export const dynamic = 'force-dynamic';

export default async function EstateVerificationPage({ params }: { params: Promise<{ id: string }> }) {
  const copyText = await getTranslations();

  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'agent') redirect(getRoleRedirectPath(user.role));

  const { id } = await params;
  const estate = await getCachedAgentEstate(user.id, id);
  if (!estate) return null;

  if (!estate.permissions.can('view_documents')) {
    return (
      <RestrictedNotice message="Verification files are not included in your mandate. Ask the property owner to grant document viewing permission if you need them." />
    );
  }

  const listingIds = estateListingIds(estate);
  const documents = await loadEstateDocuments(listingIds);
  const verificationDocuments = documents.filter((document) =>
    ['verification', 'title', 'ownership', 'agreement', 'other'].includes(document.type.toLowerCase()),
  );
  const canUpload = estate.permissions.can('manage_documents') && listingIds.length > 0;

  return (
    <div className="space-y-4">
      <SectionCard
        title={copyText('workflow.verification')}
        description="The verification state of the source property and marketplace advert."
      >
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <StatusPill tone={statusTone(estate.verificationStatus)}>
            {estate.verificationStatus.replaceAll('_', ' ')}
          </StatusPill>
          <span className="text-zinc-500 dark:text-zinc-400">
            {verificationDocuments.length} verification-related {verificationDocuments.length === 1 ? 'file' : 'files'} on record.
          </span>
        </div>
      </SectionCard>

      <SectionCard
        title="Verification and documents"
        description="Title, ownership and compliance files shared with this mandate."
        action={canUpload ? <UploadEstateDocument propertyId={estate.id} listingId={listingIds[0]} /> : undefined}
      >
        {verificationDocuments.length === 0 ? (
          <div className="rounded-lg border border-dashed border-zinc-200 px-4 py-10 text-center dark:border-zinc-700">
            <FileCheck2 className="mx-auto h-8 w-8 text-zinc-400" />
            <p className="mt-2 text-sm font-medium text-zinc-900 dark:text-white">No verification documents available</p>
            <p className="mt-1 text-xs text-zinc-500">
              {canUpload ? 'Upload the requested verification file to continue.' : 'The owner has not shared verification files with this mandate.'}
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {verificationDocuments.map((document) => (
              <a
                key={document.id}
                href={document.url}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-3 rounded-lg border border-zinc-200 px-3 py-3 transition-colors hover:border-emerald-300 hover:bg-emerald-50/40 dark:border-zinc-800 dark:hover:border-emerald-500/30 dark:hover:bg-emerald-500/[0.06]"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-zinc-100 text-zinc-500 dark:bg-zinc-900">
                  <FileText className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">{document.name}</span>
                  <span className="mt-0.5 block text-xs capitalize text-zinc-500">
                    {document.type.replaceAll('_', ' ')} · {formatDate(document.createdAt.toISOString())}
                  </span>
                </span>
                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">{copyText('common.open')}</span>
              </a>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
}
