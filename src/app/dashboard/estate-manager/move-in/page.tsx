'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  KeyRound,
  CalendarCheck,
  ArrowRight,
  CheckCircle,
  FileText,
  Printer,
  Building2,
  CircleDashed,
} from 'lucide-react';
import { useActiveOrganization } from '@/contexts/ActiveOrganizationContext';
import { NoOrgState } from '@/components/organizations/NoOrgState';
import { Button } from '@/components/ui/button';
import {
  base,
  Workspace,
  Panel,
  Empty,
  Filter,
  Loading,
  LoadError,
} from '@/components/estate-tenancy/Workspace';

interface Unit {
  id: string;
  unitNumber: string;
  building: { name: string } | null;
  buildingName: string | null;
  status: string;
  occupancy: string;
  leaseStartDate: string | null;
  leaseEndDate: string | null;
  currentTenant: { id: string; fullName: string | null } | null;
}

function formatDate(value: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString('en-NG', { day: '2-digit', month: 'short', year: 'numeric' });
}

async function occupiedUnits(orgId: string, signal: AbortSignal) {
  const units: Unit[] = [];
  let page = 1;
  while (true) {
    const response = await fetch(`/api/orgs/${orgId}/units?occupancy=OCCUPIED&limit=100&page=${page}`, {
      signal,
      cache: 'no-store',
    });
    if (!response.ok) throw new Error('Could not load occupied units.');
    const { data, pagination } = await response.json();
    units.push(...data);
    if (!pagination || page >= pagination.totalPages) break;
    page++;
  }
  return units;
}

