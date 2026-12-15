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
import { BookOpen, ArrowUpRight, ArrowDownRight, Landmark, RefreshCw } from 'lucide-react';
import { NoOrgState } from '@/components/organizations/NoOrgState';
import { useActiveOrganization } from '@/contexts/ActiveOrganizationContext';

type TxType = 'deposit' | 'escrow_credit' | 'transfer' | 'refund' | 'adjustment' | 'withdrawal';
type TxStatus =
  'pending' | 'completed' | 'failed' | 'cancelled' | 'in_escrow' | 'released' | 'paid' | 'refunded';

interface WalletTransaction {
  id: string;
  type: TxType;
  status: TxStatus;
  amount: number;
  description?: string | null;
  reference?: string | null;
  createdAt: string;
  openingBalance: number;
  closingBalance: number;
  updatedAt?: string | null;
}

const TYPE_META: Record<TxType, { label: string; Icon: JSX.Element; cls: string }> = {
  deposit: {
    label: 'Deposit',
    Icon: <ArrowDownRight className="h-[18px] w-[18px]" />,
    cls: 'text-primary dark:text-[#4edea3]',
  },
  escrow_credit: {
    label: 'Escrow Credit',
    Icon: <Landmark className="h-[18px] w-[18px]" />,
    cls: 'text-sky-600 dark:text-sky-400',
  },
  transfer: {
    label: 'Transfer',
    Icon: <ArrowUpRight className="h-[18px] w-[18px]" />,
    cls: 'text-zinc-600 dark:text-zinc-400',
  },
  refund: {
    label: 'Refund',
    Icon: <RefreshCw className="h-[18px] w-[18px]" />,
    cls: 'text-purple-600 dark:text-purple-400',
  },
  adjustment: {
    label: 'Adjustment',
    Icon: <RefreshCw className="h-[18px] w-[18px]" />,
    cls: 'text-orange-600 dark:text-orange-400',
  },
  withdrawal: {
    label: 'Withdrawal',
    Icon: <ArrowUpRight className="h-[18px] w-[18px]" />,
    cls: 'text-rose-600 dark:text-rose-400',
  },
};

const STATUS_META: Record<TxStatus, { label: string; cls: string; dot: string }> = {
  completed: {
    label: 'Completed',
    cls: 'bg-[var(--sovereign-container-bg)] text-[var(--sovereign-hover)] border-primary dark:bg-primary/10 dark:text-[#4edea3] dark:border-primary/30',
    dot: 'bg-primary',
  },
  paid: {
    label: 'Paid',
    cls: 'bg-[var(--sovereign-container-bg)] text-[var(--sovereign-hover)] border-primary dark:bg-primary/10 dark:text-[#4edea3] dark:border-primary/30',
    dot: 'bg-primary',
  },
  released: {
    label: 'Released',
    cls: 'bg-[var(--sovereign-container-bg)] text-[var(--sovereign-hover)] border-primary dark:bg-primary/10 dark:text-[#4edea3] dark:border-primary/30',
    dot: 'bg-primary',
  },
  pending: {
    label: 'Pending',
    cls: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/30',
    dot: 'bg-amber-500',
  },
  in_escrow: {
    label: 'In Escrow',
    cls: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/10 dark:text-sky-400 dark:border-sky-500/30',
    dot: 'bg-sky-500',
  },
  failed: {
    label: 'Failed',
    cls: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/30',
    dot: 'bg-rose-500',
  },
  cancelled: {
    label: 'Cancelled',
    cls: 'bg-zinc-100 text-zinc-600 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-400 dark:border-zinc-700',
    dot: 'bg-zinc-400',
  },
  refunded: {
    label: 'Refunded',
    cls: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-500/10 dark:text-purple-400 dark:border-purple-500/30',
    dot: 'bg-purple-500',
  },
};

const TH = 'px-4 py-3.5 text-left text-[11px] font-semibold text-zinc-500 dark:text-zinc-400';

