'use client';

import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Wallet,
  Lock,
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  Receipt,
  FileText,
  ArrowLeftRight,
  Percent,
  MessagesSquare,
} from 'lucide-react';
import {
  FinanceStatus,
  naira,
  formatDateTime,
  type FinanceStatusTone,
} from '@/components/financials/agent/AgentFinanceUI';
import {
  AgentPageHeader,
  AgentStatCard,
  AgentSummary,
  Blank,
  ClearResults,
  exportRecords,
  ops,
  Pagination,
  ToolbarSearch,
  ToolbarSelect,
} from '../_lib/operations';
import type {
  AgentFinanceSummary,
  AgentFinanceTransaction,
  AgentFinanceWalletTransaction,
} from '@/lib/agent-finance-data';

const PAGE_SIZE = 25;

type Props = {
  summary: AgentFinanceSummary;
  platformTxns: AgentFinanceTransaction[];
  walletTxns: AgentFinanceWalletTransaction[];
};

type Row = {
  key: string;
  reference: string;
  createdAt: string;
  counterparty: string | null;
  deal: string | null;
  category: string;
  channel: string;
  status: string;
  amount: number;
  direction: string;
};

const STATUS_TONE: Record<string, FinanceStatusTone> = {
  released: 'success',
  success: 'success',
  in_escrow: 'escrow',
  escrow_credit: 'escrow',
  commission_held: 'escrow',
  pending: 'pending',
  failed: 'error',
  refunded: 'neutral',
  reversed: 'neutral',
};

const STATUS_LABEL: Record<string, string> = {
  released: 'Released',
  success: 'Successful',
  in_escrow: 'In escrow',
  escrow_credit: 'Secure Payment',
  commission_held: 'Commission held',
  pending: 'Processing',
  failed: 'Failed',
  refunded: 'Refunded',
  reversed: 'Reversed',
};

const paymentCategory: Record<string, string> = {
  rent: 'Rent',
  caution: 'Caution deposit',
  sale: 'Sale',
  short_let: 'Short-let booking',
  subscription: 'Subscription',
  service_charge: 'Service charge',
};
const walletCategory: Record<string, string> = {
  deposit: 'Deposit',
  withdrawal: 'Withdrawal',
  transfer: 'Transfer',
  refund: 'Refund',
  adjustment: 'Adjustment',
  escrow_credit: 'Escrow credit',
};

