'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  base,
  Heading,
  Metric,
  Empty,
  SearchBox,
  Filters,
  ExportButton,
  downloadCsv,
  Loading,
  Failure,
} from '../_finance/ui';
import Link from 'next/link';
import { Wallet, TrendingUp, Lock, CheckCircle2, PiggyBank, Eye, Send } from 'lucide-react';

// ─── Real TransactionStatus enum from prisma/schema.prisma ───
type TxnStatus = 'pending' | 'in_escrow' | 'commission_held' | 'released' | 'failed' | 'refunded';

interface ManagedTxn {
  id: string;
  reference: string | null;
  type: string;
  status: TxnStatus | string;
  amount: string; // kobo (BigInt serialized)
  platformFee: string;
  agentCommission: string;
  payeeAmount: string | null; // landlord split
  paystackRef: string | null;
  description: string | null;
  paidAt: string | null;
  createdAt: string;
  listing: { id: string; title: string; area: string | null } | null;
  payer: { id: string; fullName: string | null; email: string } | null; // tenant
  payee: { id: string; fullName: string | null; email: string } | null; // landlord
}

// amount fields are BigInt kobo → naira
const toNaira = (kobo: string | number | null | undefined): number => {
  if (kobo === null || kobo === undefined) return 0;
  return Number(kobo) / 100;
};

