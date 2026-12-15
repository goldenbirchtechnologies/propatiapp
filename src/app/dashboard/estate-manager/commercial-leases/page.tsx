'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  TrendingUp,
  AlertTriangle,
  Receipt,
  CalendarClock,
  Download,
  Eye,
  Mail,
  FileText,
  RefreshCw,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { EmptyRecords, Metric, RecordSearch, WorkspaceHeading } from '../EstateWorkspace';
import { useActiveOrganization, useActiveOrganizationId } from '@/contexts/ActiveOrganizationContext';
import { NoOrgState } from '@/components/organizations/NoOrgState';

// ─── Unit shape from GET /api/orgs/[id]/units ───
interface Unit {
  id: string;
  unitNumber: string;
  buildingName: string | null;
  listingType: string;
  rent: number;
  serviceCharge: number | null;
  status: string;
  occupancy: string;
  leaseEndDate: string | null;
  listing: { id: string; title: string; address: string | null } | null;
  currentTenant: { id: string; fullName: string | null; email: string } | null;
}

// UtilityAllocation summed per unit for the "Utilities" column
interface UtilityRollup {
  [unitId: string]: { total: number; unpaid: number };
}

// ─── Style primitives ───
const MUTED = 'text-xs text-zinc-500 dark:text-zinc-400';
const TH = 'px-6 py-4 text-left text-[11px] font-semibold text-zinc-500 dark:text-zinc-400';

function ngn(amount: number): string {
  return `₦${Math.round(amount).toLocaleString('en-NG')}`;
}

function compactNgn(amount: number): string {
  if (amount >= 1e9) return `₦${(amount / 1e9).toFixed(2)}B`;
  if (amount >= 1e6) return `₦${(amount / 1e6).toFixed(1)}M`;
  if (amount >= 1e3) return `₦${(amount / 1e3).toFixed(1)}k`;
  return `₦${Math.round(amount)}`;
}

function daysUntil(value: string | null): number | null {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return Math.ceil((d.getTime() - Date.now()) / 86400000);
}

function formatDate(value: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString('en-NG', { day: '2-digit', month: 'short', year: 'numeric' });
}

// Collection status is derived: a commercial suite with an expired/absent lease
// end date and unpaid utility allocations is treated as overdue; otherwise paid
// if the service charge is set and settled. We compute arrears from the delta
// between billed (rent + service charge + utilities) and what has a paid marker.
type DerivedStatus = 'paid' | 'overdue' | 'partial';

const STATUS_META: Record<DerivedStatus, { label: string; cls: string; dot: string }> = {
  paid: {
    label: 'Paid',
    cls: 'ew-positive',
    dot: 'bg-primary',
  },
  overdue: {
    label: 'Overdue',
    cls: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/30',
    dot: 'bg-rose-500',
  },
  partial: {
    label: 'Partial',
    cls: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/30',
    dot: 'bg-amber-500',
  },
};

