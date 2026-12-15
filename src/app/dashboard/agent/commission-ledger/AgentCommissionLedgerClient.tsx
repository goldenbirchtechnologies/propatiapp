'use client';
import { useTranslations } from 'next-intl';
import { AgentPageHeader, AgentSummary, AgentStatCard, Blank, ClearResults } from '../_lib/operations';
import { account as ui, Records } from '../_lib/account';
import { useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ArrowUpRight,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Download,
  FileText,
  Landmark,
  RefreshCw,
  Search,
  SlidersHorizontal,
  WalletCards,
  X,
} from 'lucide-react';
import {
  FinanceButton,
  FinancePagination,
  FinanceSearch,
  FinanceSelect,
  FinanceStatus,
  FinanceTableHead,
  FinanceTableRow,
  FinanceTd,
  FinanceTh,
  FinanceTabs,
  formatDate,
  naira,
  AGENT_FINANCE_LABEL,
  AGENT_FINANCE_MUTED,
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
type LedgerStatus =
  'accruing' | 'pending' | 'ready' | 'processing' | 'paid' | 'hold' | 'failed' | 'reversed';
type LedgerRow = {
  id: string;
  deal: string;
  propertyRef: string;
  client: string;
  transactionType: string;
  consideration: number;
  gross: number;
  net: number;
  rate: string;
  date: string;
  status: LedgerStatus;
  payoutRef: string | null;
  agreement: AgentFinanceAgreement;
};

const STATUS_LABEL: Record<LedgerStatus, string> = {
  accruing: 'Accruing',
  pending: 'Pending release',
  ready: 'Ready for payout',
  processing: 'Processing',
  paid: 'Paid',
  hold: 'On hold',
  failed: 'Failed',
  reversed: 'Reversed',
};
const STATUS_TONE: Record<LedgerStatus, FinanceStatusTone> = {
  accruing: 'neutral',
  pending: 'pending',
  ready: 'success',
  processing: 'escrow',
  paid: 'success',
  hold: 'pending',
  failed: 'error',
  reversed: 'error',
};

function currency(value: number) {
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 2,
  }).format(value);
}

function buildRows(
  agreements: AgentFinanceAgreement[],
  transactions: AgentFinanceTransaction[],
): LedgerRow[] {
  return agreements
    .flatMap((agreement) => {
      const matches = transactions.filter(
        (transaction) =>
          transaction.listingTitle === agreement.listingTitle ||
          transaction.description?.includes(agreement.id),
      );
      const transaction = matches.find((item) => item.agentCommission > 0) ?? matches[0];
      const consideration = transaction?.amount ?? agreement.rentAmount;
      const gross = transaction?.agentCommission || 0;
      if (consideration <= 0 && gross <= 0) return [];
      const statusValue = transaction?.agentCommissionStatus ?? transaction?.status ?? agreement.status;
      const status: LedgerStatus =
        statusValue === 'released'
          ? 'ready'
          : statusValue === 'held' || statusValue === 'commission_held'
            ? 'hold'
            : statusValue === 'failed'
              ? 'failed'
              : statusValue === 'reversed'
                ? 'reversed'
                : matches.length > 0
                  ? 'pending'
                  : 'accruing';
      return [
        {
          id: agreement.id,
          deal: agreement.listingTitle ?? 'Untitled deal',
          propertyRef: agreement.listingId
            ? agreement.listingId.slice(0, 12).toUpperCase()
            : agreement.id.slice(0, 12).toUpperCase(),
          client: agreement.tenantName ?? agreement.landlordName ?? 'Client not disclosed',
          transactionType: agreement.type.replace(/_/g, ' '),
          consideration,
          gross,
          net: gross,
          rate:
            gross > 0 && consideration > 0
              ? `${((gross / consideration) * 100).toFixed(2)}% recorded`
              : 'Agreement terms',
          date: transaction?.createdAt ?? agreement.createdAt,
          status,
          payoutRef: transaction?.reference ?? null,
          agreement,
        },
      ];
    })
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}

