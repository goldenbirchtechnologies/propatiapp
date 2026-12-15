import { getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { estateListingIds, getCachedAgentEstate, loadEstateApplications, unitById, formatDate } from '@/lib/agent-workspace';
import { prisma } from '@/lib/prisma';
import { RestrictedNotice, SectionCard, StatusPill, statusTone } from '@/components/agent/workspace/workspace-ui';

export const dynamic = 'force-dynamic';

export default async function UnitApplicationsPage({ params }: { params: Promise<{ id: string; unitId: string }> }) {
  const copyText = await getTranslations();

  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'agent') redirect(getRoleRedirectPath(user.role));
  const { id, unitId } = await params;
  const estate = await getCachedAgentEstate(user.id, id);
  if (!estate) return null;
  const unit = unitById(estate, unitId);
  if (!unit) return null;

  const canViewApplications = estate.permissions.can('view_applications') && unit.managed;
  const canViewEnquiries = estate.permissions.can('view_inquiries') && unit.managed;
  const listingIds = estateListingIds(estate);
  const unitListingId = unit.listingId;
  const applications = canViewApplications ? await loadEstateApplications(listingIds) : [];
  const enquiries = canViewEnquiries
    ? await prisma.agentLead.findMany({
        where: { agentId: user.id, ...(unitListingId ? { OR: [{ listingId: unitListingId }, { unitId: unit.kind === 'unit' ? unit.id : undefined }] } : { listingId: { in: listingIds } }) },
        orderBy: { createdAt: 'desc' },
        take: 100,
      })
    : [];

  if (!canViewApplications && !canViewEnquiries) {
    return <RestrictedNotice message="Applications and enquiries are not delegated in your mandate. Ask the owner to grant view-applications permission if you need to screen applicants." />;
  }

  return (
    <div className="space-y-4">
      {canViewApplications && (
        <SectionCard title="Applicants" description="Applications submitted against the estate listing.">
          {applications.length === 0 ? (
            <p className="text-sm text-zinc-500">No applications have been submitted.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="border-b border-zinc-200 text-left text-[11px] text-zinc-500 dark:border-[#27272a]">
                    <th className="px-2 py-2 font-medium">{copyText('common.applicant')}</th>
                    <th className="px-2 py-2 font-medium">{copyText('common.listing')}</th>
                    <th className="px-2 py-2 font-medium">{copyText('common.stage')}</th>
                    <th className="px-2 py-2 font-medium">{copyText('common.status')}</th>
                    <th className="px-2 py-2 font-medium">{copyText('common.submitted')}</th>
                  </tr>
                </thead>
                <tbody>
                  {applications.map((application) => (
                    <tr key={application.id} className="border-b border-zinc-100 last:border-0 dark:border-zinc-800/60">
                      <td className="px-2 py-3">
                        <p className="font-medium text-zinc-900 dark:text-zinc-100">{application.tenant?.fullName || copyText('common.applicant')}</p>
                        <p className="text-xs text-zinc-500">{application.tenant?.email}</p>
                      </td>
                      <td className="px-2 py-3 text-zinc-600 dark:text-zinc-300">{application.listing?.title}</td>
                      <td className="px-2 py-3 capitalize text-zinc-600 dark:text-zinc-300">{(application.stage ?? 'submitted').replaceAll('_', ' ')}</td>
                      <td className="px-2 py-3"><StatusPill tone={statusTone(application.status)}>{application.status}</StatusPill></td>
                      <td className="px-2 py-3 text-zinc-600 dark:text-zinc-300">{formatDate(application.createdAt.toISOString())}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      )}

      {canViewEnquiries && (
        <SectionCard title={copyText('workflow.enquiries')} description="Leads and enquiries you are handling for this unit.">
          {enquiries.length === 0 ? (
            <p className="text-sm text-zinc-500">No enquiries have been recorded.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] text-sm">
                <thead>
                  <tr className="border-b border-zinc-200 text-left text-[11px] text-zinc-500 dark:border-[#27272a]">
                    <th className="px-2 py-2 font-medium">{copyText('common.contact')}</th>
                    <th className="px-2 py-2 font-medium">Intent</th>
                    <th className="px-2 py-2 font-medium">{copyText('common.stage')}</th>
                    <th className="px-2 py-2 font-medium">{copyText('common.created')}</th>
                  </tr>
                </thead>
                <tbody>
                  {enquiries.map((enquiry) => (
                    <tr key={enquiry.id} className="border-b border-zinc-100 last:border-0 dark:border-zinc-800/60">
                      <td className="px-2 py-3">
                        <p className="font-medium text-zinc-900 dark:text-zinc-100">{enquiry.name}</p>
                        <p className="text-xs text-zinc-500">{enquiry.phone ?? enquiry.email ?? '—'}</p>
                      </td>
                      <td className="px-2 py-3 capitalize text-zinc-600 dark:text-zinc-300">{enquiry.intent}</td>
                      <td className="px-2 py-3"><StatusPill tone={statusTone(enquiry.stage)}>{enquiry.stage.replaceAll('_', ' ')}</StatusPill></td>
                      <td className="px-2 py-3 text-zinc-600 dark:text-zinc-300">{formatDate(enquiry.createdAt.toISOString())}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      )}
    </div>
  );
}