function initialsOf(name: string | null | undefined, email?: string): string {
  const src = name?.trim() || email?.split('@')[0] || '?';
  const parts = src.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function EstateManagerCommercialLeasesPage() {
  const copyText = useTranslations();

  const { organization, loading: orgLoading } = useActiveOrganization();
  const { orgId } = useActiveOrganizationId();

  const [units, setUnits] = useState<Unit[]>([]);
  const [utilityRollup, setUtilityRollup] = useState<UtilityRollup>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | DerivedStatus>('all');
  const [portfolio, setPortfolio] = useState('all');

  const load = useCallback(async () => {
    if (!orgId) return;
    setLoading(true);
    setError(null);
    try {
      // Fetch all commercial units for the org
      const params = new URLSearchParams();
      params.set('type', ''); // no type filter — commercial is a listingType, not PropertyType
      params.set('limit', '200');
      const res = await fetch(`/api/orgs/${orgId}/units?${params}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`Failed to load leases (${res.status})`);
      const json = await res.json();
      const all: Unit[] = json?.data ?? [];
      const commercial = all.filter((u) => u.listingType === 'commercial');

      // Sum utility allocations per unit for the Utilities column.
      // UtilityAllocation has no org-scoped list route, so we read the
      // org's utility data through the estate-manager utilities endpoint.
      const rollup: UtilityRollup = {};
      try {
        const uRes = await fetch(`/api/dashboard/estate-manager/utilities?orgId=${orgId}`, {
          cache: 'no-store',
        });
        if (uRes.ok) {
          const uJson = await uRes.json();
          const allocs = uJson?.data ?? uJson?.allocations ?? [];
          for (const a of allocs) {
            if (!a.unitId) continue;
            rollup[a.unitId] ??= { total: 0, unpaid: 0 };
            rollup[a.unitId].total += Number(a.amount ?? 0);
            if (a.status !== 'paid') rollup[a.unitId].unpaid += Number(a.amount ?? 0);
          }
        }
      } catch {
        // utilities rollup is supplementary; failure just leaves it empty
      }

      setUnits(commercial);
      setUtilityRollup(rollup);
    } catch (e) {
      setError((e as Error).message ?? 'Could not load commercial leases');
    } finally {
      setLoading(false);
    }
  }, [orgId]);

  useEffect(() => {
    if (orgId) load();
    else if (!orgLoading) setLoading(false);
  }, [orgId, orgLoading, load]);

  // Derive per-suite status and financials
  const rows = useMemo(() => {
    return units.map((u) => {
      const baseRent = u.rent;
      const serviceCharge = u.serviceCharge ?? 0;
      const utilities = utilityRollup[u.id]?.total ?? 0;
      const unpaidUtilities = utilityRollup[u.id]?.unpaid ?? 0;
      const billed = baseRent + serviceCharge + utilities;
      const days = daysUntil(u.leaseEndDate);

      // Status derivation from real signals
      let status: DerivedStatus = 'paid';
      if (unpaidUtilities > 0 && days !== null && days <= 0) status = 'overdue';
      else if (unpaidUtilities > 0) status = 'partial';
      else if (days !== null && days <= 0) status = 'overdue';

      const arrears = status === 'paid' ? 0 : unpaidUtilities || billed - serviceCharge - utilities;

      return { unit: u, baseRent, serviceCharge, utilities, billed, status, arrears, daysLeft: days };
    });
  }, [units, utilityRollup]);

  const portfolios = useMemo(() => {
    const set = new Set(units.map((u) => u.listing?.title).filter(Boolean) as string[]);
    return Array.from(set).sort();
  }, [units]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      const matchesStatus = statusFilter === 'all' || r.status === statusFilter;
      const matchesPortfolio = portfolio === 'all' || r.unit.listing?.title === portfolio;
      const matchesQuery =
        !q ||
        [
          r.unit.unitNumber,
          r.unit.buildingName,
          r.unit.currentTenant?.fullName,
          r.unit.currentTenant?.email,
          r.unit.listing?.title,
        ]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q));
      return matchesStatus && matchesPortfolio && matchesQuery;
    });
  }, [rows, query, statusFilter, portfolio]);

  // KPI aggregates from real rows
  const totalBilled = rows.reduce((s, r) => s + r.billed, 0);
  const totalArrears = rows.reduce((s, r) => s + r.arrears, 0);
  const serviceChargesCollected = rows.reduce((s, r) => s + r.serviceCharge, 0);
  const collectionRate =
    totalBilled > 0 ? Math.round(((totalBilled - totalArrears) / totalBilled) * 1000) / 10 : 0;
  const expiringSoon = rows.filter((r) => r.daysLeft !== null && r.daysLeft > 0 && r.daysLeft <= 60).length;

  const exportCsv = () => {
    const header = [
      'Unit',
      'Tenant',
      'Portfolio',
      'Base Rent',
      'Service Charge',
      'Utilities',
      'Status',
      'Lease End',
    ];
    const csvRows = filtered.map((r) => [
      r.unit.unitNumber,
      r.unit.currentTenant?.fullName ?? '',
      r.unit.listing?.title ?? '',
      r.baseRent,
      r.serviceCharge,
      r.utilities,
      r.status,
      r.unit.leaseEndDate ?? '',
    ]);
    const csv = [header, ...csvRows]
      .map((row) => row.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `commercial-leases-${organization?.name ?? 'export'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (orgLoading || (loading && units.length === 0)) {
    return (
      <div className="mx-auto w-full max-w-[1240px] space-y-6" aria-busy="true">
        <div className="h-9 w-64 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-32 animate-pulse rounded-xl bg-zinc-200 dark:bg-zinc-800" />
          ))}
        </div>
        <div className="h-72 animate-pulse rounded-xl bg-zinc-200 dark:bg-zinc-800" />
      </div>
    );
  }

  if (!organization || !orgId) {
    return (
      <NoOrgState
        title="No Organization"
        description="Commercial leases are scoped to an organization. Create one to start managing them."
        actionLabel={copyText('workspace.createOrganization')}
        actionHref="/dashboard/estate-manager/organizations/new"
      />
    );
  }

  if (error) {
    return (
      <div className="mx-auto w-full max-w-md rounded-xl border border-red-200 bg-red-50 p-8 text-center dark:border-red-900/50 dark:bg-red-950/30">
        <AlertCircle className="mx-auto h-8 w-8 text-red-500" />
        <p className="mt-3 text-sm font-semibold text-zinc-900 dark:text-white">
          Could not load commercial leases
        </p>
        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">{error}</p>
        <button
          onClick={load}
          className="mt-4 inline-flex items-center gap-2 rounded-lg border border-zinc-200 px-4 py-2 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
        >
          <RefreshCw className="h-3.5 w-3.5" /> {copyText('common.retry')}
        </button>
      </div>
    );
  }

  const overdueCount = rows.filter((row) => row.arrears > 0).length;
  return (
    <div className="em-work">
      <WorkspaceHeading
        title="Commercial leases"
        description={`Rent, service charges and lease expiry dates for ${organization.name}.`}
      >
        {rows.length > 0 && (
          <button className="ew-button" onClick={exportCsv} disabled={!filtered.length}>
            <Download size={16} /> {copyText('workflow.exportReport')}
          </button>
        )}
        <Link className="ew-button ew-primary" href="/dashboard/estate-manager/service-charges">
          <Receipt size={17} /> Bulk invoice
        </Link>
      </WorkspaceHeading>
      <dl className="ew-metrics">
        <Metric
          icon={TrendingUp}
          label="Collection rate"
          value={`${collectionRate}%`}
          detail={`${compactNgn(totalBilled - totalArrears)} of ${compactNgn(totalBilled)} billed`}
        />
        <Metric
          icon={AlertTriangle}
          label="Total arrears"
          value={compactNgn(totalArrears)}
          tone="negative"
          detail={`${overdueCount} ${overdueCount === 1 ? 'suite' : 'suites'} in arrears`}
        />
        <Metric
          icon={Receipt}
          label={copyText('common.serviceCharges')}
          value={compactNgn(serviceChargesCollected)}
          detail="Billed this cycle"
        />
        <Metric
          icon={CalendarClock}
          label="Expiring leases"
          value={expiringSoon}
          detail="Within 60 days"
          tone="warning"
        />
      </dl>
      <div className="ew-panel">
        {rows.length === 0 ? (
          <EmptyRecords
            kind="commercial"
            title="No commercial leases yet"
            description="Add a commercial unit to track its rent, service charges and lease dates here."
            href="/dashboard/estate-manager/units/new"
            action="Add a unit"
          />
        ) : (
          <>
            <div className="ew-toolbar">
              <RecordSearch
                label="Search by tenant, suite or unit code"
                value={query}
                onChange={setQuery}
              />
              {portfolios.length > 1 && (
                <select
                  aria-label="Portfolio"
                  value={portfolio}
                  onChange={(e) => setPortfolio(e.target.value)}
                >
                  <option value="all">All portfolios</option>
                  {portfolios.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              )}
              <div className="ew-switch" role="group" aria-label="Payment status">
                {(['all', 'paid', 'overdue', 'partial'] as const).map((status) => (
                  <button
                    key={status}
                    onClick={() => setStatusFilter(status)}
                    aria-pressed={statusFilter === status}
                  >
                    {status === 'all' ? copyText('common.all') : STATUS_META[status].label}
                  </button>
                ))}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="ew-table w-full text-left">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-800/40">
                    <th className={TH}>Unit / tenant</th>
                    <th className={`${TH} text-right`}>Base rent</th>
                    <th className={`${TH} text-right`}>{copyText('common.serviceCharge')}</th>
                    <th className={`${TH} text-right`}>{copyText('common.utilities')}</th>
                    <th className={`${TH} text-center`}>{copyText('common.status')}</th>
                    <th className={TH}>Lease expiry</th>
                    <th className={`${TH} text-right`}>{copyText('common.actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 text-sm dark:divide-zinc-800">
                  {filtered.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-6 py-10 text-center text-xs text-zinc-500 dark:text-zinc-400"
                      >
                        No leases match these filters.{' '}
                        <button
                          className="ew-link"
                          onClick={() => {
                            setQuery('');
                            setPortfolio('all');
                            setStatusFilter('all');
                          }}
                        >
                          Clear filters
                        </button>
                      </td>
                    </tr>
                  ) : (
                    filtered.map((r) => {
                      const meta = STATUS_META[r.status];
                      return (
                        <tr
                          key={r.unit.id}
                          className="group transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/40"
                        >
                          <td data-label="Unit / tenant" className="px-6 py-4">
                            <div className="flex items-center gap-3">
                              <div className="flex h-10 w-10 ew-initials shrink-0 items-center justify-center rounded-xl text-sm font-bold">
                                {initialsOf(r.unit.currentTenant?.fullName, r.unit.currentTenant?.email)}
                              </div>
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-zinc-900 dark:text-white">
                                  {r.unit.currentTenant?.fullName ?? 'Vacant commercial suite'}
                                </p>
                                <p className={`truncate ${MUTED}`}>
                                  {copyText('common.unit')} {r.unit.unitNumber}
                                  {r.unit.listing?.title ? ` — ${r.unit.listing.title}` : ''}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td
                            data-label="Base rent"
                            className="whitespace-nowrap px-6 py-4 text-right font-mono text-sm text-zinc-900 dark:text-white"
                          >
                            {ngn(r.baseRent)} <span className={MUTED}>/ yr</span>
                          </td>
                          <td
                            data-label={copyText('common.serviceCharge')}
                            className="whitespace-nowrap px-6 py-4 text-right font-mono text-sm text-zinc-900 dark:text-white"
                          >
                            {r.serviceCharge > 0 ? ngn(r.serviceCharge) : '—'}
                          </td>
                          <td
                            data-label={copyText('common.utilities')}
                            className="whitespace-nowrap px-6 py-4 text-right font-mono text-sm text-zinc-900 dark:text-white"
                          >
                            {r.utilities > 0 ? ngn(r.utilities) : '—'}
                          </td>
                          <td
                            data-label={copyText('common.status')}
                            className="whitespace-nowrap px-6 py-4 text-center"
                          >
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${meta.cls}`}
                            >
                              <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
                              {meta.label}
                            </span>
                            {r.arrears > 0 && (
                              <p className="mt-1 text-[10px] font-medium text-rose-600 dark:text-rose-400">
                                {compactNgn(r.arrears)} arrears
                              </p>
                            )}
                          </td>
                          <td data-label="Lease expiry" className="whitespace-nowrap px-6 py-4">
                            <p className="font-mono text-sm text-zinc-900 dark:text-white">
                              {formatDate(r.unit.leaseEndDate)}
                            </p>
                            {r.daysLeft !== null && (
                              <p className={MUTED}>
                                {r.daysLeft > 0
                                  ? `${r.daysLeft} days remaining`
                                  : copyText('common.expired')}
                              </p>
                            )}
                          </td>
                          <td
                            data-label={copyText('common.actions')}
                            className="whitespace-nowrap px-6 py-4 text-right"
                          >
                            <div className="flex items-center justify-end gap-1.5">
                              <Link
                                href={`/dashboard/estate-manager/units/${r.unit.id}`}
                                title="Preview lease report"
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-primary dark:hover:bg-zinc-800"
                              >
                                <Eye className="h-[18px] w-[18px]" />
                              </Link>
                              {r.unit.currentTenant?.email && (
                                <a
                                  href={`mailto:${r.unit.currentTenant.email}`}
                                  title="Send invoice reminder"
                                  className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-primary dark:hover:bg-zinc-800"
                                >
                                  <Mail className="h-[18px] w-[18px]" />
                                </a>
                              )}
                              <Link
                                href="/dashboard/estate-manager/service-charges"
                                title={copyText('common.serviceCharges')}
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800"
                              >
                                <FileText className="h-[18px] w-[18px]" />
                              </Link>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between border-t border-zinc-200 bg-zinc-50 px-6 py-3 text-xs dark:border-zinc-800 dark:bg-zinc-800/30">
              <span className={MUTED}>
                {copyText('common.showing')}{' '}
                <span className="font-semibold text-zinc-900 dark:text-white">{filtered.length}</span> of{' '}
                <span className="font-semibold text-zinc-900 dark:text-white">{rows.length}</span>{' '}
                commercial suites
              </span>
              {loading && <Loader2 className="h-3.5 w-3.5 animate-spin text-zinc-400" />}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
