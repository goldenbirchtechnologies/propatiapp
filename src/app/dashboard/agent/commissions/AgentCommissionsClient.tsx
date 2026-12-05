'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  TrendingUp,
  BadgeCheck,
  Lock,
  Percent,
  Scale,
  Download,
  Receipt,
  CheckCircle2,
  Clock,
  ArrowRight,
  Briefcase,
  ArrowUpRight,
  WalletCards,
  ShieldCheck,
  ChevronDown,
} from 'lucide-react';
import {
  FinancePage,
  FinanceHeader,
  FinanceStatCard,
  FinanceProgress,
  FinanceStatus,
  FinanceFilterBar,
  FinanceSearch,
  FinanceSelect,
  FinanceTabs,
  FinanceTableWrap,
  FinanceTableHead,
  FinanceTh,
  FinanceTd,
  FinanceTableRow,
  FinancePagination,
  FinanceButton,
  naira,
  formatDate,
  type FinanceStatusTone,
} from '@/components/financials/agent/AgentFinanceUI';
import type {
  AgentFinanceAgreement,
  AgentFinanceSummary,
  AgentFinanceTransaction,
} from '@/lib/agent-finance-data';

const PAGE_SIZE = 20;

type Props = {
  summary: AgentFinanceSummary;
  agreements: AgentFinanceAgreement[];
  transactions: AgentFinanceTransaction[];
};

type CommissionRow = {
  id: string;
  deal: string;
  client: string;
  amount: number;
  rate: string;
  date: string;
  status: 'paid' | 'escrow' | 'pending';
  escrowRef: string | null;
};

const STATUS_TONE: Record<CommissionRow['status'], FinanceStatusTone> = {
  paid: 'success',
  escrow: 'escrow',
  pending: 'pending',
};

const STATUS_LABEL: Record<CommissionRow['status'], string> = {
  paid: 'Paid Out',
  escrow: 'Pending Payout',
  pending: 'Accruing',
};

