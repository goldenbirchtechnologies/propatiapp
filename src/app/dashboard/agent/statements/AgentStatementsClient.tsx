'use client';
import { useTranslations } from 'next-intl';
import { AgentPageHeader, AgentSummary, AgentStatCard, Blank, ClearResults } from '../_lib/operations';
import { account as ui, Records } from '../_lib/account';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  Wallet,
  Receipt,
  Download,
  Printer,
  RefreshCw,
  FileBarChart,
  Landmark,
  ArrowDownLeft,
} from 'lucide-react';
import {
  FinanceSearch,
  FinanceSelect,
  FinanceTableHead,
  FinanceTh,
  FinanceTd,
  FinanceTableRow,
  FinancePagination,
  FinanceButton,
  naira,
  formatDate,
} from '@/components/financials/agent/AgentFinanceUI';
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

type StatementRow = {
  key: string;
  date: string;
  reference: string;
  description: string;
  category: string;
  channel: string;
  inflow: number;
  outflow: number;
  runningBalance: number;
};

export default function AgentStatementsClient({ summary, platformTxns, walletTxns }: Props) {
  const copyText = useTranslations();

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [period, setPeriod] = useState('90');
  const [page, setPage] = useState(1);

  /**
   * Build the statement chronologically so the running balance is a true
   * ledger balance rather than a per-row wallet snapshot.
   */
  const rows = useMemo<StatementRow[]>(() => {
    const events: Array<{
      key: string;
      date: string;
      reference: string;
      description: string;
      category: string;
      channel: string;
      amount: number;
      isCredit: boolean;
    }> = [];

    for (const t of platformTxns) {
      const isCredit = t.status !== 'failed' && t.status !== 'refunded';
      events.push({
        key: `p-${t.id}`,
        date: t.paidAt ?? t.createdAt,
        reference: t.reference ?? t.id.slice(0, 12).toUpperCase(),
        description:
          t.description ??
          (t.type === 'rent'
            ? 'Rent inflow'
            : t.type === 'caution'
              ? 'Caution deposit'
              : t.type === 'sale'
                ? 'Sale consideration'
                : t.type === 'short_let'
                  ? 'Short-let booking'
                  : 'Payment record'),
        category:
          t.type === 'rent'
            ? 'Gross Commission & Inflows'
            : t.type === 'caution'
              ? 'Operating Disbursements & Fees'
              : t.type === 'sale'
                ? 'Gross Commission & Inflows'
                : t.type === 'short_let'
                  ? 'Gross Commission & Inflows'
                  : 'Operating Disbursements & Fees',
        channel: t.payeeAmount !== null ? 'Paystack Escrow Split' : 'Paystack Direct',
        amount: t.amount,
        isCredit,
      });
    }

    for (const t of walletTxns) {
      const isCredit = t.type !== 'withdrawal' && t.type !== 'transfer';
      events.push({
        key: `w-${t.id}`,
        date: t.createdAt,
        reference: t.reference ?? t.id.slice(0, 12).toUpperCase(),
        description: t.description ?? t.type.replace(/_/g, ' '),
        category:
          t.type === 'deposit' || t.type === 'escrow_credit'
            ? 'Gross Commission & Inflows'
            : t.type === 'adjustment' && t.fee > 0
              ? 'Statutory Tax Withheld'
              : 'Operating Disbursements & Fees',
        channel: t.channel ?? 'paystack',
        amount: t.amount,
        isCredit,
      });
    }

    events.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    // Walk forward from the opening balance implied by the first wallet record.
    const opening =
      walletTxns.length > 0
        ? walletTxns.reduce((min, t) => Math.min(min, t.openingBalance), Infinity)
        : 0;
    let running = Number.isFinite(opening) ? opening : 0;

    return events.map((e) => {
      running += e.isCredit ? e.amount : -e.amount;
      return {
        key: e.key,
        date: e.date,
        reference: e.reference,
        description: e.description,
        category: e.category,
        channel: e.channel,
        inflow: e.isCredit ? e.amount : 0,
        outflow: e.isCredit ? 0 : e.amount,
        runningBalance: running,
      };
    });
  }, [platformTxns, walletTxns]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const cutoff = period === 'all' ? 0 : Date.now() - Number(period) * 86400000;
    return rows.filter((r) => {
      if (cutoff && new Date(r.date).getTime() < cutoff) return false;
      if (category !== 'all' && r.category !== category) return false;
      if (!q) return true;
      return (
        r.reference.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.channel.toLowerCase().includes(q)
      );
    });
  }, [rows, category, period, query]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const visible = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const grossInflows = filtered.reduce((s, r) => s + r.inflow, 0);
  const creditCount = filtered.filter((r) => r.inflow > 0).length;
  const operatingFees = filtered
    .filter((r) => r.category === 'Operating Disbursements & Fees')
    .reduce((s, r) => s + r.outflow, 0);
  const statutoryWithheld = filtered
    .filter((r) => r.category === 'Statutory Tax Withheld')
    .reduce((s, r) => s + r.outflow, 0);
  const netRealized = grossInflows - operatingFees - statutoryWithheld;

  const exportCsv = () => {
    const header = [
      'Date',
      'Reference',
      'Description',
      'Category',
      'Channel',
      'Inflow (NGN)',
      'Outflow (NGN)',
      'Balance (NGN)',
    ];
    const body = filtered.map((r) => [
      r.date,
      r.reference,
      r.description,
      r.category,
      r.channel,
      r.inflow.toFixed(2),
      r.outflow.toFixed(2),
      r.runningBalance.toFixed(2),
    ]);
    const csv = [header, ...body]
      .map((cols) => cols.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `agent-financial-statement-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className={ui.page}>
      <AgentPageHeader
        title={copyText('navigation.statements')}
        description="Review credits, deductions and running balances for the selected period."
        actions={
          <>
            <FinanceButton aria-label="Refresh statement" onClick={() => window.location.reload()}>
              <RefreshCw size={16} />
            </FinanceButton>
            <FinanceButton disabled={!filtered.length} onClick={exportCsv}>
              <Download size={16} /> {copyText('common.exportCsv')}
            </FinanceButton>
            <FinanceButton variant="primary" disabled={!filtered.length} onClick={() => window.print()}>
              <Printer size={16} /> {copyText('operations.printSavePDF')}
            </FinanceButton>
          </>
        }
      />
      <AgentSummary label="Statement totals">
        <AgentStatCard
          label="Gross inflows"
          value={naira(grossInflows)}
          sublabel={`${creditCount} credit${creditCount === 1 ? '' : 's'}`}
          icon={<ArrowDownLeft />}
        />
        <AgentStatCard
          label="Disbursements & fees"
          value={naira(operatingFees)}
          sublabel="Operating deductions"
          icon={<Wallet />}
        />
        <AgentStatCard
          label="Tax withheld"
          value={naira(statutoryWithheld)}
          sublabel="Tax deductions"
          icon={<Receipt />}
          accent="amber"
        />
        <AgentStatCard
          label="Net earnings"
          value={naira(netRealized)}
          sublabel="After fees and tax"
          icon={<Landmark />}
        />
      </AgentSummary>
      <Records
        title="Account activity"
        action={
          <FinanceSelect
            ariaLabel="Filter by period"
            value={period}
            onChange={(v) => {
              setPeriod(v);
              setPage(1);
            }}
            options={[
              { value: '30', label: 'Last 30 days' },
              { value: '90', label: 'Last 90 days' },
              { value: '365', label: 'Last 365 days' },
              { value: 'all', label: 'All time' },
            ]}
            className="min-w-[150px]"
          />
        }
      >
        {rows.length > 0 && (
          <div className={ui.filters}>
            <div>
              <FinanceSearch
                value={query}
                onChange={(v) => {
                  setQuery(v);
                  setPage(1);
                }}
                placeholder="Search by reference, description or channel"
              />
              <FinanceSelect
                ariaLabel="Filter by category"
                value={category}
                onChange={(v) => {
                  setCategory(v);
                  setPage(1);
                }}
                options={[
                  { value: 'all', label: 'All Categories' },
                  { value: 'Gross Commission & Inflows', label: 'Gross Commission & Inflows' },
                  { value: 'Operating Disbursements & Fees', label: 'Operating Disbursements & Fees' },
                  { value: 'Statutory Tax Withheld', label: 'Statutory Tax Withheld' },
                ]}
                className="min-w-[220px]"
              />

              <FinanceButton
                variant="ghost"
                onClick={() => {
                  setQuery('');
                  setCategory('all');
                  setPeriod('90');
                  setPage(1);
                }}
              >
                <RefreshCw className="h-3.5 w-3.5" /> {copyText('common.reset')}
              </FinanceButton>
            </div>
          </div>
        )}
        {!rows.length ? (
          <Blank
            icon={FileBarChart}
            title="No statement entries yet"
            action={
              <Link className={ui.primary} href="/dashboard/agent/payments">
                View payment records
              </Link>
            }
          >
            Credits and debits from payments and wallet transactions will appear here.
          </Blank>
        ) : !visible.length ? (
          <ClearResults
            reset={() => {
              setQuery('');
              setCategory('all');
              setPeriod('all');
              setPage(1);
            }}
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <FinanceTableHead>
                  <FinanceTh>{copyText('operations.dateReference')}</FinanceTh>
                  <FinanceTh>{copyText('common.description')}</FinanceTh>
                  <FinanceTh>{copyText('common.category')}</FinanceTh>
                  <FinanceTh>{copyText('common.channel')}</FinanceTh>
                  <FinanceTh align="right">Credit (NGN)</FinanceTh>
                  <FinanceTh align="right">Debit (NGN)</FinanceTh>
                  <FinanceTh align="right">Balance (NGN)</FinanceTh>
                </FinanceTableHead>
                <tbody className="divide-y divide-zinc-100 dark:divide-white/[0.06]">
                  {visible.map((r) => (
                    <FinanceTableRow key={r.key}>
                      <FinanceTd label={copyText('operations.dateReference')}>
                        <div className="whitespace-nowrap font-medium text-zinc-900 dark:text-white">
                          {formatDate(r.date)}
                        </div>
                        <div className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                          {r.reference}
                        </div>
                      </FinanceTd>
                      <FinanceTd label={copyText('common.description')}>
                        <div className="max-w-[240px] truncate text-zinc-700 dark:text-zinc-300">
                          {r.description}
                        </div>
                      </FinanceTd>
                      <FinanceTd label={copyText('common.category')}>
                        <span className="inline-flex items-center rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-semibold text-zinc-700 dark:bg-white/[0.06] dark:text-zinc-300">
                          {r.category}
                        </span>
                      </FinanceTd>
                      <FinanceTd label={copyText('common.channel')}>
                        <div className="flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-full bg-primary" />
                          <span className="font-mono text-[11px] text-zinc-700 dark:text-zinc-300">
                            {r.channel}
                          </span>
                        </div>
                      </FinanceTd>
                      <FinanceTd label="Credit (NGN)" align="right">
                        <span className="font-mono font-semibold text-primary dark:text-[#4edea3]">
                          {r.inflow > 0 ? `+${naira(r.inflow)}` : '—'}
                        </span>
                      </FinanceTd>
                      <FinanceTd label="Debit (NGN)" align="right">
                        <span className="font-mono font-semibold text-zinc-900 dark:text-white">
                          {r.outflow > 0 ? `−${naira(r.outflow)}` : '—'}
                        </span>
                      </FinanceTd>
                      <FinanceTd label="Balance (NGN)" align="right">
                        <span className="font-mono font-bold text-zinc-900 dark:text-white">
                          {naira(r.runningBalance)}
                        </span>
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
              )} of ${filtered.length} ${filtered.length === 1 ? 'statement line' : 'statement lines'} · closing ${naira(
                visible.length ? visible[visible.length - 1].runningBalance : 0,
              )}`}
            />
          </>
        )}
      </Records>
      <p className={ui.muted}>
        Current wallet balance{' '}
        <strong className="ml-1 text-[var(--ink)]">{naira(summary.walletBalance)}</strong>
      </p>
      <section className={ui.printStatement}>
        <h2>PropatiBox · Agent statement</h2>
        <p>
          {[
            period === 'all' ? 'All time' : `Last ${period} days`,
            category === 'all' ? null : category,
            query.trim(),
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
        <table>
          <thead>
            <tr>
              <th>{copyText('operations.dateReference')}</th>
              <th>{copyText('common.description')}</th>
              <th>Credit</th>
              <th>Debit</th>
              <th>Balance</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((row) => (
              <tr key={row.key}>
                <td>
                  {formatDate(row.date)}
                  <br />
                  {row.reference}
                </td>
                <td>
                  {row.description}
                  <br />
                  {row.category} · {row.channel}
                </td>
                <td>{row.inflow ? naira(row.inflow) : '—'}</td>
                <td>{row.outflow ? naira(row.outflow) : '—'}</td>
                <td>{naira(row.runningBalance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