export default function AgentCommissionLedgerClient({ summary, agreements, transactions }: Props) {
  const copyText = useTranslations();

  const reference = useSearchParams().get('ref') ?? '';
  const [query, setQuery] = useState(reference);
  const [status, setStatus] = useState('all');
  const [type, setType] = useState('all');
  const [period, setPeriod] = useState('all');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<LedgerRow | null>(null);
  const rows = useMemo(() => buildRows(agreements, transactions), [agreements, transactions]);
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const now = new Date();
    return rows.filter((row) => {
      if (type !== 'all' && row.transactionType !== type) return false;
      if (period === '30' && new Date(row.date) < new Date(now.getTime() - 30 * 86400000)) return false;
      return (
        !q ||
        [row.deal, row.propertyRef, row.client, row.transactionType, row.payoutRef ?? '', row.id]
          .join(' ')
          .toLowerCase()
          .includes(q)
      );
    });
  }, [rows, query, type, period]);
  const isPending = (row: LedgerRow) => ['pending', 'accruing', 'hold'].includes(row.status);
  const filtered =
    status === 'all'
      ? matches
      : matches.filter((row) => (status === 'pending' ? isPending(row) : row.status === status));
  const counts = useMemo(
    () => ({
      all: matches.length,
      pending: matches.filter(isPending).length,
      ready: matches.filter((row) => row.status === 'ready').length,
      paid: matches.filter((row) => row.status === 'paid').length,
    }),
    [matches],
  );
  const totals = useMemo(
    () => ({
      earned: matches.reduce((sum, row) => sum + row.gross, 0),
      pending: matches.filter(isPending).reduce((sum, row) => sum + row.gross, 0),
      ready: matches.filter((row) => row.status === 'ready').reduce((sum, row) => sum + row.net, 0),
      paid: matches.filter((row) => row.status === 'paid').reduce((sum, row) => sum + row.net, 0),
    }),
    [matches],
  );
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const visible = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const types = Array.from(new Set(rows.map((row) => row.transactionType)));
  function resetFilters() {
    setQuery('');
    setStatus('all');
    setType('all');
    setPeriod('all');
    setPage(1);
  }
  function exportCsv() {
    const header = [
      'Deal / Property',
      'Property reference',
      'Client',
      'Transaction type',
      'Consideration (NGN)',
      'Rate / fee',
      'Gross commission (NGN)',
      'Net payable (NGN)',
      'Status',
      'Date',
      'Payout reference',
    ];
    const body = filtered.map((row) => [
      row.deal,
      row.propertyRef,
      row.client,
      row.transactionType,
      row.consideration.toFixed(2),
      row.rate,
      row.gross.toFixed(2),
      row.net.toFixed(2),
      STATUS_LABEL[row.status],
      row.date,
      row.payoutRef ?? '',
    ]);
    const csv = [header, ...body]
      .map((line) => line.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `commission-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className={ui.page}>
      <AgentPageHeader
        title={copyText('navigation.commissionLedger')}
        description="Review commission amounts, release conditions and payout references."
        actions={
          <>
            <FinanceSelect
              ariaLabel="Reporting period"
              value={period}
              onChange={(value) => {
                setPeriod(value);
                setPage(1);
              }}
              options={[
                { value: 'all', label: 'All time' },
                { value: '30', label: 'Last 30 days' },
              ]}
            />
            <FinanceButton variant="primary" disabled={!filtered.length} onClick={exportCsv}>
              <Download size={16} />
              {copyText('common.exportCsv')}
            </FinanceButton>
            <FinanceButton onClick={() => window.location.reload()} aria-label="Refresh ledger">
              <RefreshCw size={16} />
            </FinanceButton>
          </>
        }
      />
      <AgentSummary label="Commission summary">
        <AgentStatCard
          label="Total earned"
          value={naira(totals.earned)}
          sublabel={`${counts.all} record${counts.all === 1 ? '' : 's'}`}
          accent="emerald"
          icon={<WalletCards />}
          onClick={() => {
            setStatus('all');
            setPage(1);
          }}
        />
        <AgentStatCard
          label="Pending release"
          value={naira(totals.pending)}
          sublabel={`${counts.pending} record${counts.pending === 1 ? '' : 's'}`}
          accent="amber"
          icon={<Clock3 />}
          onClick={() => {
            setStatus('pending');
            setPage(1);
          }}
        />
        <AgentStatCard
          label="Ready for payout"
          value={naira(totals.ready)}
          sublabel={`${counts.ready} record${counts.ready === 1 ? '' : 's'}`}
          accent="emerald"
          icon={<ArrowUpRight />}
          onClick={() => {
            setStatus('ready');
            setPage(1);
          }}
        />
        <AgentStatCard
          label="Paid out"
          value={naira(totals.paid)}
          sublabel={`${counts.paid} record${counts.paid === 1 ? '' : 's'}`}
          accent="emerald"
          icon={<CheckCircle2 />}
          onClick={() => {
            setStatus('paid');
            setPage(1);
          }}
        />
      </AgentSummary>
      <Records
        title="Commission records"
        action={
          <Link href="/dashboard/agent/pipeline" className={ui.link}>
            {copyText('operations.viewDealPipeline')} <ChevronRight />
          </Link>
        }
      >
        {rows.length > 0 && (
          <div className={ui.filters}>
            <FinanceTabs
              active={status}
              onChange={(value) => {
                setStatus(value);
                setPage(1);
              }}
              tabs={[
                { value: 'all', label: 'All records', count: counts.all },
                { value: 'pending', label: 'Pending', count: counts.pending },
                { value: 'ready', label: 'Ready', count: counts.ready },
                { value: 'paid', label: 'Paid', count: counts.paid },
              ]}
            />
            <div className="flex flex-wrap items-center gap-2">
              <FinanceSearch
                value={query}
                onChange={(value) => {
                  setQuery(value);
                  setPage(1);
                }}
                placeholder="Search property, client, mandate or payout ref"
              />
              <FinanceSelect
                ariaLabel="Transaction type"
                value={type}
                onChange={(value) => {
                  setType(value);
                  setPage(1);
                }}
                options={[
                  { value: 'all', label: 'All transaction types' },
                  ...types.map((value) => ({ value, label: value })),
                ]}
              />
              <FinanceButton variant="ghost" onClick={resetFilters}>
                <SlidersHorizontal className="h-3.5 w-3.5" /> {copyText('common.clearFilters')}
              </FinanceButton>
            </div>
          </div>
        )}
        {!rows.length ? (
          <Blank
            icon={WalletCards}
            title="No commission records yet"
            action={
              <Link href="/dashboard/agent/agreements" className={ui.primary}>
                {copyText('common.viewAgreements')} <ChevronRight />
              </Link>
            }
          >
            Your ledger will show commission details for each eligible deal.
          </Blank>
        ) : !visible.length ? (
          <ClearResults reset={resetFilters} />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="min-w-full">
                <FinanceTableHead>
                  <FinanceTh>Deal / Property</FinanceTh>

                  <FinanceTh>{copyText('common.client')}</FinanceTh>

                  <FinanceTh align="right">{copyText('operations.netPayable')}</FinanceTh>
                  <FinanceTh>{copyText('common.status')}</FinanceTh>
                  <FinanceTh>{copyText('common.date')}</FinanceTh>
                  <FinanceTh align="center">{copyText('common.actions')}</FinanceTh>
                </FinanceTableHead>
                <tbody className="divide-y divide-zinc-100 dark:divide-white/[0.06]">
                  {visible.map((row) => (
                    <FinanceTableRow key={row.id}>
                      <FinanceTd label="Deal / Property">
                        <button
                          type="button"
                          onClick={() => setSelected(row)}
                          className="max-w-[210px] truncate text-left font-semibold text-zinc-900 hover:text-primary dark:text-white dark:hover:text-[#4edea3]"
                        >
                          {row.deal}
                        </button>
                        <p className="mt-1 text-xs text-[var(--quiet)]">
                          {row.propertyRef} · {row.transactionType}
                        </p>
                      </FinanceTd>
                      <FinanceTd label={copyText('common.client')}>
                        <span className="max-w-[150px] truncate font-medium text-zinc-900 dark:text-white">
                          {row.client}
                        </span>
                      </FinanceTd>

                      <FinanceTd
                        label={copyText('operations.netPayable')}
                        align="right"
                        className="font-mono font-semibold text-primary"
                      >
                        {currency(row.net)}
                      </FinanceTd>
                      <FinanceTd label={copyText('common.status')}>
                        <FinanceStatus tone={STATUS_TONE[row.status]}>
                          {STATUS_LABEL[row.status]}
                        </FinanceStatus>
                      </FinanceTd>
                      <FinanceTd
                        label={copyText('common.date')}
                        className="whitespace-nowrap text-zinc-600 dark:text-zinc-400"
                      >
                        {formatDate(row.date)}
                      </FinanceTd>
                      <FinanceTd label={copyText('common.actions')} align="center">
                        <button
                          type="button"
                          onClick={() => setSelected(row)}
                          className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-white/[0.06] dark:hover:text-white"
                          aria-label={copyText('workflow.view', { value: row.deal })}
                        >
                          <Search className="h-4 w-4" />
                        </button>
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
              summary={
                filtered.length
                  ? `Showing ${(safePage - 1) * PAGE_SIZE + 1} to ${Math.min(safePage * PAGE_SIZE, filtered.length)} of ${filtered.length} ${filtered.length === 1 ? 'record' : 'records'}`
                  : 'No records to display'
              }
            />
          </>
        )}
      </Records>
      <div className="grid gap-4 md:grid-cols-2">
        <div className={ui.panel}>
          <div className="flex items-start gap-3 p-5">
            <Landmark className="shrink-0 text-[var(--action)]" size={20} />
            <div>
              <h2 className="font-semibold">{copyText('operations.settlementAccount')}</h2>
              <p className={ui.muted}>
                {summary.walletLocked
                  ? 'Your wallet needs review before payout.'
                  : 'Paystack sends payouts to your verified account.'}
              </p>
              <Link href="/dashboard/agent/profile" className={ui.link}>
                Manage account <ChevronRight />
              </Link>
            </div>
          </div>
        </div>
        <div className={ui.panel}>
          <div className="flex items-start gap-3 p-5">
            <FileText className="shrink-0 text-[var(--action)]" size={20} />
            <div>
              <h2 className="font-semibold">Commission terms</h2>
              <p className={ui.muted}>
                Rates follow each agreement. Open a deal in the ledger to see the recorded amount and
                deductions.
              </p>
            </div>
          </div>
        </div>
      </div>

      {selected ? (
        <div className="fixed inset-0 z-50">
          <button
            type="button"
            className="absolute inset-0 bg-zinc-950/35"
            aria-label={copyText('workflow.closeDetails')}
            onClick={() => setSelected(null)}
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Commission details"
            className="absolute right-0 top-0 flex h-full w-full max-w-xl flex-col bg-white shadow-2xl dark:bg-zinc-950"
          >
            <div className="flex items-start justify-between border-b border-zinc-200 p-5 dark:border-white/[0.08]">
              <div>
                <p className={AGENT_FINANCE_LABEL}>Commission details</p>
                <h2 className="mt-1 text-lg font-semibold text-zinc-900 dark:text-white">
                  {selected.deal}
                </h2>
                <p className={`mt-1 text-xs ${AGENT_FINANCE_MUTED}`}>
                  {selected.propertyRef} · {selected.client}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-white/[0.06]"
                aria-label={copyText('workflow.closeDetails')}
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">
              <div className="flex items-center justify-between">
                <FinanceStatus tone={STATUS_TONE[selected.status]}>
                  {STATUS_LABEL[selected.status]}
                </FinanceStatus>
                <span className="font-mono text-sm font-semibold text-primary">
                  {currency(selected.net)}
                </span>
              </div>
              <Detail title="Deal information">
                <DetailRow label={copyText('workflow.transaction')} value={selected.transactionType} />
                <DetailRow
                  label="Mandate / agreement"
                  value={selected.agreement.id.slice(0, 16).toUpperCase()}
                />
                <DetailRow label="Assigned agent" value="You" />
                <DetailRow label={copyText('common.owner')} value={selected.agreement.landlordName ?? 'Not disclosed'} />
              </Detail>
              <Detail title="Commission breakdown">
                <DetailRow label="Transacted consideration" value={currency(selected.consideration)} />
                <DetailRow label="Applicable arrangement" value={selected.rate} />
                <DetailRow label="Gross commission" value={currency(selected.gross)} />
                <DetailRow label="Itemised deductions" value="None recorded" />
                <DetailRow label={copyText('operations.netPayable')} value={currency(selected.net)} />
              </Detail>
              <Detail title="Settlement information">
                <DetailRow label="Provider" value="Paystack" />
                <DetailRow label="Payout reference" value={selected.payoutRef ?? 'Not confirmed'} />
                <DetailRow label="Destination account" value="Managed in settlement profile" />
                <DetailRow
                  label="Provider confirmation"
                  value={selected.status === 'paid' ? 'Confirmed' : 'Not confirmed'}
                />
              </Detail>
              <Detail title="Activity timeline">
                <Timeline label="Commission record created" date={formatDate(selected.date)} />
                <Timeline
                  label="Release conditions"
                  date={['pending', 'hold'].includes(selected.status) ? 'Outstanding' : 'Recorded'}
                />
                <Timeline
                  label="Payout confirmation"
                  date={
                    selected.status === 'paid' ? formatDate(selected.date) : 'Awaiting provider event'
                  }
                />
              </Detail>
            </div>
          </aside>
        </div>
      ) : null}
    </div>
  );
}

function Detail({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-7">
      <h3 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">{title}</h3>
      <div className="mt-3 divide-y divide-zinc-100 rounded-lg border border-zinc-200 dark:divide-white/[0.06] dark:border-white/[0.08]">
        {children}
      </div>
    </section>
  );
}
function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4 px-3 py-2.5 text-sm">
      <span className="text-zinc-500 dark:text-zinc-400">{label}</span>
      <span className="text-right font-medium text-zinc-900 dark:text-white">{value}</span>
    </div>
  );
}
function Timeline({ label, date }: { label: string; date: string }) {
  return (
    <div className="flex items-center gap-3 px-3 py-2.5 text-sm">
      <span className="h-2 w-2 rounded-full bg-primary" />
      <span className="flex-1 text-zinc-700 dark:text-zinc-300">{label}</span>
      <span className="text-xs text-zinc-500 dark:text-zinc-400">{date}</span>
    </div>
  );
}