export default function AgentCommissionsClient({ summary, agreements, transactions }: Props) {
  const [tab, setTab] = useState('all');
  const [period, setPeriod] = useState('30');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);

  // Commission rows are derived from released deal consideration (5% standard
  // agency rate) on the agent's own agreements.
  const rows = useMemo<CommissionRow[]>(() => {
    const out: CommissionRow[] = [];

    for (const a of agreements) {
      const released = transactions.filter(
        (t) => t.status === 'released' && t.description?.includes(a.id),
      );
      const explicit = transactions.filter(
        (t) => t.status === 'released' && t.agentCommission > 0 && t.listingTitle === a.listingTitle,
      );

      const base =
        explicit.length > 0
          ? explicit.reduce((s, t) => s + t.amount, 0)
          : released.length > 0
            ? released.reduce((s, t) => s + t.amount, 0)
            : a.rentAmount;

      if (base <= 0) continue;

      const amount = base * 0.05;
      const status: CommissionRow['status'] =
        explicit.some((t) => t.agentCommissionStatus === 'released')
          ? 'paid'
          : explicit.some((t) => t.agentCommissionStatus === 'held') || explicit.length > 0
            ? 'escrow'
            : a.status === 'fully_signed' || a.status === 'landlord_signed'
              ? 'escrow'
              : 'pending';

      out.push({
        id: a.id,
        deal: `${a.type.replace(/_/g, ' ')} — ${a.listingTitle ?? 'Untitled mandate'}`,
        client: a.tenantName ?? a.landlordName ?? '—',
        amount,
        rate: '5%',
        date: a.createdAt,
        status,
        escrowRef: explicit[0]?.reference ?? null,
      });
    }

    return out.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [agreements, transactions]);

  const periodRows = useMemo(() => {
    if (period === 'all') return rows;
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    return rows.filter((r) => new Date(r.date).getTime() >= cutoff);
  }, [rows, period]);

  const counts = useMemo(() => {
    const c = { all: periodRows.length, paid: 0, escrow: 0, pending: 0 };
    for (const r of periodRows) c[r.status] += 1;
    return c;
  }, [periodRows]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return periodRows.filter((r) => {
      if (tab !== 'all' && r.status !== tab) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.deal.toLowerCase().includes(q) ||
        r.client.toLowerCase().includes(q) ||
        (r.escrowRef?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [periodRows, tab, statusFilter, query]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const visible = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const filteredTotal = filtered.reduce((s, r) => s + r.amount, 0);
  const paidTotal = filtered.filter((r) => r.status === 'paid').reduce((s, r) => s + r.amount, 0);
  const escrowTotal = filtered.filter((r) => r.status === 'escrow').reduce((s, r) => s + r.amount, 0);
  const paidPct = filteredTotal > 0 ? (paidTotal / filteredTotal) * 100 : 0;
  const escrowPct = filteredTotal > 0 ? (escrowTotal / filteredTotal) * 100 : 0;

  const exportCsv = () => {
    const header = ['Deal / Mandate', 'Client', 'Rate', 'Amount (NGN)', 'Status', 'Date', 'Escrow Ref'];
    const body = filtered.map((r) => [
      r.deal,
      r.client,
      r.rate,
      r.amount.toFixed(2),
      STATUS_LABEL[r.status],
      r.date,
      r.escrowRef ?? '',
    ]);
    const csv = [header, ...body]
      .map((cols) => cols.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `agent-commissions-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <FinancePage className="max-w-[1440px] space-y-5 bg-[#f7faf8] px-4 py-5 sm:px-6 lg:px-10 dark:bg-zinc-950">
      <FinanceHeader
        breadcrumb={['Finance', 'Rent & Payments', 'Brokerage Commissions Ledger']}
        title="Brokerage Commissions & Retainers"
        description="Track commission earnings, retainer deals and payout status across your active mandates."
        badges={
          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/20">Commission ledger</span>
        }
        actions={
          <>
            <FinanceSelect ariaLabel="Reporting period" value={period} onChange={(value) => { setPeriod(value); setPage(1); }} options={[{ value: '30', label: 'Last 30 days' }, { value: 'all', label: 'All time' }]} className="h-10 rounded-full bg-white px-4 text-sm dark:bg-zinc-900" />
            <FinanceButton variant="primary" onClick={exportCsv} className="h-10 rounded-full bg-[#087a55] px-4 shadow-none hover:bg-[#066344]"><Download className="h-4 w-4" /> Export CSV</FinanceButton>
          </>
        }
      />

      <div className="relative overflow-hidden rounded-2xl bg-[#073f32] px-5 py-5 text-white shadow-[0_10px_30px_rgba(7,63,50,0.14)] sm:px-7">
        <div className="absolute -right-12 -top-20 h-64 w-64 rounded-full border-[28px] border-emerald-300/10" />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-4"><div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-300/15 text-emerald-200"><ShieldCheck className="h-5 w-5" /></div><div><div className="flex flex-wrap items-center gap-2"><p className="text-sm font-semibold">Your trust wallet is active</p><span className="h-2 w-2 rounded-full bg-emerald-300" /></div><p className="mt-1 text-sm text-emerald-100/75">Available balance <span className="font-mono font-semibold text-white">{naira(summary.walletBalance)}</span></p><div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-emerald-100/75"><span>Auto-disbursement enabled</span><span>5% agency entitlement tracking</span></div></div></div>
          <Link href="/dashboard/agent/profile" className="inline-flex h-10 items-center justify-center gap-2 self-start rounded-full border border-emerald-200/40 px-4 text-xs font-semibold text-white transition hover:bg-white/10 lg:self-auto">View settings <ArrowUpRight className="h-3.5 w-3.5" /></Link>
        </div>
      </div>

      <div className="flex items-start gap-3 rounded-xl bg-emerald-50/80 px-4 py-3 text-xs text-emerald-950 dark:bg-emerald-500/10 dark:text-emerald-100">
        <Scale className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-300" />
        <p><span className="font-semibold">Agency commission:</span> fixed at 5.0% of transacted deal consideration pursuant to the Scale of Professional Charges and Lagos State Tenancy Law (Cap. L25, 2015).</p>
      </div>

      {/* Executive metric cards */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        <FinanceStatCard
          label="Total Commission Entitled"
          value={naira(summary.commissionEntitled)}
          hint={`${summary.commissionCount} settled deal${summary.commissionCount === 1 ? '' : 's'}`}
          tone="primary"
          icon={<Percent className="h-4 w-4" />}
          footer={
            <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-white/[0.08]">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary dark:text-[#4edea3]">
                <TrendingUp className="h-3.5 w-3.5" /> Live from released deals
              </span>
              <span className="font-mono text-xs text-zinc-600 dark:text-zinc-400">
                {summary.agreementCount} mandates
              </span>
            </div>
          }
        />

        <FinanceStatCard
          label="Disbursed & Realized"
          value={naira(summary.commissionReleased)}
          tone="primary"
          icon={<BadgeCheck className="h-4 w-4" />}
          footer={
            <div className="space-y-2 border-t border-zinc-200 pt-3 dark:border-white/[0.08]">
              <div className="flex items-center justify-between text-xs text-zinc-600 dark:text-zinc-400">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-primary" />
                  NIBSS / Mandate
                </span>
                <span className="font-mono">
                  {counts.paid} batch{counts.paid === 1 ? '' : 'es'}
                </span>
              </div>
              <FinanceProgress value={paidPct} />
            </div>
          }
        />

        <FinanceStatCard
          label="Pending Payouts & Releases"
          value={naira(summary.commissionHeld)}
          tone="amber"
          icon={<Lock className="h-4 w-4" />}
          footer={
            <div className="space-y-2 border-t border-zinc-200 pt-3 dark:border-white/[0.08]">
              <div className="flex items-center justify-between text-xs text-zinc-600 dark:text-zinc-400">
                <span className="inline-flex items-center gap-1.5">
                  <Receipt className="h-3.5 w-3.5" /> Awaiting title &amp; consent
                </span>
                <span className="font-mono">{counts.escrow} held</span>
              </div>
              <FinanceProgress value={escrowPct} tone="amber" />
            </div>
          }
        />
      </div>

      <FinanceFilterBar className="border-0 bg-transparent p-0 shadow-none">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <FinanceTabs
          active={tab}
          onChange={(v) => {
            setTab(v);
            setPage(1);
          }}
          tabs={[
            { value: 'all', label: 'All Commissions', count: counts.all },
            { value: 'paid', label: 'Paid Out', count: counts.paid },
            { value: 'escrow', label: 'Pending Payout', count: counts.escrow },
            { value: 'pending', label: 'Accruing', count: counts.pending },
          ]}
        />
        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-2 lg:pl-6">
          <FinanceSearch
            value={query}
            onChange={(v) => {
              setQuery(v);
              setPage(1);
            }}
            placeholder="Search mandate, client or payout ref..."
          />
          <FinanceSelect
            ariaLabel="Filter by status"
            value={statusFilter}
            onChange={(v) => {
              setStatusFilter(v);
              setPage(1);
            }}
            options={[
              { value: 'all', label: 'All Statuses' },
              { value: 'paid', label: 'Paid Out' },
              { value: 'escrow', label: 'Pending Payout' },
              { value: 'pending', label: 'Accruing' },
            ]}
            className="min-w-[160px]"
          />
          <button type="button" className="inline-flex h-10 items-center gap-2 rounded-full border border-zinc-200 bg-white px-4 text-xs font-semibold text-zinc-700 transition hover:border-emerald-300 hover:text-emerald-700 dark:border-white/[0.08] dark:bg-zinc-900 dark:text-zinc-300"><span className="h-2 w-2 rounded-full bg-emerald-500" /> Status <ChevronDown className="h-3.5 w-3.5" /></button>
        </div>
        </div>
      </FinanceFilterBar>

      <FinanceTableWrap>
        {visible.length === 0 ? (
          <div className="flex min-h-[320px] flex-col items-center justify-center px-5 py-12 text-center sm:min-h-[350px]">
            <div className="relative mb-5 flex h-20 w-20 items-center justify-center rounded-[26px] bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"><div className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-200"><Percent className="h-3.5 w-3.5" /></div><WalletCards className="h-9 w-9" strokeWidth={1.5} /></div>
            <h2 className="text-lg font-semibold tracking-tight text-zinc-950 dark:text-white">{rows.length ? 'No commissions match your filters' : 'No commissions yet'}</h2>
            <p className="mt-2 max-w-md text-sm leading-6 text-zinc-500 dark:text-zinc-400">{rows.length ? 'Try a different reporting period, status or search term.' : 'Your earnings will appear here once a mandate under your agency reaches a released transaction. Commissions accrue at the standard 5% agency rate.'}</p>
            {rows.length ? <button type="button" onClick={() => { setTab('all'); setQuery(''); setStatusFilter('all'); setPeriod('all'); setPage(1); }} className="mt-6 inline-flex h-11 items-center gap-2 rounded-full border border-zinc-200 bg-white px-5 text-sm font-semibold text-zinc-800 transition hover:border-emerald-300 dark:border-white/[0.08] dark:bg-zinc-900 dark:text-white">Clear filters</button> : <Link href="/dashboard/agent/pipeline" className="mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-[#087a55] px-5 text-sm font-semibold text-white shadow-[0_8px_18px_rgba(8,122,85,0.2)] transition hover:bg-[#066344]"><Briefcase className="h-4 w-4" /> View Deal Pipeline <ArrowRight className="h-4 w-4" /></Link>}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <FinanceTableHead>
                  <FinanceTh>Deal / Mandate</FinanceTh>
                  <FinanceTh>Client</FinanceTh>
                  <FinanceTh>Secure Payment Reference</FinanceTh>
                  <FinanceTh align="right">Commission (NGN)</FinanceTh>
                  <FinanceTh>Rate</FinanceTh>
                  <FinanceTh>Status</FinanceTh>
                  <FinanceTh>Date</FinanceTh>
                  <FinanceTh align="center">Actions</FinanceTh>
                </FinanceTableHead>
                <tbody className="divide-y divide-zinc-100 dark:divide-white/[0.06]">
                  {visible.map((r) => (
                    <FinanceTableRow key={r.id}>
                      <FinanceTd>
                        <div className="max-w-[260px] truncate font-semibold text-zinc-900 dark:text-white">
                          {r.deal}
                        </div>
                        <div className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                          {r.id.slice(0, 12).toUpperCase()}
                        </div>
                      </FinanceTd>
                      <FinanceTd>
                        <div className="max-w-[160px] truncate font-medium text-zinc-900 dark:text-white">
                          {r.client}
                        </div>
                      </FinanceTd>
                      <FinanceTd>
                        <span className="font-mono text-[11px] text-zinc-700 dark:text-zinc-300">
                          {r.escrowRef ?? '—'}
                        </span>
                      </FinanceTd>
                      <FinanceTd align="right">
                        <span className="font-mono text-sm font-bold text-primary dark:text-[#4edea3]">
                          {naira(r.amount)}
                        </span>
                      </FinanceTd>
                      <FinanceTd>
                        <span className="inline-flex items-center gap-1 rounded-md bg-zinc-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-zinc-700 dark:bg-white/[0.06] dark:text-zinc-300">
                          <Percent className="h-3 w-3" /> {r.rate}
                        </span>
                      </FinanceTd>
                      <FinanceTd>
                        <FinanceStatus tone={STATUS_TONE[r.status]}>
                          {r.status === 'paid' ? <CheckCircle2 className="h-3 w-3" /> : null}
                          {r.status === 'escrow' ? <Lock className="h-3 w-3" /> : null}
                          {r.status === 'pending' ? <Clock className="h-3 w-3" /> : null}
                          {STATUS_LABEL[r.status]}
                        </FinanceStatus>
                      </FinanceTd>
                      <FinanceTd>
                        <span className="whitespace-nowrap text-zinc-600 dark:text-zinc-400">
                          {formatDate(r.date)}
                        </span>
                      </FinanceTd>
                      <FinanceTd align="center">
                        <Link
                          href={`/dashboard/agent/commission-ledger?ref=${encodeURIComponent(r.escrowRef ?? r.id)}`}
                          className="inline-block rounded p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-white/[0.06] dark:hover:text-white"
                          title="View ledger entry"
                        >
                          <Receipt className="h-4 w-4" />
                        </Link>
                      </FinanceTd>
                    </FinanceTableRow>
                  ))}
                </tbody>
              </table>
            </div>
            <FinancePagination
              page={safePage}
              pageCount={pageCount}
              onPage={setPage}
              summary={`Showing ${(safePage - 1) * PAGE_SIZE + 1} to ${Math.min(
                safePage * PAGE_SIZE,
                filtered.length,
              )} of ${filtered.length} commissions · ${naira(filteredTotal)} total`}
            />
          </>
        )}
      </FinanceTableWrap>

      {/* Footer cross-links */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-white/[0.08] dark:bg-zinc-900">
        <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-600 dark:text-zinc-400">
          <span>
            Entitled:{' '}
            <span className="font-mono font-semibold text-zinc-900 dark:text-white">
              {naira(summary.commissionEntitled)}
            </span>
          </span>
          <span className="text-zinc-300 dark:text-zinc-700">•</span>
          <span>
            Realized:{' '}
            <span className="font-mono font-semibold text-primary dark:text-[#4edea3]">
              {naira(summary.commissionReleased)}
            </span>
          </span>
          <span className="text-zinc-300 dark:text-zinc-700">•</span>
          <span>
            Held:{' '}
            <span className="font-mono font-semibold text-amber-600 dark:text-amber-400">
              {naira(summary.commissionHeld)}
            </span>
          </span>
        </div>
        <Link
          href="/dashboard/agent/commission-ledger"
          className="inline-flex items-center gap-1 text-xs font-semibold text-primary dark:text-[#4edea3] hover:underline"
        >
          Open commission ledger <ArrowRight className="h-3 w-3" />
        </Link>
      </div>
    </FinancePage>
  );
}
