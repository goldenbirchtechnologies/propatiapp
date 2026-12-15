'use client';
import { useTranslations } from 'next-intl';
import { AgentPageHeader, AgentSummary, AgentStatCard, Blank, ClearResults } from '../_lib/operations';
import { account as ui, Records } from '../_lib/account';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Clock,
  Download,
  Receipt,
  Eye,
  ChevronRight,
  RefreshCw,
  FileText,
  AlertTriangle,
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
import type { AgentFinanceInvoice, AgentFinanceSummary } from '@/lib/agent-finance-data';

const PAGE_SIZE = 20;

type Props = {
  summary: AgentFinanceSummary;
  invoices: AgentFinanceInvoice[];
};

const STATUS_TONE: Record<string, FinanceStatusTone> = {
  paid: 'success',
  sent: 'pending',
  overdue: 'error',
  draft: 'neutral',
  cancelled: 'neutral',
};

const STATUS_LABEL: Record<string, string> = {
  paid: 'Paid',
  sent: 'Awaiting payment',
  overdue: 'Overdue',
  draft: 'Draft',
  cancelled: 'Cancelled',
};

const TYPE_LABEL: Record<string, string> = {
  rent: 'Rent Demand',
  service: 'Service Charge',
  utility: 'Utility Charge',
  agreement: 'Agreement Fee',
  other: 'Other Demand',
};