export default function AgentCollectionsClient({ summary, platformTxns, walletTxns }: Props) {
  const copyText = useTranslations();

  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [channelFilter, setChannelFilter] = useState('all');
  const [page, setPage] = useState(1);

  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    for (const t of platformTxns) {
      out.push({
        key: `p-${t.id}`,
        reference: t.reference ?? t.id.slice(0, 12).toUpperCase(),
        createdAt: t.paidAt ?? t.createdAt,
        counterparty: t.payerName ?? t.payeeName,
        deal: t.listingTitle,
        category: paymentCategory[t.type] ?? t.type,
        channel: 'Platform payment',
        status: t.status,
        amount: t.amount,
        direction: '',
      });
    }
    for (const t of walletTxns) {
      out.push({
        key: `w-${t.id}`,
        reference: t.reference ?? t.id.slice(0, 12).toUpperCase(),
        createdAt: t.createdAt,
        counterparty: null,
        deal: null,
        category: walletCategory[t.type] ?? t.type,
        channel: t.channel || 'Wallet',
        status: t.status,
        amount: t.amount,
        direction:
          t.status === 'success' && t.openingBalance !== t.closingBalance
            ? t.closingBalance > t.openingBalance
              ? '+'
              : '−'
            : '',
      });
    }
    return out.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [platformTxns, walletTxns]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (typeFilter !== 'all' && r.category !== typeFilter) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (channelFilter !== 'all' && r.channel !== channelFilter) return false;
      if (!q) return true;
      return (
        r.reference.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        (r.counterparty?.toLowerCase().includes(q) ?? false) ||
        (r.deal?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [rows, typeFilter, statusFilter, channelFilter, query]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const visible = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const clearedVolume = filtered
    .filter((r) => r.status === 'released' || r.status === 'success')
    .reduce((s, r) => s + r.amount, 0);
  const clearedCount = filtered.filter(
    (r) => r.status === 'released' || r.status === 'success'
  ).length;

  function exportCsv(records: Row[]) {
    exportRecords('collections', [
      [
        'Reference',
        'Timestamp',
        'Counterparty',
        'Property',
        'Category',
        'Channel',
        'Status',
        'Amount (NGN)',
      ],
      ...records.map((r) => [
        r.reference,
        r.createdAt,
        r.counterparty || '',
        r.deal || '',
        r.category,
        r.channel,
        r.status,
        r.amount.toFixed(2),
      ]),
    ]);
  }

  const update = (change: (value: string) => void) => (value: string) => {
    change(value);
    setPage(1);
  };
  const choices = (key: 'category' | 'status' | 'channel', label: string) => [
    { value: 'all', label },
    ...Array.from(new Set(rows.map((r) => r[key])))
      .sort()
      .map((value) => ({ value, label: key === 'status' ? STATUS_LABEL[value] || value : value })),
  ];
  const reset = () => {
    setQuery('');
    setTypeFilter('all');
    setStatusFilter('all');
    setChannelFilter('all');
    setPage(1);
  };
  const amount = (n: number) => <span className={ops.money}>{naira(n)}</span>;
  return (
    <div className={ops.page}>
      <AgentPageHeader
        title={copyText('navigation.rentCollection')}
        description="Review property payments, wallet activity and payouts."
        actions={
          <>
            {!!rows.length && (
              <button
                className={ops.secondary}
                disabled={!filtered.length}
                onClick={() => exportCsv(filtered)}
              >
                <Download />
                {copyText('common.exportCsv')}
              </button>
            )}
            <Link href="/dashboard/agent/withdrawals" className={ops.primary}>
              <ArrowUpRight />
              {summary.walletLocked ? 'View withdrawals' : copyText('workspace.withdrawFunds')}
            </Link>
          </>
        }
      />
      <AgentSummary label="Wallet and payment summary">
        <AgentStatCard
          label={copyText('workflow.wallet')}
          value={amount(summary.walletBalance)}
          icon={<Wallet />}
          sublabel={summary.walletLocked ? 'Wallet locked' : undefined}
        />
        <AgentStatCard
          label="Held payments"
          value={amount(summary.pendingEscrow + summary.commissionHeld)}
          icon={<Lock />}
          accent="amber"
          sublabel="Escrow and commissions"
        />
        <AgentStatCard
          label="Money in"
          value={amount(summary.totalInflows)}
          icon={<ArrowDownLeft />}
          sublabel="Successful wallet credits"
        />
        <AgentStatCard
          label="Money out"
          value={amount(summary.totalOutflows)}
          icon={<ArrowUpRight />}
          sublabel="Withdrawals and transfers"
        />
      </AgentSummary>
      <section className={ops.panel} aria-label={copyText('workspace.transactions')}>
        {!rows.length ? (
          <Blank
            icon={ArrowLeftRight}
            title={copyText('workflow.emptyTransactions')}
            action={
              <Link href="/dashboard/agent/invoices" className={ops.link}>
                {copyText('workspace.viewInvoices')} <ArrowUpRight />
              </Link>
            }
          >
            Your recent rent payments and wallet activity will appear here.
          </Blank>
        ) : (
          <>
            <div className={ops.top}>
              <h2>
                {copyText('workspace.recentTransactions')}{' '}
                <span>
                  {filtered.length} of {rows.length}
                </span>
              </h2>
              <div className={ops.muted}>
                Cleared volume · {naira(clearedVolume)} ({clearedCount})
              </div>
            </div>
            <div className={ops.tools}>
              <ToolbarSearch
                value={query}
                onChange={update(setQuery)}
                placeholder={copyText('operations.searchTransactions')}
              />
              <ToolbarSelect
                ariaLabel="Transaction type"
                value={typeFilter}
                onChange={update(setTypeFilter)}
                options={choices('category', 'All types')}
              />
              <ToolbarSelect
                ariaLabel="Transaction status"
                value={statusFilter}
                onChange={update(setStatusFilter)}
                options={choices('status', 'All statuses')}
              />
              <ToolbarSelect
                ariaLabel="Payment channel"
                value={channelFilter}
                onChange={update(setChannelFilter)}
                options={choices('channel', 'All channels')}
              />
              {(query ||
                typeFilter !== 'all' ||
                statusFilter !== 'all' ||
                channelFilter !== 'all') && (
                <button className={ops.link} onClick={reset}>
                  {copyText('common.reset')}
                </button>
              )}
            </div>
            {!visible.length ? (
              <ClearResults reset={reset} />
            ) : (
              visible.map((row) => (
                <article className={ops.row} key={row.key}>
                  <div>
                    <h3>
                      {row.counterparty || row.category}
                      {row.deal && ' · ' + row.deal}
                    </h3>
                    <p>
                      {row.reference} · {formatDateTime(row.createdAt)}
                    </p>
                    <p>
                      {row.counterparty && row.category + ' · '}
                      {row.channel}
                    </p>
                  </div>
                  <FinanceStatus tone={STATUS_TONE[row.status] ?? 'neutral'}>
                    {STATUS_LABEL[row.status] ?? row.status}
                  </FinanceStatus>
                  <strong className="min-w-28 text-right">
                    {row.direction}
                    {naira(row.amount)}
                  </strong>
                  <div className="flex gap-3">
                    <Link
                      className={ops.link}
                      href={'/dashboard/agent/receipts?ref=' + encodeURIComponent(row.reference)}
                      aria-label={'View receipt for ' + row.reference}
                    >
                      <Receipt />
                      {copyText('workspace.receipt')}
                    </Link>
                    <button
                      className={ops.link}
                      title="Download transaction CSV"
                      aria-label={'Download transaction ' + row.reference}
                      onClick={() => exportCsv([row])}
                    >
                      <Download />
                    </button>
                  </div>
                </article>
              ))
            )}
            <Pagination page={safePage} pages={pageCount} change={setPage} />
            <div className={ops.footer}>
              <span>Total volume · {naira(filtered.reduce((sum, r) => sum + r.amount, 0))}</span>
              <span>Includes property payments and wallet movements</span>
            </div>
          </>
        )}
      </section>
      <nav className="flex flex-wrap gap-x-6 gap-y-1" aria-label="Finance shortcuts">
        <Link className={ops.link} href="/dashboard/agent/payments">
          <Wallet />
          {copyText('navigation.paymentRecords')}
        </Link>
        <Link className={ops.link} href="/dashboard/agent/commissions">
          <Percent />
          {copyText('operations.commissions')}
        </Link>
        {!!rows.length && (
          <Link className={ops.link} href="/dashboard/agent/invoices">
            <FileText />
            {copyText('navigation.invoices')}
          </Link>
        )}
        <Link className={ops.link} href="/dashboard/agent/statements">
          <FileText />
          {copyText('navigation.statements')}
        </Link>
        <Link className={ops.link} href="/dashboard/agent/receipts">
          <Receipt />
          {copyText('navigation.receipts')}
        </Link>
        <Link className={ops.link} href="/dashboard/agent/messages">
          <MessagesSquare />
          {copyText('common.contactSupport')}
        </Link>
      </nav>
    </div>
  );
}