function ngn(amount: number): string {
  return `₦${amount.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
function compactNgn(amount: number): string {
  if (amount >= 1e9) return `₦${(amount / 1e9).toFixed(2)}B`;
  if (amount >= 1e6) return `₦${(amount / 1e6).toFixed(1)}M`;
  if (amount >= 1e3) return `₦${(amount / 1e3).toFixed(1)}k`;
  return `₦${Math.round(amount)}`;
}

const STATUS_META: Record<string, { label: string; cls: string; dot: string }> = {
  released: {
    label: 'Disbursed',
    cls: 'bg-[var(--sovereign-container-bg)] text-[var(--sovereign-hover)] border-primary dark:bg-primary/10 dark:text-[#4edea3] dark:border-primary/30',
    dot: 'bg-primary',
  },
  in_escrow: {
    label: 'Secure Payment',
    cls: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/10 dark:text-blue-400 dark:border-blue-500/30',
    dot: 'bg-blue-500',
  },
  commission_held: {
    label: 'Payment Pending',
    cls: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/30',
    dot: 'bg-amber-500',
  },
  pending: {
    label: 'Pending',
    cls: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/30',
    dot: 'bg-amber-500',
  },
  failed: {
    label: 'Failed',
    cls: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/30',
    dot: 'bg-rose-500',
  },
  refunded: {
    label: 'Refunded',
    cls: 'bg-zinc-100 text-zinc-600 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-400 dark:border-zinc-700',
    dot: 'bg-zinc-400',
  },
};

// Tabs map to real statuses. 'active' = money moving but not yet disbursed.
type TabKey = 'all' | 'active' | 'escrow' | 'flagged';
const TAB_STATUSES: Record<TabKey, string[]> = {
  all: [],
  active: ['released'],
  escrow: ['in_escrow', 'commission_held'],
  flagged: ['failed', 'refunded'],
};

const MUTED = 'text-xs text-zinc-500 dark:text-zinc-400';
const TH = 'px-5 py-3 text-left text-[11px] font-semibold text-zinc-500 dark:text-zinc-400';

function initialsOf(name: string | null | undefined, email?: string): string {
  const src = name?.trim() || email?.split('@')[0] || '?';
  const parts = src.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function ManagedCollectionsPage() {
  const copyText = useTranslations();

  const [items, setItems] = useState<ManagedTxn[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<TabKey>('all');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // Pull every managed transaction (no status filter) so tabs + KPIs can
      // slice client-side across the real status set.
      const res = await fetch('/api/wallet/managed', { cache: 'no-store' });
      if (!res.ok) throw new Error(`Failed to load collections (${res.status})`);
      const json = await res.json();
      setItems(json?.items ?? []);
    } catch (e) {
      setError((e as Error).message ?? 'Could not load managed collections');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Normalize once
  const rows = useMemo(
    () =>
      items.map((t) => {
        const gross = toNaira(t.amount);
        const emFee = toNaira(t.platformFee) + toNaira(t.agentCommission);
        const landlordSplit = t.payeeAmount !== null ? toNaira(t.payeeAmount) : gross - emFee;
        return { t, gross, emFee, landlordSplit };
      }),
    [items]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const statuses = TAB_STATUSES[tab];
    return rows.filter(({ t }) => {
      const matchesTab = statuses.length === 0 || statuses.includes(t.status);
      const matchesQuery =
        !q ||
        [
          t.reference,
          t.paystackRef,
          t.listing?.title,
          t.payer?.fullName,
          t.payer?.email,
          t.payee?.fullName,
          t.payee?.email,
        ]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q));
      return matchesTab && matchesQuery;
    });
  }, [rows, query, tab]);

  const tabCounts = useMemo(() => {
    const c: Record<TabKey, number> = { all: rows.length, active: 0, escrow: 0, flagged: 0 };
    for (const { t } of rows) {
      for (const key of ['active', 'escrow', 'flagged'] as TabKey[]) {
        if (TAB_STATUSES[key].includes(t.status)) c[key] += 1;
      }
    }
    return c;
  }, [rows]);

  // KPIs from real money
  const kpis = useMemo(() => {
    let collected = 0,
      escrow = 0,
      disbursed = 0,
      emFees = 0;
    for (const { t, gross, emFee, landlordSplit } of rows) {
      if (t.status === 'released') {
        collected += gross;
        disbursed += landlordSplit;
        emFees += emFee;
      } else if (t.status === 'in_escrow' || t.status === 'commission_held') {
        escrow += gross;
      }
    }
    return { collected, escrow, disbursed, emFees };
  }, [rows]);

  const exportCsv = () => {
    const header = [
      'Reference',
      'Property',
      'Tenant',
      'Landlord',
      'Gross',
      'Landlord Split',
      'EM Fee',
      'Status',
      'Date',
    ];
    const csvRows = filtered.map(({ t, gross, landlordSplit, emFee }) => [
      t.reference ?? t.paystackRef ?? t.id.slice(0, 8),
      t.listing?.title ?? '',
      t.payer?.fullName ?? '',
      t.payee?.fullName ?? '',
      gross,
      landlordSplit,
      emFee,
      t.status,
      t.paidAt ?? t.createdAt,
    ]);
    downloadCsv('collections-audit', [header, ...csvRows]);
  };
  if (loading) return <Loading />;
  if (error) return <Failure message={error} retry={load} />;
  return (
    <div className="ef">
      <Heading
        title="Rent collections"
        description="Follow rent payments from escrow to landlord payout."
      >
        <ExportButton disabled={!filtered.length} onClick={exportCsv} />
        <Link className="ef-btn ef-primary" href={base + '/disbursements'}>
          <Wallet />
          Disburse funds
        </Link>
      </Heading>
      <section className="ef-metrics" aria-label="Collection summary">
        <Metric
          icon={TrendingUp}
          label="Disbursed"
          value={compactNgn(kpis.disbursed)}
          hint="Paid to landlords"
        />
        <Metric
          icon={Lock}
          label={copyText('operations.inEscrow')}
          value={compactNgn(kpis.escrow)}
          hint="Awaiting release"
          tone="warning"
        />
        <Metric
          icon={CheckCircle2}
          label="Gross collected"
          value={compactNgn(kpis.collected)}
          hint="Before fees on released payments"
        />
        <Metric
          icon={PiggyBank}
          label="Fees"
          value={compactNgn(kpis.emFees)}
          hint="Platform and agent fees"
        />
      </section>
      <section className="ef-panel">
        <div className="ef-tools">
          <SearchBox
            value={query}
            onChange={setQuery}
            placeholder="Search reference, property or name"
          />
          <Filters<TabKey>
            value={tab}
            onChange={setTab}
            options={[
              ['all', 'All', tabCounts.all],
              ['active', 'Disbursed', tabCounts.active],
              ['escrow', 'In escrow', tabCounts.escrow],
              ['flagged', 'Flagged', tabCounts.flagged],
            ]}
          />
        </div>
        {!filtered.length ? (
          <Empty
            icon={Wallet}
            title="No rent collections yet"
            reset={
              rows.length
                ? () => {
                    setQuery('');
                    setTab('all');
                  }
                : undefined
            }
          >
            <p>Rent payments for your managed properties will appear here when tenants pay.</p>
            <Link className="ef-btn" href={base + '/billing'}>
              {copyText('workspace.viewInvoices')}
            </Link>
          </Empty>
        ) : (
          <div className="ef-scroll">
            <table data-records="" className="w-full text-left">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-800/40">
                  <th className={TH}>{copyText('common.reference')}</th>
                  <th className={TH}>{copyText('common.property')}</th>
                  <th className={TH}>Tenant → Landlord</th>
                  <th className={`${TH} text-right`}>{copyText('operations.gross')}</th>
                  <th className={`${TH} text-right`}>Landlord share</th>
                  <th className={`${TH} text-right`}>Fees</th>
                  <th className={`${TH} text-center`}>{copyText('common.status')}</th>
                  <th className={`${TH} text-right`}>{copyText('common.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 text-sm dark:divide-zinc-800">
                {filtered.map(({ t, gross, landlordSplit, emFee }) => {
                  const meta = STATUS_META[t.status] ?? STATUS_META.pending;
                  return (
                    <tr
                      key={t.id}
                      className="group transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/40"
                    >
                      <td data-label="Reference" className="whitespace-nowrap px-5 py-3">
                        <div className="font-mono text-sm font-medium text-primary dark:text-[#4edea3]">
                          {t.reference ?? t.paystackRef ?? t.id.slice(0, 8).toUpperCase()}
                        </div>
                        <div className={MUTED}>{t.type}</div>
                      </td>
                      <td data-label="Property" className="px-5 py-3">
                        <div className="text-sm font-medium text-zinc-900 dark:text-white">
                          {t.listing?.title ?? '—'}
                        </div>
                        <div className={`truncate ${MUTED}`}>{t.listing?.area ?? '—'}</div>
                      </td>
                      <td data-label="Tenant → Landlord" className="px-5 py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-[var(--sovereign-hover)] dark:text-[#4edea3]">
                            {initialsOf(t.payer?.fullName, t.payer?.email)}
                          </div>
                          <div className="flex min-w-0 flex-col">
                            <span className="truncate text-sm font-medium text-zinc-900 dark:text-white">
                              {t.payer?.fullName ?? copyText('common.payer')}
                            </span>
                            <span className={`truncate ${MUTED}`}>
                              → {t.payee?.fullName ?? copyText('operations.payee')}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td
                        data-label="Gross"
                        className="whitespace-nowrap px-5 py-3 text-right font-mono text-sm font-semibold text-zinc-900 dark:text-white"
                      >
                        {ngn(gross)}
                      </td>
                      <td
                        data-label="Landlord share"
                        className="whitespace-nowrap px-5 py-3 text-right"
                      >
                        <div className="font-mono text-sm font-medium text-primary dark:text-[#4edea3]">
                          {ngn(landlordSplit)}
                        </div>
                        <div className={MUTED}>to {t.payee?.fullName ?? 'landlord'}</div>
                      </td>
                      <td
                        data-label="Fees"
                        className="whitespace-nowrap px-5 py-3 text-right font-mono text-sm text-zinc-700 dark:text-zinc-300"
                      >
                        {ngn(emFee)}
                      </td>
                      <td data-label="Status" className="whitespace-nowrap px-5 py-3 text-center">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${meta.cls}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
                          {meta.label}
                        </span>
                      </td>
                      <td data-label="Actions" className="whitespace-nowrap px-5 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Link
                            href={`/api/payments/transactions/${t.id}/receipt`}
                            title={copyText('workflow.receipt')}
                            className="rounded-lg p-1.5 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-primary dark:hover:bg-zinc-800"
                          >
                            <Eye className="h-[18px] w-[18px]" />
                          </Link>
                          {t.type === 'rent' && t.status === 'in_escrow' && (
                            <Link
                              href={`/dashboard/estate-manager/disbursements?source=${encodeURIComponent(t.id)}`}
                              title="Disburse this collection"
                              className="rounded-lg border border-zinc-200 px-2 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-50 dark:border-zinc-700 dark:text-emerald-300 dark:hover:bg-emerald-950/40"
                            >
                              Disburse
                            </Link>
                          )}
                          {t.payer?.email && (
                            <a
                              href={`mailto:${t.payer.email}`}
                              title="Contact payer"
                              className="rounded-lg p-1.5 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-primary dark:hover:bg-zinc-800"
                            >
                              <Send className="h-[18px] w-[18px]" />
                            </a>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {rows.length > 0 && (
          <footer className="ef-footer">
            {copyText('common.showing')} {filtered.length} of {rows.length} collections
          </footer>
        )}
      </section>
    </div>
  );
}
