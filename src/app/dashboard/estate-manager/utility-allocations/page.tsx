'use client';

import { useTranslations } from 'next-intl';
import {
  base,
  Heading,
  Metric,
  Empty,
  SearchBox,
  ExportButton,
  downloadCsv,
  Loading,
  Failure,
  Refresh,
} from '../_finance/ui';
import Link from 'next/link';
import { ListOrdered } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useActiveOrganization } from '@/contexts/ActiveOrganizationContext';
import { NoOrgState } from '@/components/organizations/NoOrgState';
import { Zap, Droplets, Trash2, Shield, Package, CheckCircle2, Hourglass } from 'lucide-react';

const TH = 'px-4 py-3.5 text-left text-[11px] font-semibold text-zinc-500 dark:text-zinc-400';

type UtilityType =
  | 'electricity'
  | 'water'
  | 'gas'
  | 'sewer'
  | 'trash'
  | 'security'
  | 'maintenance'
  | 'internet'
  | 'other';

interface UtilityAllocation {
  id: string;
  unitId: string;
  type: UtilityType;
  amount: number;
  currency: string;
  billingPeriod: string;
  dueDate: string | null;
  status: 'draft' | 'pending' | 'paid' | 'cancelled' | 'overdue' | 'sent' | 'failed';
  paidAt: string | null;
  createdAt: string;
}

const UTILITY_META: Record<UtilityType, { label: string; icon: JSX.Element; cls: string }> = {
  electricity: {
    label: 'Electricity',
    icon: <Zap className="h-4 w-4" />,
    cls: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
  },
  water: {
    label: 'Water',
    icon: <Droplets className="h-4 w-4" />,
    cls: 'bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-400',
  },
  gas: {
    label: 'Gas',
    icon: <Zap className="h-4 w-4" />,
    cls: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400',
  },
  sewer: {
    label: 'Sewer',
    icon: <Trash2 className="h-4 w-4" />,
    cls: 'bg-[var(--sovereign-container-bg)] text-[var(--sovereign-hover)] dark:bg-primary/30 dark:text-[#4edea3]',
  },
  trash: {
    label: 'Trash',
    icon: <Trash2 className="h-4 w-4" />,
    cls: 'bg-lime-100 text-lime-700 dark:bg-lime-900/30 dark:text-lime-400',
  },
  security: {
    label: 'Security',
    icon: <Shield className="h-4 w-4" />,
    cls: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400',
  },
  maintenance: {
    label: 'Maintenance',
    icon: <Package className="h-4 w-4" />,
    cls: 'bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-900/30 dark:text-fuchsia-400',
  },
  internet: {
    label: 'Internet',
    icon: <Zap className="h-4 w-4" />,
    cls: 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400',
  },
  other: {
    label: 'Other',
    icon: <Package className="h-4 w-4" />,
    cls: 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-400',
  },
};

const STATUS_META: Record<string, { label: string; dot: string }> = {
  paid: { label: 'Paid', dot: 'bg-primary' },
  completed: { label: 'Completed', dot: 'bg-primary' },
  released: { label: 'Released', dot: 'bg-primary' },
  pending: { label: 'Pending', dot: 'bg-amber-500' },
  draft: { label: 'Draft', dot: 'bg-zinc-400' },
  sent: { label: 'Sent', dot: 'bg-sky-500' },
  overdue: { label: 'Overdue', dot: 'bg-rose-500' },
  failed: { label: 'Failed', dot: 'bg-rose-500' },
  cancelled: { label: 'Cancelled', dot: 'bg-zinc-400' },
};

function ngn(n: number, currency: string = 'NGN'): string {
  if (currency !== 'NGN') return `${currency} ${Math.round(n)}`;
  return `₦${Math.round(n).toLocaleString('en-NG')}`;
}

