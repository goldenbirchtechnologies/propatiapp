import { getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { estateListingIds, getCachedAgentEstate, loadEstateAgreements, unitById, formatDate, formatNaira } from '@/lib/agent-workspace';
import { InfoGrid, RestrictedNotice, SectionCard, StatLine, StatusPill, statusTone } from '@/components/agent/workspace/workspace-ui';

export const dynamic = 'force-dynamic';

export default async function UnitTenancyPage({ params }: { params: Promise<{ id: string; unitId: string }> }) {
  const copyText = await getTranslations();

  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'agent') redirect(getRoleRedirectPath(user.role));
  const { id, unitId } = await params;
  const estate = await getCachedAgentEstate(user.id, id);
  if (!estate) return null;
  const unit = unitById(estate, unitId);
  if (!unit) return null;

  const canManage = estate.permissions.can('manage_tenancy') && unit.managed;
  if (!canManage) {
    return <RestrictedNotice message="Tenant and lease management is not delegated in your mandate. Unit occupancy information remains available on the unit overview." />;
  }

  const agreements = (await loadEstateAgreements(estateListingIds(estate)))
    .filter((agreement) => !unit.tenant?.id || agreement.tenantId === unit.tenant.id);
  const activeAgreement = agreements.find((agreement) => ['fully_signed', 'tenant_signed', 'landlord_signed'].includes(agreement.status)) ?? agreements[0] ?? null;

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        <SectionCard title="Current tenancy" description="Lease record for the occupying tenant.">
          {unit.tenant ? (
            <InfoGrid items={[
              { label: 'Tenant', value: unit.tenant.fullName || unit.tenant.email },
              { label: 'Contact', value: unit.tenant.phone ?? unit.tenant.email },
              { label: 'Occupancy', value: <StatusPill tone="success">occupied</StatusPill> },
              { label: 'Lease starts', value: formatDate(unit.leaseStartDate) },
              { label: 'Lease ends', value: formatDate(unit.leaseEndDate) },
              { label: 'Rent', value: `${formatNaira(unit.rent)}${unit.pricePeriod ? ` /${unit.pricePeriod}` : ''}` },
              { label: 'Renewal', value: unit.leaseEndDate && new Date(unit.leaseEndDate) < new Date() ? 'Lease has ended — renewal not recorded' : 'Within lease term' },
              { label: 'Vacating status', value: 'No notice recorded' },
            ]} />
          ) : (
            <p className="text-sm text-zinc-500">This unit has no current tenant on record.</p>
          )}
        </SectionCard>

        <SectionCard title="Tenancy history" description="Agreements recorded against the estate.">
          {agreements.length === 0 ? (
            <p className="text-sm text-zinc-500">No tenancy agreements are on file.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="border-b border-zinc-200 text-left text-[11px] text-zinc-500 dark:border-[#27272a]">
                    <th className="px-2 py-2 font-medium">{copyText('navigation.tenant')}</th>
                    <th className="px-2 py-2 font-medium">{copyText('common.type')}</th>
                    <th className="px-2 py-2 font-medium">Term</th>
                    <th className="px-2 py-2 font-medium">{copyText('navigation.rent')}</th>
                    <th className="px-2 py-2 font-medium">{copyText('common.status')}</th>
                  </tr>
                </thead>
                <tbody>
                  {agreements.map((agreement) => (
                    <tr key={agreement.id} className="border-b border-zinc-100 last:border-0 dark:border-zinc-800/60">
                      <td className="px-2 py-3 font-medium text-zinc-900 dark:text-zinc-100">{agreement.tenant?.fullName || agreement.tenant?.email}</td>
                      <td className="px-2 py-3 capitalize text-zinc-600 dark:text-zinc-300">{agreement.type.replaceAll('_', ' ')}</td>
                      <td className="px-2 py-3 text-zinc-600 dark:text-zinc-300">{formatDate(agreement.startDate?.toISOString())} → {formatDate(agreement.endDate?.toISOString())}</td>
                      <td className="px-2 py-3 text-zinc-600 dark:text-zinc-300">{formatNaira(agreement.rentAmount ? Number(agreement.rentAmount) : 0)}</td>
                      <td className="px-2 py-3"><StatusPill tone={statusTone(agreement.status)}>{agreement.status}</StatusPill></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      </div>

      <div className="space-y-4">
        <SectionCard title="Lease summary">
          <div className="space-y-1">
            <StatLine label={copyText('common.status')} value={activeAgreement ? <StatusPill tone={statusTone(activeAgreement.status)}>{activeAgreement.status}</StatusPill> : 'No agreement'} />
            <StatLine label={copyText('common.agreement')} value={activeAgreement ? activeAgreement.id : 'Not provided'} />
            <StatLine label="PDF" value={activeAgreement?.pdfUrl ? <a className="text-emerald-700 hover:underline dark:text-emerald-300" href={activeAgreement.pdfUrl} target="_blank" rel="noreferrer">Open document</a> : 'Not provided'} />
            <StatLine label={copyText('workflow.started')} value={formatDate(activeAgreement?.startDate?.toISOString())} />
            <StatLine label="Ends" value={formatDate(activeAgreement?.endDate?.toISOString())} />
          </div>
        </SectionCard>

        <SectionCard title="Scope">
          <p className="text-xs text-zinc-500">
            Tenancy management is limited to recording and reviewing lease data. Agreement generation and signing require the generate-agreements permission and follow the platform agreement workflow.
          </p>
        </SectionCard>
      </div>
    </div>
  );
}
