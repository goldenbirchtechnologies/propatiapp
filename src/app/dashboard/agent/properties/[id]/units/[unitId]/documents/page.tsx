import { getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { getCachedAgentEstate, loadEstateDocuments, unitById, formatDate } from '@/lib/agent-workspace';
import { RestrictedNotice, SectionCard } from '@/components/agent/workspace/workspace-ui';
import { UploadEstateDocument } from '../../../documents/UploadEstateDocument';

export const dynamic = 'force-dynamic';

export default async function UnitDocumentsPage({ params }: { params: Promise<{ id: string; unitId: string }> }) {
  const copyText = await getTranslations();

  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'agent') redirect(getRoleRedirectPath(user.role));
  const { id, unitId } = await params;
  const estate = await getCachedAgentEstate(user.id, id);
  if (!estate) return null;
  const unit = unitById(estate, unitId);
  if (!unit) return null;

  const canView = estate.permissions.can('view_documents') && unit.managed;
  const canUpload = estate.permissions.can('manage_documents') && unit.managed && Boolean(unit.listingId);
  if (!canView) {
    return <RestrictedNotice message="Document access for this unit is not delegated in your mandate." />;
  }

  const documents = unit.listingId ? await loadEstateDocuments([unit.listingId]) : [];

  return (
    <SectionCard
      title="Unit documents"
      description={`${documents.length} ${documents.length === 1 ? 'document' : 'documents'} associated with this unit's listing.`}
      action={canUpload && unit.listingId ? <UploadEstateDocument propertyId={estate.id} listingId={unit.listingId} /> : undefined}
    >
      {documents.length === 0 ? (
        <p className="text-sm text-zinc-500">No documents are attached to this unit.</p>
      ) : (
        <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/60">
          {documents.map((document) => (
            <li key={document.id} className="flex items-center justify-between gap-3 py-3">
              <div>
                <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">{document.name}</p>
                <p className="text-xs capitalize text-zinc-500">{document.type} · {formatDate(document.createdAt.toISOString())}</p>
              </div>
              <a href={document.url} target="_blank" rel="noreferrer" className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-300">{copyText('common.open')}</a>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}