function ngn(n: number): string {
  return `₦${Math.abs(n).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
function fmtDate(v: string): string {
  const d = new Date(v);
  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleDateString('en-NG', { month: 'short', day: 'numeric', year: 'numeric' });
}
function fmtTime(v: string): string {
  const d = new Date(v);
  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit', hour12: false });
}

export default function LedgerPage() {
  const copyText = useTranslations();

  const { organization: activeOrg, loading: orgLoading } = useActiveOrganization();
  const [txns, setTxns] = useState<WalletTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [dateFilter, setDateFilter] = useState<'30' | '90' | '365' | 'ALL'>('ALL');

  const [version, setVersion] = useState(0);
  const refresh = () => setVersion((n) => n + 1);
  useEffect(() => {
    if (!activeOrg) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch(`/api/wallet/transactions?orgId=${activeOrg.id}`, { cache: 'no-store' })
      .then((r) => {
        if (!r.ok) throw new Error('Unable to load records. Please try again.');
        return r.json();
      })
      .then((json) => {
        if (cancelled) return;
        const raw = json.items || json.data || [];
        setTxns(
          raw.map((t: WalletTransaction) => ({
            ...t,
            amount: Number(t.amount),
            openingBalance: Number(t.openingBalance),
            closingBalance: Number(t.closingBalance),
          }))
        );
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load ledger');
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
    const cutoff = (() => {
      const now = Date.now();
      switch (dateFilter) {
        case '30':
          return now - 30 * 86400000;
        case '90':
          return now - 90 * 86400000;
        case '365':
          return now - 365 * 86400000;
        default:
          return 0;
      }
    })();
    return txns.filter((t) => {
      if (cutoff && new Date(t.createdAt).getTime() < cutoff) return false;
      if (typeFilter !== 'ALL' && t.type !== typeFilter) return false;
      if (statusFilter !== 'ALL' && t.status !== statusFilter.toLowerCase()) return false;
      if (q) {
        const hay = [t.type, t.status, t.description, t.reference, t.createdAt]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [txns, query, typeFilter, statusFilter, dateFilter]);

  const totals = useMemo(() => {
    let credit = 0,
      debit = 0;
    for (const t of filtered) {
      const change = t.closingBalance - t.openingBalance;
      if (change > 0) credit += change;
      if (change < 0) debit -= change;
    }
    return { credit, debit, total: credit - debit };
  }, [filtered]);
  function reset() {
    setQuery('');
    setTypeFilter('ALL');
    setStatusFilter('ALL');
    setDateFilter('ALL');
  }
  function exportRows() {
    downloadCsv('ledger', [
      ['Date', 'Type', 'Status', 'Description', 'Reference', 'Amount (NGN)'],
      ...filtered.map((t) => [
        fmtDate(t.createdAt),
        t.type,
        t.status,
        t.description || '',
        t.reference || '',
        t.amount,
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
        title="Wallet ledger"
        description="Balance changes across your 20 most recent wallet transactions."
      >
        <Refresh onClick={refresh} />
        <ExportButton onClick={exportRows} disabled={!filtered.length} />
      </Heading>
      <section aria-label="Filtered totals" className="ef-metrics">
        <Metric
          icon={Landmark}
          label="Net change"
          value={(totals.total < 0 ? '−' : '') + ngn(totals.total)}
        />
        <Metric icon={ArrowDownRight} label="Credits" value={ngn(totals.credit)} />
        <Metric icon={ArrowUpRight} label="Debits" value={ngn(totals.debit)} tone="warning" />
        <Metric icon={ListOrdered} label="Entries" value={filtered.length} />
      </section>
      <section className="ef-panel">
        <div className="ef-tools">
          <SearchBox
            value={query}
            onChange={setQuery}
            placeholder="Search description or reference"
          />
          <select
            aria-label={copyText('operations.filterByType')}
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
          >
            <option value="ALL">{copyText('common.allTypes')}</option>
            {Object.entries(TYPE_META).map(([v, m]) => (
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
            {Object.entries(STATUS_META).map(([v, m]) => (
              <option key={v} value={v}>
                {m.label}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value as '30' | '90' | '365' | 'ALL')}
          >
            <option value="ALL">All Time</option>
            <option value="30">{copyText('common.last30Days')}</option>
            <option value="90">Last 90 days</option>
            <option value="365">Last year</option>
          </select>
        </div>
        {!filtered.length ? (
          <Empty title="No ledger entries" icon={BookOpen} reset={txns.length ? reset : undefined}>
            <p>Credits and debits appear here when money moves through your wallet.</p>
            <Link className="ef-btn" href={base + '/collections'}>
              View collections
            </Link>
          </Empty>
        ) : (
          <div className="ef-scroll">
            {' '}
            <table data-records="" className="w-full text-left">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-800/40">
                  <th className={TH}>{copyText('common.type')}</th>
                  <th className={TH}>Date & time</th>
                  <th className={TH}>{copyText('common.description')}</th>
                  <th className={TH}>{copyText('common.reference')}</th>
                  <th className={TH}>{copyText('common.status')}</th>
                  <th className={`${TH} text-right`}>{copyText('workspace.amountNaira')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 text-sm dark:divide-zinc-800">
                {filtered.map((t) => {
                  const meta = TYPE_META[t.type] ?? TYPE_META.transfer;
                  const stat = STATUS_META[t.status] ?? STATUS_META.pending;
                  const isDebit = t.closingBalance < t.openingBalance;
                  const isCancelled =
                    t.status === 'cancelled' || t.status === 'failed' || t.status === 'refunded';
                  return (
                    <tr
                      key={t.id}
                      className="group transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/40"
                    >
                      <td data-label="Type" className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-100 text-zinc-500 dark:bg-zinc-800 ${meta.cls}`}
                          >
                            {meta.Icon}
                          </div>
                          <span className="font-medium text-zinc-900 dark:text-white">
                            {meta.label}
                          </span>
                        </div>
                      </td>
                      <td data-label="Date and time" className="whitespace-nowrap px-4 py-3">
                        <span className="font-mono text-zinc-900 dark:text-white">
                          {fmtDate(t.createdAt)}
                        </span>
                        <small>{fmtTime(t.createdAt)}</small>
                      </td>
                      <td
                        data-label="Description"
                        className="px-4 py-3 text-zinc-600 dark:text-zinc-400"
                      >
                        {t.description || '—'}
                      </td>
                      <td
                        data-label="Reference"
                        className="whitespace-nowrap px-4 py-3 font-mono text-zinc-600 dark:text-zinc-400"
                      >
                        {t.reference || '—'}
                      </td>
                      <td data-label="Status" className="whitespace-nowrap px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${stat.cls}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${stat.dot}`} />
                          {stat.label}
                        </span>
                      </td>
                      <td
                        data-label="Amount (₦)"
                        className={`whitespace-nowrap px-4 py-3 text-right font-mono font-bold ${isCancelled ? 'text-zinc-400' : isDebit ? 'text-rose-600 dark:text-rose-400' : 'text-primary dark:text-[#4edea3]'}`}
                      >
                        {isCancelled || t.closingBalance === t.openingBalance
                          ? ngn(t.amount)
                          : isDebit
                            ? `-${ngn(t.amount)}`
                            : `+${ngn(t.amount)}`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <footer className="ef-footer">
          {copyText('common.showing')} {filtered.length} of {txns.length} records
        </footer>
      </section>
    </div>
  );
}
