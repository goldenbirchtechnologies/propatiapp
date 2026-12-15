import { getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { FileText } from 'lucide-react';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { estateListingIds, getCachedAgentEstate, loadEstateDocuments, formatDate } from '@/lib/agent-workspace';
import { RestrictedNotice, SectionCard } from '@/components/agent/workspace/workspace-ui';
import { UploadEstateDocument } from './UploadEstateDocument';
import { UploadEstatePhoto } from './UploadEstatePhoto';
import { DeleteEstateDocumentButton } from './DeleteEstateDocumentButton';

export const dynamic = 'force-dynamic';

export default async function EstateDocumentsPage({ params }: { params: Promise<{ id: string }> }) {
  const copyText = await getTranslations();

  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'agent') redirect(getRoleRedirectPath(user.role));
  const { id } = await params;
  const estate = await getCachedAgentEstate(user.id, id);
  if (!estate) return null;

  const canView = estate.permissions.can('view_documents');
  const canUpload = estate.permissions.can('manage_documents');
  const listingIds = estateListingIds(estate);
  const documents = canView ? await loadEstateDocuments(listingIds) : [];

  if (!canView) {
    return (
      <RestrictedNotice message="Document access is not included in your mandate. Ask the property owner to grant document viewing permission if you need the estate file." />
    );
  }

  return (
    <div className="space-y-4">
      <SectionCard
        title="Photos and media"
        description="Property and advert media available to this assigned estate."
        action={canUpload ? <UploadEstatePhoto propertyId={estate.id} /> : undefined}
      >
        {estate.photos.length === 0 ? (
          <div className="rounded-lg border border-dashed border-zinc-200 px-4 py-8 text-center dark:border-zinc-700">
            <p className="text-sm font-medium text-zinc-900 dark:text-white">No property photos yet</p>
            <p className="mt-1 text-xs text-zinc-500">
              {canUpload ? 'Add a clear cover photo before publishing this property.' : 'Your mandate does not include media updates.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {estate.photos.map((photo) => (
              <div key={photo.id} className="group relative aspect-[4/3] overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-900">
                <img src={photo.url} alt="" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]" />
                {photo.isCover && (
                  <span className="absolute bottom-2 left-2 rounded-full bg-zinc-950/75 px-2 py-1 text-[10px] font-semibold text-white">
                    Cover
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <SectionCard
        title="Estate documents"
        description={`${documents.length} ${documents.length === 1 ? 'document' : 'documents'} linked to this estate.`}
        action={canUpload && listingIds.length > 0 ? <UploadEstateDocument propertyId={estate.id} listingId={listingIds[0]} /> : undefined}
      >
        {documents.length === 0 ? (
          <div className="rounded-lg border border-dashed border-zinc-200 px-4 py-8 text-center dark:border-zinc-700">
            <FileText className="mx-auto h-8 w-8 text-zinc-400" />
            <p className="mt-2 text-sm font-medium text-zinc-900 dark:text-white">No documents on file</p>
            <p className="mt-1 text-xs text-zinc-500">
              {canUpload ? 'Upload the first document for this estate.' : 'The owner has not shared documents with you for this estate.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-left text-[11px] text-zinc-500 dark:border-[#27272a]">
                  <th className="px-2 py-2 font-medium">{copyText('common.document')}</th>
                  <th className="px-2 py-2 font-medium">{copyText('common.type')}</th>
                  <th className="px-2 py-2 font-medium">Uploaded by</th>
                  <th className="px-2 py-2 font-medium">{copyText('common.date')}</th>
                  <th className="px-2 py-2 text-right font-medium">{copyText('common.file')}</th>
                </tr>
              </thead>
              <tbody>
                {documents.map((document) => (
                  <tr key={document.id} className="border-b border-zinc-100 last:border-0 dark:border-zinc-800/60">
                    <td className="px-2 py-3">
                      <p className="font-medium text-zinc-900 dark:text-zinc-100">{document.name}</p>
                      <p className="text-xs text-zinc-500">v{document.version} · {document.accessControl}</p>
                    </td>
                    <td className="px-2 py-3 capitalize text-zinc-600 dark:text-zinc-300">{document.type}</td>
                    <td className="px-2 py-3 text-zinc-600 dark:text-zinc-300">{document.uploadedBy?.fullName ?? copyText('common.unknown')}</td>
                    <td className="px-2 py-3 text-zinc-600 dark:text-zinc-300">{formatDate(document.createdAt.toISOString())}</td>
                    <td className="px-2 py-3 text-right">
                      <div className="flex items-center justify-end gap-3">
                        <a href={document.url} target="_blank" rel="noreferrer" className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-300">{copyText('common.open')}</a>
                        {canUpload && !document.legalHold && (
                          <DeleteEstateDocumentButton
                            propertyId={estate.id}
                            documentId={document.id}
                            documentName={document.name}
                          />
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {canUpload && listingIds.length === 0 && (
        <p className="text-xs text-zinc-500">Documents can only be attached once this estate has a marketplace listing.</p>
      )}
    </div>
  );
}
