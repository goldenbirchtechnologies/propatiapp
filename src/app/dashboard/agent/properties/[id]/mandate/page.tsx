import { getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { Check, X } from 'lucide-react';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { CAPABILITIES, capabilityLabel, getCachedAgentEstate, formatDate } from '@/lib/agent-workspace';
import { InfoGrid, SectionCard, StatLine, StatusPill, statusTone } from '@/components/agent/workspace/workspace-ui';

export const dynamic = 'force-dynamic';

export default async function EstateMandatePage({ params }: { params: Promise<{ id: string }> }) {
  const copyText = await getTranslations();

  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'agent') redirect(getRoleRedirectPath(user.role));
  const { id } = await params;
  const estate = await getCachedAgentEstate(user.id, id);
  if (!estate) return null;

  const allCapabilities = Object.values(CAPABILITIES);
  const granted = new Set(estate.permissions.capabilities);
  const restrictedUnits = estate.units.filter((unit) => !unit.managed);

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        <SectionCard title="Mandate summary" description="Read-only view of the relationship between the owner and your agency.">
          <InfoGrid items={[
            { label: 'Assigning owner', value: estate.owner?.fullName || estate.owner?.email || 'Not provided' },
            { label: 'Agent', value: user.fullName || user.email },
            { label: 'Mandate type', value: estate.mandate.type === 'direct' ? 'Direct listing' : estate.mandate.type === 'exclusive' ? 'Exclusive mandate' : 'Co-brokered mandate' },
            { label: 'Mandate status', value: <StatusPill tone={statusTone(estate.mandate.status)}>{estate.mandate.status}</StatusPill> },
            { label: 'Coverage', value: estate.mandate.unitRestriction.length === 0 ? 'Whole estate' : `${estate.units.length - restrictedUnits.length} of ${estate.units.length} units` },
            { label: 'Scope', value: estate.mandate.scope.replaceAll('_', ' ') },
          ]} />
          <div className="mt-5 border-t border-zinc-100 pt-4 dark:border-zinc-800/70">
            <div className="space-y-1">
              <StatLine label="Effective from" value={formatDate(estate.mandate.effectiveFrom)} />
              <StatLine label="Effective until" value={formatDate(estate.mandate.effectiveUntil)} />
              <StatLine label={copyText('common.accepted')} value={formatDate(estate.mandate.acceptedAt)} />
              <StatLine label="Assignment reference" value={estate.mandate.assignmentIds.join(', ') || 'Not provided'} />
              <StatLine label="Mandate agreement" value="No signed mandate document is on file for this assignment." />
              <StatLine label="Power of attorney" value="Not recorded for this assignment." />
            </div>
          </div>
        </SectionCard>

        <SectionCard title="Granted permissions" description="Functions your mandate currently delegates.">
          <ul className="grid gap-2 sm:grid-cols-2">
            {allCapabilities.filter((capability) => granted.has(capability)).map((capability) => (
              <li key={capability} className="flex items-center gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-3 py-2 text-sm text-zinc-800 dark:text-zinc-200">
                <Check className="h-4 w-4 text-emerald-600" /> {capabilityLabel(capability)}
              </li>
            ))}
          </ul>
        </SectionCard>

        <SectionCard title="Restricted permissions" description="Functions your mandate does not delegate.">
          <ul className="grid gap-2 sm:grid-cols-2">
            {allCapabilities.filter((capability) => !granted.has(capability)).map((capability) => (
              <li key={capability} className="flex items-center gap-2 rounded-lg border border-zinc-200 px-3 py-2 text-sm text-zinc-500 dark:border-[#27272a] dark:text-zinc-400">
                <X className="h-4 w-4 text-zinc-400" /> {capabilityLabel(capability)}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-zinc-500">
            Only the property owner can grant or revoke permissions. You cannot extend your own mandate from this workspace.
          </p>
        </SectionCard>
      </div>

      <div className="space-y-4">
        <SectionCard title="Unit coverage">
          <div className="space-y-1">
            <StatLine label="Total units" value={estate.units.length} />
            <StatLine label="Manageable" value={estate.units.length - restrictedUnits.length} />
            <StatLine label={copyText('common.restricted')} value={restrictedUnits.length} />
          </div>
          {restrictedUnits.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {restrictedUnits.map((unit) => (
                <span key={unit.id} className="rounded-md bg-amber-500/10 px-2 py-1 text-xs text-amber-800 dark:text-amber-200">{unit.ref}</span>
              ))}
            </div>
          )}
        </SectionCard>

        <SectionCard title={copyText('navigation.verification')}>
          <div className="space-y-1">
            <StatLine label={copyText('navigation.propertyVerification')} value={<StatusPill tone={statusTone(estate.verificationStatus)}>{estate.verificationStatus.replaceAll('_', ' ')}</StatusPill>} />
            <StatLine label={copyText('discovery.verificationTier')} value={estate.verificationTier ?? 'Not applicable'} />
            <StatLine label="Mandate status" value={<StatusPill tone={statusTone(estate.mandate.status)}>{estate.mandate.status}</StatusPill>} />
          </div>
        </SectionCard>
      </div>
    </div>
  );
}