export default function EstateManagerMoveInPage() {
  const copyText = useTranslations();

  const { organization, loading } = useActiveOrganization();
  const requestedUnit = useSearchParams().get('unitId');
  const [selectedId, setSelectedId] = useState('');
  const query = useQuery({
    queryKey: ['units', 'move-in', organization?.id],
    enabled: !!organization,
    queryFn: ({ signal }) => occupiedUnits(organization!.id, signal),
  });
  if (loading || query.isLoading) return <Loading />;
  if (!organization)
    return (
      <NoOrgState
        title="No organisation"
        description="Create an organisation to coordinate move-ins."
        actionLabel={copyText('operations.createOrganisation')}
        actionHref={base + '/organizations/new'}
      />
    );
  if (query.isError) return <LoadError message="Could not load move-ins." retry={query.refetch} />;

  const units = (query.data ?? []).filter(
    (unit) =>
      unit.occupancy === 'OCCUPIED' &&
      unit.currentTenant &&
      unit.leaseEndDate &&
      new Date(unit.leaseEndDate).getTime() >= Date.now()
  );
  // A portfolio link can point to a vacant unit. Never show another resident in its place.
  const focus = selectedId || requestedUnit;
  const selected = focus ? units.find((unit) => unit.id === focus) : units[0];
  const assignmentUrl = requestedUnit
    ? `${base}/applications?${new URLSearchParams({ unitId: requestedUnit, orgId: organization.id })}`
    : base + '/portfolio?tab=units';
  const unitUrl = selected ? `${base}/units/${selected.id}` : base + '/portfolio?tab=units';
  const inspectionUrl = selected?.building
    ? unitUrl + '?tab=inspections'
    : base + '/maintenance/inspections';
  const steps = [
    {
      title: 'Assign a tenant',
      detail: 'Select a unit and confirm its current resident.',
      link: requestedUnit ? 'Review applications' : 'View units',
      href: assignmentUrl,
    },
    {
      title: 'Confirm the agreement',
      detail: 'Check the lease dates and signatures.',
      link: 'View agreements',
      href: base + '/agreements',
    },
    {
      title: 'Arrange a walkthrough',
      detail: 'Record the condition of the unit before handing over keys.',
      link: 'View inspections',
      href: base + '/maintenance/inspections',
    },
  ];

  return (
    <Workspace
      title={copyText('sections.moveIn')}
      description={`Prepare units and hand over keys at ${organization.name}.`}
      actions={
        <>
          {selected && (
            <Button variant="outline" onClick={() => window.print()}>
              <Printer />
              Print handover
            </Button>
          )}
          <Button asChild variant={selected ? 'default' : 'outline'}>
            <Link href={selected ? inspectionUrl : base + '/agreements'}>
              {selected ? (
                <>
                  <CalendarCheck />
                  Unit inspections
                </>
              ) : (
                <>
                  <FileText />
                  {copyText('common.viewAgreements')}
                </>
              )}
            </Link>
          </Button>
        </>
      }
    >
      <div className="tn-split">
        <Panel
          title="Active tenancies"
          count={units.length}
          tools={
            (units.length > 1 || (!selected && units.length > 0)) && (
              <Filter value={selected?.id ?? ''} label="Select tenancy" onChange={setSelectedId}>
                {!selected && (
                  <option value="" disabled>
                    Choose a tenancy
                  </option>
                )}
                {units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {copyText('common.unit')} {u.unitNumber} ·{' '}
                    {u.currentTenant?.fullName || u.building?.name || u.buildingName}
                  </option>
                ))}
              </Filter>
            )
          }
        >
          {!selected ? (
            <Empty
              icon={KeyRound}
              title={requestedUnit ? 'No active move-in for this unit' : 'No move-ins yet'}
              description={
                requestedUnit
                  ? 'Review applications for this unit to start a tenancy, or check the lease dates on the signed agreement.'
                  : 'An occupied unit appears here once it has a tenant and a lease that hasn’t expired.'
              }
            >
              <Button asChild>
                <Link href={assignmentUrl}>
                  <Building2 />
                  {requestedUnit ? 'Review applications' : copyText('workspace.viewUnits')}
                </Link>
              </Button>
            </Empty>
          ) : (
            <div className="p-6">
              <p className="em-kicker">
                <Building2 size={16} />
                {copyText('common.unit')} {selected.unitNumber} ·{' '}
                {selected.building?.name || selected.buildingName || organization.name}
              </p>
              <h3 className="text-2xl font-bold tracking-tight">
                {selected.currentTenant?.fullName || copyText('navigation.tenant')}
              </h3>
              <dl className="my-6 grid grid-cols-2 gap-5 border-y py-5">
                {[
                  ['Lease starts', formatDate(selected.leaseStartDate)],
                  ['Lease ends', formatDate(selected.leaseEndDate)],
                  ['Unit status', selected.status.toLowerCase()],
                  ['Occupancy', selected.occupancy.toLowerCase()],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt className="mb-1 text-xs text-muted-foreground">{label}</dt>
                    <dd className="font-bold capitalize">{value}</dd>
                  </div>
                ))}
              </dl>
              <div className="em-actions">
                <Button asChild>
                  <Link href={unitUrl + '?tab=tenants'}>
                    View tenancy
                    <ArrowRight />
                  </Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href={base + '/agreements'}>{copyText('common.viewAgreements')}</Link>
                </Button>
              </div>
            </div>
          )}
        </Panel>
        <Panel title={selected ? copyText('operations.handoverChecklist') : 'Before move-in'}>
          <ol className="tn-steps">
            {selected ? (
              <>
                <li>
                  <CheckCircle size={20} />
                  <div>
                    <strong>Tenant assigned</strong>
                    <small>
                      {selected.currentTenant?.fullName || copyText('navigation.tenant')} · Unit {selected.unitNumber}
                    </small>
                  </div>
                </li>
                <li>
                  <CheckCircle size={20} />
                  <div>
                    <strong>Unit occupied</strong>
                    <small>
                      {selected.building?.name || selected.buildingName || organization.name}
                    </small>
                  </div>
                </li>
                <li>
                  <CalendarCheck size={20} />
                  <div>
                    <strong>Lease dates</strong>
                    <small>
                      {formatDate(selected.leaseStartDate)} – {formatDate(selected.leaseEndDate)}
                    </small>
                  </div>
                </li>
                <li>
                  <CircleDashed size={20} />
                  <div>
                    <strong>Walkthrough and keys</strong>
                    <small>Check inspection records before handing over keys.</small>
                    <Link href={inspectionUrl}>
                      Review inspections
                      <ArrowRight size={14} />
                    </Link>
                  </div>
                </li>
              </>
            ) : (
              steps.map((step, index) => (
                <li key={step.title}>
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[var(--em-soft)] font-bold text-primary">
                    {index + 1}
                  </span>
                  <div>
                    <strong>{step.title}</strong>
                    <small>{step.detail}</small>
                    <Link href={step.href}>
                      {step.link}
                      <ArrowRight size={14} />
                    </Link>
                  </div>
                </li>
              ))
            )}
          </ol>
        </Panel>
      </div>
    </Workspace>
  );
}
