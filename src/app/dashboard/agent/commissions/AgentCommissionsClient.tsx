'use client';
import { useTranslations } from 'next-intl';
import { AgentPageHeader, AgentSummary, AgentStatCard, Blank, ClearResults } from '../_lib/operations';
import { account as ui, Records, Balance } from '../_lib/account';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  BadgeCheck,
  Lock,
  Percent,
  Download,
  Receipt,
  CheckCircle2,
  Clock,
  ArrowRight,
  ArrowUpRight,
} from 'lucide-react';
import {
  FinanceStatus,
  FinanceSearch,
  FinanceSelect,
  FinanceTabs,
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
  paid: 'Released',
  escrow: 'Pending payout',
  pending: 'Accruing',
};

export default function AgentCommissionsClient({ summary, agreements, transactions }: Props) {
  const copyText = useTranslations();

  const [tab, setTab] = useState('all');
  const [period, setPeriod] = useState('30');
  const [query, setQuery] = useState('');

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
      const status: CommissionRow['status'] = explicit.some(
        (t) => t.agentCommissionStatus === 'released',
      )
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

      if (!q) return true;
      return (
        r.deal.toLowerCase().includes(q) ||
        r.client.toLowerCase().includes(q) ||
        (r.escrowRef?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [periodRows, tab, query]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const visible = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const filteredTotal = filtered.reduce((s, r) => s + r.amount, 0);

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
    <div className={ui.page}>
      <AgentPageHeader
        title={copyText('operations.commissions')}
        description="Track commission earnings and payouts across your deals."
        actions={
          <FinanceButton onClick={exportCsv} disabled={!filtered.length}>
            <Download size={16} /> {copyText('common.exportCsv')}
          </FinanceButton>
        }
      />
      <div className={ui.overview}>
        <div>
          <Balance label={copyText('workflow.wallet')} amount={naira(summary.walletBalance)}>
            <Link href="/dashboard/agent/withdrawals">
              {summary.walletLocked ? 'Review withdrawals' : copyText('workspace.withdrawFunds')} <ArrowUpRight size={16} />
            </Link>
            <Link href="/dashboard/agent/profile">{copyText('navigation.settings')}</Link>
          </Balance>
          <div className={ui.trio}>
            <AgentSummary label="Commission totals">
              <AgentStatCard
                label="Total commission"
                value={naira(summary.commissionEntitled)}
                sublabel={`${summary.commissionCount} settled deal${summary.commissionCount === 1 ? '' : 's'}`}
                icon={<Percent />}
              />
              <AgentStatCard
                label={copyText('common.released')}
                value={naira(summary.commissionReleased)}
                sublabel="From settled deals"
                icon={<BadgeCheck />}
              />
              <AgentStatCard
                label="On hold"
                value={naira(summary.commissionHeld)}
                sublabel="Awaiting release"
                icon={<Lock />}
                accent="amber"
              />
            </AgentSummary>
          </div>
        </div>
      </div>
      <Records
        title="Commission activity"
        action={
          <FinanceSelect
            ariaLabel="Reporting period"
            value={period}
            onChange={(value) => {
              setPeriod(value);
              setPage(1);
            }}
            options={[
              { value: '30', label: 'Last 30 days' },
              { value: 'all', label: 'All time' },
            ]}
          />
        }
      >
        {rows.length > 0 && (
          <div className={ui.filters}>
            <FinanceTabs
              active={tab}
              onChange={(v) => {
                setTab(v);
                setPage(1);
              }}
              tabs={[
                { value: 'all', label: 'All', count: counts.all },
                { value: 'paid', label: 'Released', count: counts.paid },
                { value: 'escrow', label: 'Pending payout', count: counts.escrow },
                { value: 'pending', label: 'Accruing', count: counts.pending },
              ]}
            />
            <div>
              <FinanceSearch
                value={query}
                onChange={(v) => {
                  setQuery(v);
                  setPage(1);
                }}
                placeholder="Search deals, clients or references"
              />
            </div>
          </div>
        )}
        {!rows.length ? (
          <Blank
            icon={Percent}
            title="No commissions yet"
            action={
              <Link className={ui.primary} href="/dashboard/agent/pipeline">
                {copyText('operations.viewDealPipeline')} <ArrowRight />
              </Link>
            }
          >
            Commissions will appear here when you have a deal with a recorded amount.
          </Blank>
        ) : !visible.length ? (
          <ClearResults
            reset={() => {
              setTab('all');
              setQuery('');
              setPeriod('all');
              setPage(1);
            }}
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <FinanceTableHead>
                  <FinanceTh>{copyText('operations.deal')}</FinanceTh>
                  <FinanceTh>{copyText('common.client')}</FinanceTh>
                  <FinanceTh>Payment reference</FinanceTh>
                  <FinanceTh align="right">Commission (NGN)</FinanceTh>
                  <FinanceTh>{copyText('operations.rate')}</FinanceTh>
                  <FinanceTh>{copyText('common.status')}</FinanceTh>
                  <FinanceTh>{copyText('common.date')}</FinanceTh>
                  <FinanceTh align="center">{copyText('common.actions')}</FinanceTh>
                </FinanceTableHead>
                <tbody className="divide-y divide-zinc-100 dark:divide-white/[0.06]">
                  {visible.map((r) => (
                    <FinanceTableRow key={r.id}>
                      <FinanceTd label={copyText('operations.deal')}>
                        <div className="max-w-[260px] truncate font-semibold text-zinc-900 dark:text-white">
                          {r.deal}
                        </div>
                        <div className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                          {r.id.slice(0, 12).toUpperCase()}
                        </div>
                      </FinanceTd>
                      <FinanceTd label={copyText('common.client')}>
                        <div className="max-w-[160px] truncate font-medium text-zinc-900 dark:text-white">
                          {r.client}
                        </div>
                      </FinanceTd>
                      <FinanceTd label="Payment reference">
                        <span className="font-mono text-[11px] text-zinc-700 dark:text-zinc-300">
                          {r.escrowRef ?? '—'}
                        </span>
                      </FinanceTd>
                      <FinanceTd label="Commission (NGN)" align="right">
                        <span className="font-mono text-sm font-bold text-primary dark:text-[#4edea3]">
                          {naira(r.amount)}
                        </span>
                      </FinanceTd>
                      <FinanceTd label={copyText('operations.rate')}>
                        <span className="inline-flex items-center gap-1 rounded-md bg-zinc-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-zinc-700 dark:bg-white/[0.06] dark:text-zinc-300">
                          <Percent className="h-3 w-3" /> {r.rate}
                        </span>
                      </FinanceTd>
                      <FinanceTd label={copyText('common.status')}>
                        <FinanceStatus tone={STATUS_TONE[r.status]}>
                          {r.status === 'paid' ? <CheckCircle2 className="h-3 w-3" /> : null}
                          {r.status === 'escrow' ? <Lock className="h-3 w-3" /> : null}
                          {r.status === 'pending' ? <Clock className="h-3 w-3" /> : null}
                          {STATUS_LABEL[r.status]}
                        </FinanceStatus>
                      </FinanceTd>
                      <FinanceTd label={copyText('common.date')}>
                        <span className="whitespace-nowrap text-zinc-600 dark:text-zinc-400">
                          {formatDate(r.date)}
                        </span>
                      </FinanceTd>
                      <FinanceTd label={copyText('common.actions')} align="center">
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
              )} of ${filtered.length} ${filtered.length === 1 ? 'commission' : 'commissions'} · ${naira(filteredTotal)} total`}
            />
          </>
        )}
      </Records>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className={ui.muted}>Commission estimates use 5% of the deal amount.</p>
        <Link href="/dashboard/agent/commission-ledger" className={ui.link}>
          Open commission ledger <ArrowRight />
        </Link>
      </div>
    </div>
  );
}