export default function AgentInvoicesClient({ summary, invoices: records }: Props) {
  const copyText = useTranslations();

  // Use the same overdue label in counts, filters, exports and table rows.
  const invoices = useMemo(() => {
    const now = Date.now();
    return records.map((invoice) =>
      invoice.status === 'sent' && new Date(invoice.dueDate).getTime() < now
        ? { ...invoice, status: 'overdue' }
        : invoice,
    );
  }, [records]);
  const [tab, setTab] = useState('all');
  const [query, setQuery] = useState('');
  const [propertyFilter, setPropertyFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [page, setPage] = useState(1);

  const propertyOptions = useMemo(() => {
    const titles = new Set(invoices.map((i) => i.listingTitle).filter(Boolean) as string[]);
    return [
      { value: 'all', label: `All Properties (${titles.size})` },
      ...[...titles].map((t) => ({ value: t, label: t })),
    ];
  }, [invoices]);

  const counts = useMemo(() => {
    const c = { all: invoices.length, paid: 0, sent: 0, overdue: 0, other: 0 };
    for (const i of invoices) {
      if (i.status === 'paid') c.paid += 1;
      else if (i.status === 'sent') c.sent += 1;
      else if (i.status === 'overdue') c.overdue += 1;
      else c.other += 1;
    }
    return c;
  }, [invoices]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return invoices.filter((i) => {
      if (tab === 'paid' && i.status !== 'paid') return false;
      if (tab === 'sent' && i.status !== 'sent') return false;
      if (tab === 'overdue' && i.status !== 'overdue') return false;
      if (tab === 'other' && ['paid', 'sent', 'overdue'].includes(i.status)) return false;
      if (typeFilter !== 'all' && i.type !== typeFilter) return false;
      if (propertyFilter !== 'all' && i.listingTitle !== propertyFilter) return false;
      if (!q) return true;
      return (
        i.invoiceNumber.toLowerCase().includes(q) ||
        (i.tenantName?.toLowerCase().includes(q) ?? false) ||
        (i.landlordName?.toLowerCase().includes(q) ?? false) ||
        (i.listingTitle?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [invoices, tab, typeFilter, propertyFilter, query]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const visible = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const filteredTotal = filtered.reduce((s, i) => s + i.amount, 0);
  const filteredPaid = filtered.filter((i) => i.status === 'paid').reduce((s, i) => s + i.amount, 0);
  const filteredDue = filtered
    .filter((i) => i.status === 'sent' || i.status === 'overdue')
    .reduce((s, i) => s + i.amount, 0);

  const exportCsv = () => {
    const header = [
      'Invoice Ref',
      'Issued',
      'Due',
      'Counterparty',
      'Property',
      'Category',
      'Amount (NGN)',
      'Status',
    ];
    const body = filtered.map((i) => [
      i.invoiceNumber,
      i.createdAt,
      i.dueDate,
      i.tenantName ?? i.landlordName ?? '',
      i.listingTitle ?? '',
      TYPE_LABEL[i.type] ?? i.type,
      i.amount.toFixed(2),
      STATUS_LABEL[i.status] ?? i.status,
    ]);
    const csv = [header, ...body]
      .map((cols) => cols.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `agent-invoice-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const resetFilters = () => {
    setTab('all');
    setQuery('');
    setPropertyFilter('all');
    setTypeFilter('all');
    setPage(1);
  };

  return (
    <div className={ui.page}>
      <AgentPageHeader
        title={copyText('navigation.invoices')}
        description="Track amounts billed, payments received and overdue invoices."
        actions={
          <>
            <Link href="/dashboard/agent/statements" className={ui.secondary}>
              View statements
            </Link>
            <FinanceButton variant="primary" onClick={exportCsv} disabled={!filtered.length}>
              <Download size={16} /> {copyText('common.exportCsv')}
            </FinanceButton>
          </>
        }
      />
      <div className={ui.trio}>
        <AgentSummary label="Invoice totals">
          <AgentStatCard
            label="Total invoiced"
            value={naira(summary.invoiceTotal)}
            sublabel={`${summary.invoiceCount} invoice${summary.invoiceCount === 1 ? '' : 's'}`}
            icon={<Receipt />}
          />
          <AgentStatCard
            label={copyText('common.paid')}
            value={naira(summary.invoicePaid)}
            sublabel={`${counts.paid} settled · ${summary.invoiceTotal > 0 ? ((summary.invoicePaid / summary.invoiceTotal) * 100).toFixed(1) : '0'}% of total`}
            icon={<CheckCircle2 />}
          />
          <AgentStatCard
            label={copyText('workspace.outstanding')}
            value={naira(summary.invoiceOutstanding)}
            sublabel={`${counts.overdue} overdue · ${counts.sent} awaiting payment`}
            icon={<Clock />}
            accent="amber"
          />
        </AgentSummary>
      </div>
      <Records
        title="Invoice history"
        action={
          <Link href="/dashboard/agent/collections" className={ui.link}>
            {copyText('navigation.rentCollection')} <ChevronRight />
          </Link>
        }
      >
        {invoices.length > 0 && (
          <div className={ui.filters}>
            <FinanceTabs
              active={tab}
              onChange={(v) => {
                setTab(v);
                setPage(1);
              }}
              tabs={[
                { value: 'all', label: 'All', count: counts.all },
                { value: 'paid', label: 'Paid', count: counts.paid },
                { value: 'sent', label: 'Awaiting payment', count: counts.sent },
                { value: 'overdue', label: 'Overdue', count: counts.overdue },
                { value: 'other', label: 'Other', count: counts.other },
              ]}
            />
            <div className="flex flex-wrap items-center gap-2">
              <FinanceSearch
                value={query}
                onChange={(v) => {
                  setQuery(v);
                  setPage(1);
                }}
                placeholder="Search by reference, name or property"
              />
              <FinanceSelect
                ariaLabel="Filter by property"
                value={propertyFilter}
                onChange={(v) => {
                  setPropertyFilter(v);
                  setPage(1);
                }}
                options={propertyOptions}
                className="min-w-[180px]"
              />
              <FinanceSelect
                ariaLabel="Filter by category"
                value={typeFilter}
                onChange={(v) => {
                  setTypeFilter(v);
                  setPage(1);
                }}
                options={[
                  { value: 'all', label: 'All Categories' },
                  { value: 'rent', label: 'Rent Demand' },
                  { value: 'service', label: 'Service Charge' },
                  { value: 'utility', label: 'Utility Charge' },
                  { value: 'agreement', label: 'Agreement Fee' },
                  { value: 'other', label: 'Other Demand' },
                ]}
                className="min-w-[160px]"
              />
              <FinanceButton variant="ghost" onClick={resetFilters} title={copyText('common.resetFilters')}>
                <RefreshCw className="h-3.5 w-3.5" />
              </FinanceButton>
            </div>
          </div>
        )}
        {!invoices.length ? (
          <Blank
            icon={FileText}
            title={copyText('workflow.emptyInvoices')}
            action={
              <Link className={ui.primary} href="/dashboard/agent/pipeline">
                {copyText('operations.viewDealPipeline')} <ChevronRight />
              </Link>
            }
          >
            Rent, service and agreement invoices for the properties you manage will appear here.
          </Blank>
        ) : !visible.length ? (
          <ClearResults reset={resetFilters} />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <FinanceTableHead>
                  <FinanceTh>Invoice Ref</FinanceTh>
                  <FinanceTh>Issued / Due</FinanceTh>
                  <FinanceTh>Billed to</FinanceTh>
                  <FinanceTh>{copyText('common.property')}</FinanceTh>
                  <FinanceTh>{copyText('common.category')}</FinanceTh>
                  <FinanceTh align="right">{copyText('common.amountNgn')}</FinanceTh>
                  <FinanceTh>{copyText('common.status')}</FinanceTh>
                  <FinanceTh align="center">{copyText('operations.invoicePDF')}</FinanceTh>
                </FinanceTableHead>
                <tbody className="divide-y divide-zinc-100 dark:divide-white/[0.06]">
                  {visible.map((i) => {
                    const overdue = i.status === 'overdue';
                    return (
                      <FinanceTableRow key={i.id}>
                        <FinanceTd label="Invoice Ref">
                          <div className="font-mono font-semibold text-zinc-900 dark:text-white">
                            {i.invoiceNumber}
                          </div>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            {i.id.slice(0, 12).toUpperCase()}
                          </div>
                        </FinanceTd>
                        <FinanceTd label="Issued / Due">
                          <div className="whitespace-nowrap text-zinc-700 dark:text-zinc-300">
                            {formatDate(i.createdAt)}
                          </div>
                          <div
                            className={
                              overdue
                                ? 'whitespace-nowrap text-[11px] font-semibold text-red-600 dark:text-red-400'
                                : 'whitespace-nowrap text-[11px] text-zinc-500 dark:text-zinc-400'
                            }
                          >
                            {copyText('common.due')} {formatDate(i.dueDate)}
                          </div>
                        </FinanceTd>
                        <FinanceTd label="Billed to">
                          <div className="max-w-[180px] truncate font-medium text-zinc-900 dark:text-white">
                            {i.tenantName ?? i.landlordName ?? '—'}
                          </div>
                          <div className="max-w-[180px] truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                            {i.landlordName && i.tenantName ? `Landlord: ${i.landlordName}` : copyText('navigation.tenant')}
                          </div>
                        </FinanceTd>
                        <FinanceTd label={copyText('common.property')}>
                          <div className="max-w-[180px] truncate text-zinc-700 dark:text-zinc-300">
                            {i.listingTitle ?? '—'}
                          </div>
                        </FinanceTd>
                        <FinanceTd label={copyText('common.category')}>
                          <span className="inline-flex items-center rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-semibold text-zinc-700 dark:bg-white/[0.06] dark:text-zinc-300">
                            {TYPE_LABEL[i.type] ?? i.type}
                          </span>
                        </FinanceTd>
                        <FinanceTd label={copyText('common.amountNgn')} align="right">
                          <span className="font-mono text-sm font-bold text-zinc-900 dark:text-white">
                            {naira(i.amount)}
                          </span>
                        </FinanceTd>
                        <FinanceTd label={copyText('common.status')}>
                          <FinanceStatus tone={overdue ? 'error' : (STATUS_TONE[i.status] ?? 'neutral')}>
                            {i.status === 'paid' ? <CheckCircle2 className="h-3 w-3" /> : null}
                            {i.status === 'sent' ? <Clock className="h-3 w-3" /> : null}
                            {overdue ? <AlertTriangle className="h-3 w-3" /> : null}
                            {STATUS_LABEL[i.status] ?? i.status}
                          </FinanceStatus>
                        </FinanceTd>
                        <FinanceTd label={copyText('operations.invoicePDF')} align="center">
                          <div className="inline-flex items-center gap-1">
                            {i.pdfUrl ? (
                              <a
                                href={i.pdfUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="rounded p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-white/[0.06] dark:hover:text-white"
                                title="View invoice PDF"
                              >
                                <Eye className="h-4 w-4" />
                              </a>
                            ) : (
                              <span
                                className="rounded p-1.5 text-zinc-300 dark:text-zinc-700"
                                title="No PDF attached"
                              >
                                <Eye className="h-4 w-4" />
                              </span>
                            )}
                          </div>
                        </FinanceTd>
                      </FinanceTableRow>
                    );
                  })}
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
              )} of ${filtered.length} ${filtered.length === 1 ? 'invoice' : 'invoices'} · ${naira(filteredTotal)} invoiced · ${naira(
                filteredPaid,
              )} paid · ${naira(filteredDue)} due`}
            />
          </>
        )}
      </Records>
    </div>
  );
}