function fmtDate(v: string | null): string {
  if (!v) return '—';
  const d = new Date(v);
  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleDateString('en-NG', { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function UtilityAllocationsPage() {
  const copyText = useTranslations();

  const { organization: activeOrg, loading: orgLoading } = useActiveOrganization();
  const [allocations, setAllocations] = useState<UtilityAllocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const [version, setVersion] = useState(0);
  const refresh = () => setVersion((n) => n + 1);
  useEffect(() => {
    if (!activeOrg) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch('/api/dashboard/estate-manager/financials?orgId=' + encodeURIComponent(activeOrg.id), {
      cache: 'no-store',
    })
      .then((r) => {
        if (!r.ok) throw new Error('Unable to load records. Please try again.');
        return r.json();
      })
      .then((json) => {
        if (!cancelled) {
          const raw = json.pl?.utilityAllocations || [];
          setAllocations(
            raw.map((ua: UtilityAllocation) => ({
              id: ua.id,
              unitId: ua.unitId,
              type: ua.type,
              amount: Number(ua.amount || 0),
              currency: ua.currency || 'NGN',
              billingPeriod: ua.billingPeriod || '',
              dueDate: ua.dueDate || null,
              status: ua.status || 'draft',
              paidAt: ua.paidAt || null,
              createdAt: ua.createdAt,
            }))
          );
        }
      })
      .catch(() => {
        if (!cancelled) setError('Failed to load utility allocations');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeOrg, version]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allocations.filter((a) => {
      if (typeFilter !== 'ALL' && a.type !== typeFilter) return false;
      if (statusFilter !== 'ALL' && a.status !== statusFilter.toLowerCase()) return false;
      if (q) {
        const hay = [a.type, a.status, a.billingPeriod, a.id, a.unitId, ngn(a.amount, a.currency)]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allocations, query, typeFilter, statusFilter]);

  const totals = useMemo(() => {
    const total = filtered.reduce((s, a) => s + a.amount, 0);
    const pending = filtered
      .filter((a) => ['pending', 'draft', 'sent', 'overdue'].includes(a.status))
      .reduce((s, a) => s + a.amount, 0);
    const paid = filtered.filter((a) => a.status === 'paid').reduce((s, a) => s + a.amount, 0);
    return { total, pending, paid };
  }, [filtered]);

  const statusIcon = (s: string) => {
    const sm = STATUS_META[s] ?? STATUS_META.pending;
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 px-2.5 py-1 text-[11px] font-semibold text-zinc-700 dark:border-zinc-800 dark:text-zinc-300">
        <span className={`h-1.5 w-1.5 rounded-full ${sm.dot}`} /> {sm.label}
      </span>
    );
  };

  function reset() {
    setQuery('');
    setTypeFilter('ALL');
    setStatusFilter('ALL');
  }
  function exportRows() {
    downloadCsv('utility-allocations', [
      ['Billing period', 'Type', 'Unit', 'Amount', 'Currency', 'Due date', 'Status', 'Created'],
      ...filtered.map((r) => [
        r.billingPeriod,
        r.type,
        r.unitId,
        r.amount,
        r.currency,
        r.dueDate || '',
        r.status,
        fmtDate(r.createdAt),
      ]),
    ]);
  }

  if (orgLoading) return <Loading />;
  if (!activeOrg)
    return (
      <NoOrgState
        title={copyText('workflow.organisation')}
        description="Select an organization to view records."
      />
    );
  if (loading) return <Loading />;
  if (error) return <Failure message={error} retry={refresh} />;
  return (
    <div className="ef">
      <Heading
        title={copyText('sections.utilityAllocations')}
        description={'Bills and service charges assigned to units in ' + activeOrg.name + '.'}
      >
        <Refresh onClick={refresh} />
        <ExportButton onClick={exportRows} disabled={!filtered.length} />
      </Heading>
      <section aria-label="Filtered totals" className="ef-metrics">
        <Metric icon={Zap} label="Allocated" value={ngn(totals.total)} />
        <Metric icon={CheckCircle2} label={copyText('common.paid')} value={ngn(totals.paid)} />
        <Metric icon={Hourglass} label={copyText('workspace.outstanding')} value={ngn(totals.pending)} tone="warning" />
        <Metric icon={ListOrdered} label="Entries" value={filtered.length} />
      </section>
      <section className="ef-panel">
        <div className="ef-tools">
          <SearchBox value={query} onChange={setQuery} placeholder="Search type, unit or period" />
          <select
            aria-label={copyText('operations.filterByType')}
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
          >
            <option value="ALL">{copyText('common.allTypes')}</option>
            {Object.entries(UTILITY_META).map(([v, m]) => (
              <option key={v} value={v}>
                {m.label}
              </option>
            ))}
          </select>
          <select
            aria-label={copyText('workspace.filterByStatus')}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="ALL">{copyText('common.allStatuses')}</option>
            <option value="paid">{copyText('common.paid')}</option>
            <option value="pending">{copyText('common.pending')}</option>
            <option value="sent">{copyText('common.sent')}</option>
            <option value="overdue">{copyText('common.overdue')}</option>
            <option value="draft">{copyText('common.draft')}</option>
          </select>
        </div>
        {!filtered.length ? (
          <Empty
            title="No utility allocations"
            icon={Zap}
            reset={allocations.length ? reset : undefined}
          >
            <p>When a utility bill is split across units, each unit’s share will appear here.</p>
            <Link className="ef-btn" href={base + '/utilities'}>
              View facility utilities
            </Link>
          </Empty>
        ) : (
          <div className="ef-scroll">
            {' '}
            <table data-records="" className="w-full text-left">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-800/40">
                  <th className={TH}>{copyText('operations.utilityType')}</th>
                  <th className={TH}>{copyText('workspace.billingPeriod')}</th>
                  <th className={TH}>{copyText('common.unit')}</th>
                  <th className={TH}>{copyText('common.amount')}</th>
                  <th className={TH}>{copyText('common.dueDate')}</th>
                  <th className={TH}>{copyText('common.status')}</th>
                  <th className={`${TH} text-right`}>Paid at</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 text-sm dark:divide-zinc-800">
                {filtered.map((a) => {
                  const meta = UTILITY_META[a.type] ?? UTILITY_META.other;
                  return (
                    <tr
                      key={a.id}
                      className="group transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/40"
                    >
                      <td data-label="Utility type" className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`flex h-8 w-8 items-center justify-center rounded-lg ${meta.cls}`}
                          >
                            {meta.icon}
                          </div>
                          <span className="font-medium text-zinc-900 dark:text-white">
                            {meta.label}
                          </span>
                        </div>
                      </td>
                      <td
                        data-label="Billing period"
                        className="whitespace-nowrap px-4 py-3 font-mono text-zinc-600 dark:text-zinc-400"
                      >
                        {a.billingPeriod || '—'}
                      </td>
                      <td
                        data-label="Unit"
                        className="whitespace-nowrap px-4 py-3 font-mono text-zinc-600 dark:text-zinc-400"
                      >
                        {a.unitId || '—'}
                      </td>
                      <td
                        data-label="Amount"
                        className="whitespace-nowrap px-4 py-3 font-mono font-semibold text-zinc-900 dark:text-white"
                      >
                        {ngn(a.amount, a.currency)}
                      </td>
                      <td
                        data-label="Due date"
                        className="whitespace-nowrap px-4 py-3 text-zinc-600 dark:text-zinc-400"
                      >
                        {fmtDate(a.dueDate)}
                      </td>
                      <td data-label="Status" className="whitespace-nowrap px-4 py-3">
                        {statusIcon(a.status)}
                      </td>
                      <td
                        data-label="Paid at"
                        className="whitespace-nowrap px-4 py-3 text-right font-mono text-zinc-600 dark:text-zinc-400"
                      >
                        {fmtDate(a.paidAt)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <footer className="ef-footer">
          {copyText('common.showing')} {filtered.length} of {allocations.length} records
        </footer>
      </section>
    </div>
  );
}
