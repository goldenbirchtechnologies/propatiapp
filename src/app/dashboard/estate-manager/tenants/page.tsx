'use client';

import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Users, Download, UserPlus, UserCheck, Clock, Bell, ArrowRight, RefreshCw } from 'lucide-react';
import { useActiveOrganization } from '@/contexts/ActiveOrganizationContext';
import { useTenants } from '@/hooks/useTenants';
import { NoOrgState } from '@/components/organizations/NoOrgState';
import { Button } from '@/components/ui/button';
import { StatusPill } from '@/components/estate-portfolio/primitives';
import {
  base,
  Workspace,
  Summary,
  Panel,
  SearchField,
  Filter,
  Empty,
  NoResults,
  Loading,
  LoadError,
} from '@/components/estate-tenancy/Workspace';

function formatLeaseEnd(value: string): string {
  if (!value || value === '-') return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });
}

function initialsOf(name: string): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

// Lease ending within 60 days
function daysUntil(value: string): number | null {
  if (!value || value === '-') return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return Math.ceil((d.getTime() - Date.now()) / 86400000);
}

export default function EstateManagerTenantsPage() {
  const copyText = useTranslations();

  const { organization, loading: orgLoading } = useActiveOrganization();
  const orgId = organization?.id;
  const { data, isLoading, error, refetch, isFetching } = useTenants(orgId ?? '');

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const tenants = useMemo(() => data?.data ?? [], [data]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tenants.filter((t) => {
      const matchesStatus = statusFilter === 'ALL' || t.status === statusFilter;
      const matchesQuery =
        !q || [t.name, t.email, t.unit].filter(Boolean).some((v) => String(v).toLowerCase().includes(q));
      return matchesStatus && matchesQuery;
    });
  }, [tenants, query, statusFilter]);

  // Stats derived from real tenant records
  const activeCount = tenants.filter((t) => t.status === 'active').length;
  const pendingCount = tenants.filter((t) => t.status === 'pending').length;
  const noticeCount = tenants.filter((t) => t.status === 'notice_period').length;
  const expiringSoon = tenants.filter((t) => {
    const d = daysUntil(t.leaseEnd);
    return d !== null && d > 0 && d <= 60;
  }).length;

  const exportCsv = () => {
    const header = ['Name', 'Email', 'Unit', 'Status', 'Lease End'];
    const rows = filtered.map((t) => [t.name, t.email, t.unit, t.status, t.leaseEnd]);
    const csv = [header, ...rows]
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tenants-${organization?.name ?? 'export'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (orgLoading || isLoading) return <Loading />;
  if (!organization || !orgId)
    return (
      <NoOrgState
        title="No organisation"
        description="Create an organisation to manage tenancies."
        actionLabel={copyText('operations.createOrganisation')}
        actionHref={base + '/organizations/new'}
      />
    );
  if (error) return <LoadError message="Could not load tenants." retry={refetch} />;

  const reset = () => {
    setQuery('');
    setStatusFilter('ALL');
  };
  const statuses = [
    { label: 'All tenants', status: 'ALL', value: tenants.length, icon: Users, tone: 'blue' },
    { label: 'Active leases', status: 'active', value: activeCount, icon: UserCheck },
    { label: 'Pending sign-off', status: 'pending', value: pendingCount, icon: Clock, tone: 'amber' },
    { label: 'On notice', status: 'notice_period', value: noticeCount, icon: Bell, tone: 'violet' },
  ] as const;
  return (
    <Workspace
      title={copyText('navigation.tenantsAndResidents')}
      description={
        <>
          Manage tenancies at {organization.name}.
          {expiringSoon > 0 &&
            ` ${expiringSoon} lease${expiringSoon === 1 ? ' ends' : 's end'} within 60 days.`}
        </>
      }
      actions={
        <>
          <Button variant="outline" onClick={exportCsv} disabled={!filtered.length}>
            <Download />
            {copyText('common.exportCsv')}
          </Button>
          <Button asChild>
            <Link href={base + '/portfolio?tab=units'}>
              <UserPlus />
              Add tenant
            </Link>
          </Button>
        </>
      }
    >
      <Summary
        items={statuses.map((item) => ({
          ...item,
          selected: statusFilter === item.status,
          onClick: () => setStatusFilter(item.status),
        }))}
      />
      <Panel
        title="Tenant directory"
        count={filtered.length}
        tools={
          <>
            {isFetching && <RefreshCw size={15} className="animate-spin" aria-label={copyText('operations.refreshing')} />}
            <SearchField placeholder="Search by name, unit or email" value={query} onChange={setQuery} />
            <Filter label={copyText('operations.occupancyStatus')} value={statusFilter} onChange={setStatusFilter}>
              {statuses.map((row) => (
                <option key={row.status} value={row.status}>
                  {row.status === 'ALL' ? copyText('common.allStatuses') : row.label}
                </option>
              ))}
            </Filter>
          </>
        }
      >
        {!filtered.length ? (
          query || statusFilter !== 'ALL' ? (
            <NoResults reset={reset} />
          ) : (
            <Empty
              icon={Users}
              title="No tenants yet"
              description="Choose a unit and open Occupancy & tenancy to assign its first resident."
            >
              <Button asChild variant="outline">
                <Link href={base + '/portfolio?tab=units'}>
                  {copyText('workspace.viewUnits')}
                  <ArrowRight />
                </Link>
              </Button>
            </Empty>
          )
        ) : (
          <table className="em-table">
            <thead>
              <tr>
                <th>{copyText('navigation.tenant')}</th>
                <th>{copyText('common.unit')}</th>
                <th>{copyText('common.status')}</th>
                <th>Lease ends</th>
                <th>{copyText('common.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((t) => {
                const days = daysUntil(t.leaseEnd);
                return (
                  <tr key={t.id}>
                    <td>
                      <div className="flex items-center gap-3">
                        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[var(--em-soft)] text-primary">
                          {initialsOf(t.name)}
                        </span>
                        <div>
                          {t.name || copyText('navigation.tenant')}
                          <small>
                            <a href={`mailto:${t.email}`}>{t.email}</a>
                          </small>
                        </div>
                      </div>
                    </td>
                    <td data-label="Unit">{t.unit === '-' ? copyText('common.unassigned') : t.unit}</td>
                    <td data-label="Status">
                      <StatusPill value={t.status} />
                    </td>
                    <td data-label="Lease ends">
                      <div>
                        {formatLeaseEnd(t.leaseEnd)}
                        {days !== null && days > 0 && days <= 60 && <small>{days} days left</small>}
                      </div>
                    </td>
                    <td data-label="Actions">
                      <Link
                        href={
                          t.unitId
                            ? `${base}/units/${t.unitId}?tab=tenants`
                            : base + '/portfolio?tab=units'
                        }
                      >
                        {copyText('operations.viewUnit')} <ArrowRight size={15} />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Panel>
    </Workspace>
  );
}
