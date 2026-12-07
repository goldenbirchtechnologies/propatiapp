'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Building2,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Clock3,
  Download,
  FileText,
  Filter,
  Percent,
  RefreshCw,
  Search,
  Settings2,
  TrendingDown,
  TrendingUp,
  Wallet,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ESTATE_MANAGER_NAVIGATION } from '@/lib/navigation';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { useActiveOrganization, useActiveOrganizationId } from '@/contexts/ActiveOrganizationContext';
import { NoOrgState } from '@/components/organizations/NoOrgState';

type RangePreset = '30d' | '3m' | '6m' | '12m' | 'custom';

type FinancialData = {
  organization: { id: string; name: string };
  period: { from: string; to: string };
  lastSyncedAt: string;
  propertyOptions: Array<{ id: string; name: string; unitCount: number }>;
  kpis: {
    billed: number;
    collected: number;
    receivables: number;
    expensesIncurred: number;
    expensesPaid: number;
    netOperatingIncome: number;
    collectionRate: number | null;
    change: Record<string, number | null>;
  };
  revenueBreakdown: Array<{ label: string; billed: number; collected: number; outstanding: number; percentage: number; transactions: number }>;
  expenseBreakdown: Array<{ label: string; incurred: number; paid: number; outstanding: number; percentage: number; transactions: number }>;
  monthlyTrend: Array<{ month: string; billed: number; collected: number; expensesIncurred: number; expensesPaid: number; netCashMovement: number }>;
  attention: Array<{ id: string; label: string; count: number; amount: number | null; urgency: 'high' | 'medium' | 'low'; href: string }>;
  recentTransactions: Array<{ id: string; reference: string; description: string; property: string; category: string; amount: number; date: string; status: string; href: string }>;
  propertyPerformance: Array<{ id: string; name: string; billed: number; collected: number; expenses: number; netOperatingIncome: number; collectionRate: number | null }>;
  operations: { totalProperties: number; totalUnits: number; occupiedUnits: number; vacantUnits: number; activeBillingCycles: number; outstandingInvoices: number; pendingCollections: number; pendingDisbursements: number | null };
  hasActivity: boolean;
};

const CARD = 'rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900';
const MUTED = 'text-xs text-zinc-500 dark:text-zinc-400';
const LABEL = 'text-[11px] font-semibold text-zinc-500 dark:text-zinc-400';
const INPUT = 'h-9 rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white';
const PRIMARY = 'inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-3.5 text-sm font-semibold text-white transition hover:bg-emerald-700 active:translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-emerald-500 dark:text-zinc-950 dark:hover:bg-emerald-400';
const SECONDARY = 'inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-zinc-200 bg-white px-3.5 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50 active:translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800';

function formatNgn(value: number | null | undefined) {
  if (value === null || value === undefined) return '—';
  return new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(value);
}

function compactNgn(value: number | null | undefined) {
  if (value === null || value === undefined) return '—';
  const absolute = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (absolute >= 1_000_000_000) return `${sign}₦${(absolute / 1_000_000_000).toFixed(1)}B`;
  if (absolute >= 1_000_000) return `${sign}₦${(absolute / 1_000_000).toFixed(1)}M`;
  if (absolute >= 1_000) return `${sign}₦${(absolute / 1_000).toFixed(1)}k`;
  return formatNgn(value);
}

function formatDate(value: string | Date | null | undefined) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });
}

function formatDateTime(value: string | null | undefined) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : `${date.toLocaleDateString('en-NG', { day: 'numeric', month: 'short' })}, ${date.toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit', hour12: false })}`;
}

function inputDate(value: Date) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function periodForPreset(preset: RangePreset, customFrom: string, customTo: string) {
  const to = new Date();
  const from = new Date(to);
  if (preset === 'custom') return { from: customFrom || inputDate(from), to: customTo || inputDate(to) };
  if (preset === '30d') from.setDate(from.getDate() - 29);
  if (preset === '3m') from.setMonth(from.getMonth() - 3);
  if (preset === '6m') from.setMonth(from.getMonth() - 6);
  if (preset === '12m') from.setFullYear(from.getFullYear() - 1);
  return { from: inputDate(from), to: inputDate(to) };
}

function Skeleton({ className }: { className?: string }) {
  return <div className={`animate-pulse rounded bg-zinc-200 dark:bg-zinc-800 ${className ?? ''}`} />;
}

function DashboardSkeleton() {
  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-5 px-4 py-5 sm:px-6 lg:px-8" aria-busy="true">
      <div className="space-y-3"><Skeleton className="h-3 w-52" /><Skeleton className="h-8 w-64" /><Skeleton className="h-4 w-[28rem] max-w-full" /></div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">{Array.from({ length: 6 }).map((_, index) => <Skeleton key={index} className="h-36" />)}</div>
      <Skeleton className="h-[360px]" />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2"><Skeleton className="h-72" /><Skeleton className="h-72" /></div>
    </div>
  );
}

function Delta({ value, inverse = false }: { value: number | null | undefined; inverse?: boolean }) {
  if (value === null || value === undefined) return <span className={MUTED}>No prior-period comparison</span>;
  const improving = inverse ? value <= 0 : value >= 0;
  return (
    <span className={`inline-flex items-center gap-1 text-[11px] font-medium ${improving ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}`}>
      {value >= 0 ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
      {Math.abs(value).toFixed(1)}% vs prior period
    </span>
  );
}

function KpiCard({ label, value, description, icon: Icon, href, change, inverse, unavailable }: { label: string; value: string; description: string; icon: LucideIcon; href: string; change?: number | null; inverse?: boolean; unavailable?: boolean }) {
  return (
    <Link href={href} title={`Open ${label.toLowerCase()} records`} className={`${CARD} group flex min-h-[148px] flex-col justify-between p-4 transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 dark:hover:border-emerald-700`}>
      <div className="flex items-start justify-between gap-3">
        <span className={LABEL}>{label}</span>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-300"><Icon className="h-4 w-4" /></span>
      </div>
      <div>
        <p className={`mt-3 font-mono text-[1.45rem] font-semibold tracking-tight ${unavailable ? 'text-zinc-400 dark:text-zinc-500' : 'text-zinc-950 dark:text-white'}`}>{value}</p>
        <div className="mt-2 flex min-h-4 items-center justify-between gap-2"><span className={`${MUTED} truncate`}>{description}</span><ArrowRight className="h-3.5 w-3.5 shrink-0 text-zinc-300 transition group-hover:translate-x-0.5 group-hover:text-emerald-600 dark:text-zinc-600" /></div>
        <div className="mt-2"><Delta value={change} inverse={inverse} /></div>
      </div>
    </Link>
  );
}

function SectionHeading({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return <div className="flex flex-col gap-3 border-b border-zinc-100 pb-4 sm:flex-row sm:items-start sm:justify-between dark:border-zinc-800"><div><h2 className="text-base font-semibold tracking-tight text-zinc-950 dark:text-white">{title}</h2>{description && <p className={`mt-1 ${MUTED}`}>{description}</p>}</div>{action}</div>;
}

function EmptyAnalytics({ hasActivity }: { hasActivity: boolean }) {
  return (
    <div className="flex min-h-[280px] flex-col items-center justify-center rounded-lg border border-dashed border-zinc-200 bg-zinc-50/70 px-6 text-center dark:border-zinc-800 dark:bg-zinc-950/50">
      <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-white text-zinc-400 shadow-sm dark:bg-zinc-900"><BarChart3 className="h-5 w-5" /></span>
      <h3 className="mt-4 text-sm font-semibold text-zinc-900 dark:text-white">{hasActivity ? 'No activity in this date range' : 'Your financial picture starts here'}</h3>
      <p className="mt-1 max-w-md text-xs leading-5 text-zinc-500 dark:text-zinc-400">{hasActivity ? 'Try a wider reporting period or change the property scope to see monthly movement.' : 'Issue an invoice or record a financial transaction to populate this view with real data.'}</p>
      <Link href="/dashboard/estate-manager/service-charges" className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-300">Open billing setup <ArrowRight className="h-3.5 w-3.5" /></Link>
    </div>
  );
}

function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: Array<{ name?: string; value?: number; color?: string }>; label?: string }) {
  if (!active || !payload?.length) return null;
  return <div className="rounded-lg border border-zinc-200 bg-white px-3 py-2.5 text-xs shadow-lg dark:border-zinc-700 dark:bg-zinc-900"><p className="font-semibold text-zinc-900 dark:text-white">{label}</p><div className="mt-2 space-y-1.5">{payload.map((item) => <div key={item.name} className="flex items-center justify-between gap-5"><span className="flex items-center gap-1.5 text-zinc-500 dark:text-zinc-400"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />{item.name}</span><span className="font-mono font-semibold text-zinc-900 dark:text-white">{formatNgn(Number(item.value ?? 0))}</span></div>)}</div></div>;
}

const statusMeta: Record<string, { label: string; tone: string; Icon: LucideIcon }> = {
  released: { label: 'Successful', tone: 'text-emerald-700 dark:text-emerald-300', Icon: CheckCircle2 },
  paid: { label: 'Paid', tone: 'text-emerald-700 dark:text-emerald-300', Icon: CheckCircle2 },
  pending: { label: 'Pending', tone: 'text-amber-700 dark:text-amber-300', Icon: Clock3 },
  in_escrow: { label: 'In escrow', tone: 'text-sky-700 dark:text-sky-300', Icon: Clock3 },
  failed: { label: 'Failed', tone: 'text-rose-700 dark:text-rose-300', Icon: XCircle },
  refunded: { label: 'Refunded', tone: 'text-purple-700 dark:text-purple-300', Icon: RefreshCw },
};

export default function EstateManagerFinancialsPage() {
  const { organization, organizations, loading: orgLoading, setOrganization } = useActiveOrganization();
  const { orgId } = useActiveOrganizationId();
  const [data, setData] = useState<FinancialData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [rangePreset, setRangePreset] = useState<RangePreset>('6m');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [propertyId, setPropertyId] = useState('all');
  const [transactionQuery, setTransactionQuery] = useState('');
  const [transactionStatus, setTransactionStatus] = useState('all');
  const [transactionPage, setTransactionPage] = useState(1);

  const period = useMemo(() => periodForPreset(rangePreset, customFrom, customTo), [rangePreset, customFrom, customTo]);

  const load = useCallback(async () => {
    if (!orgId) return;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ orgId, from: period.from, to: period.to });
      if (propertyId !== 'all') params.set('propertyId', propertyId);
      const response = await fetch(`/api/dashboard/estate-manager/financials?${params.toString()}`, { cache: 'no-store' });
      const json = await response.json();
      if (!response.ok) throw new Error(json?.error || `Failed to load financials (${response.status})`);
      if (json?.noOrg) {
        setData(null);
        return;
      }
      setData(json as FinancialData);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load financials');
    } finally {
      setLoading(false);
    }
  }, [orgId, period.from, period.to, propertyId]);

  useEffect(() => {
    if (orgId) load();
    else if (!orgLoading) setLoading(false);
  }, [orgId, orgLoading, load]);

  useEffect(() => setTransactionPage(1), [transactionQuery, transactionStatus, propertyId, period.from, period.to]);

  const handleSync = async () => {
    setSyncing(true);
    await load();
    setSyncing(false);
  };

  const exportReport = async () => {
    if (!orgId) return;
    setError(null);
    try {
      const params = new URLSearchParams({ type: 'pl', format: 'csv', from: period.from, to: period.to, orgId });
      const response = await fetch(`/api/reports/export?${params.toString()}`);
      if (!response.ok) throw new Error('Report export failed');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `estate-finance-${period.from}-to-${period.to}.csv`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Report export failed');
    }
  };

  if (orgLoading || loading) {
    return <DashboardShell navigation={ESTATE_MANAGER_NAVIGATION} userRole="estate_manager" userName="Estate Manager"><DashboardSkeleton /></DashboardShell>;
  }

  if (!organization || !orgId) {
    return <DashboardShell navigation={ESTATE_MANAGER_NAVIGATION} userRole="estate_manager" userName="Estate Manager"><NoOrgState title="No organization selected" description="Financials are scoped to an organization. Create one to track billing, collections and operating records." actionLabel="Create organization" actionHref="/dashboard/estate-manager/organizations/new" /></DashboardShell>;
  }

  if (error && !data) {
    return <DashboardShell navigation={ESTATE_MANAGER_NAVIGATION} userRole="estate_manager" userName="Estate Manager"><div className="mx-auto flex min-h-[420px] w-full max-w-md flex-col items-center justify-center px-6 text-center"><span className="flex h-11 w-11 items-center justify-center rounded-lg bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-300"><AlertCircle className="h-5 w-5" /></span><h1 className="mt-4 text-base font-semibold text-zinc-900 dark:text-white">Could not load financials</h1><p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">{error}</p><button onClick={load} className={`${SECONDARY} mt-5`}><RefreshCw className="h-4 w-4" /> Retry</button></div></DashboardShell>;
  }

  const financials = data as FinancialData;
  const unavailable = !financials.hasActivity;
  const filteredTransactions = financials.recentTransactions.filter((transaction) => {
    const query = transactionQuery.trim().toLowerCase();
    const matchesQuery = !query || [transaction.reference, transaction.description, transaction.property, transaction.category].some((value) => value.toLowerCase().includes(query));
    return matchesQuery && (transactionStatus === 'all' || transaction.status === transactionStatus);
  });
  const transactionsPerPage = 8;
  const transactionPageCount = Math.max(1, Math.ceil(filteredTransactions.length / transactionsPerPage));
  const visibleTransactions = filteredTransactions.slice((transactionPage - 1) * transactionsPerPage, transactionPage * transactionsPerPage);
  const totalCashIn = financials.monthlyTrend.reduce((sum, month) => sum + month.collected, 0);
  const totalCashOut = financials.monthlyTrend.reduce((sum, month) => sum + month.expensesPaid, 0);
  const displayedValue = (value: number) => (unavailable ? '—' : formatNgn(value));

  return (
    <DashboardShell navigation={ESTATE_MANAGER_NAVIGATION} userRole="estate_manager" userName="Estate Manager">
      <main className="mx-auto w-full max-w-[1440px] px-4 py-5 sm:px-6 lg:px-8">
        <header className="mb-5">
          <nav aria-label="Breadcrumb" className="mb-3 flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400"><Link href="/dashboard/estate-manager" className="transition hover:text-zinc-900 dark:hover:text-white">Estate management</Link><span>/</span><span className="text-zinc-900 dark:text-zinc-200">Estate finance</span></nav>
          <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
            <div className="min-w-0"><div className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-emerald-600 dark:bg-emerald-400" /><span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">Portfolio finance</span></div><h1 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">Estate finance</h1><p className="mt-1 max-w-2xl text-sm text-zinc-600 dark:text-zinc-400">A clear view of billing, cash collections and recorded operating movement across {organization.name}.</p></div>
            <div className="flex flex-wrap items-center gap-2"><Link href="/dashboard/estate-manager/service-charges" className={PRIMARY}><FileText className="h-4 w-4" /> Create invoice</Link><Link href="/dashboard/estate-manager/utility-allocations" className={SECONDARY} title="Record a utility allocation in the finance workspace"><Settings2 className="h-4 w-4" /> <span className="hidden sm:inline">Record expense</span></Link><Link href="/dashboard/estate-manager/statements" className={SECONDARY}><FileText className="h-4 w-4" /> <span className="hidden sm:inline">Generate statement</span></Link><button onClick={exportReport} className={SECONDARY}><Download className="h-4 w-4" /> <span className="hidden sm:inline">Export report</span></button></div>
          </div>

          <div className="mt-5 flex flex-col gap-3 border-y border-zinc-200 py-3 dark:border-zinc-800 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              {organizations.length > 1 && <label className="flex items-center gap-2"><span className={LABEL}>Estate</span><select value={organization.id} onChange={(event) => { setPropertyId('all'); setOrganization(organizations.find((item) => item.id === event.target.value) ?? null); }} className={INPUT} aria-label="Estate"><option value={organization.id}>{organization.name}</option>{organizations.filter((item) => item.id !== organization.id).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
              <label className="flex items-center gap-2"><span className={LABEL}>Property</span><select value={propertyId} onChange={(event) => setPropertyId(event.target.value)} className={INPUT} aria-label="Property scope"><option value="all">All properties</option>{financials.propertyOptions.map((property) => <option key={property.id} value={property.id}>{property.name}</option>)}</select></label>
              <label className="flex items-center gap-2"><span className={LABEL}>Period</span><select value={rangePreset} onChange={(event) => setRangePreset(event.target.value as RangePreset)} className={INPUT} aria-label="Reporting period"><option value="30d">Last 30 days</option><option value="3m">Last 3 months</option><option value="6m">Last 6 months</option><option value="12m">Last 12 months</option><option value="custom">Custom range</option></select></label>
              {rangePreset === 'custom' && <><label className="sr-only" htmlFor="finance-from">From</label><input id="finance-from" type="date" value={customFrom} onChange={(event) => setCustomFrom(event.target.value)} className={INPUT} /><span className="text-xs text-zinc-400">to</span><label className="sr-only" htmlFor="finance-to">To</label><input id="finance-to" type="date" value={customTo} onChange={(event) => setCustomTo(event.target.value)} className={INPUT} /></>}
            </div>
            <div className="flex items-center gap-3"><span className={MUTED}><CalendarDays className="mr-1 inline h-3.5 w-3.5" />{formatDate(financials.period.from)} – {formatDate(financials.period.to)}</span><span className="hidden text-zinc-300 sm:inline dark:text-zinc-700">|</span><span className={`${MUTED} hidden sm:inline`}>Synced {formatDateTime(financials.lastSyncedAt)}</span><button onClick={handleSync} disabled={syncing} className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-50 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white" aria-label="Refresh financial data" title="Refresh financial data"><RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} /> {syncing ? 'Refreshing' : 'Refresh'}</button></div>
          </div>
          {error && data && <div role="alert" className="mt-3 flex items-center gap-2 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:bg-rose-500/10 dark:text-rose-200"><AlertCircle className="h-4 w-4 shrink-0" />{error}</div>}
        </header>

        <section aria-label="Financial summary" className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
          <KpiCard label="Total billed" value={displayedValue(financials.kpis.billed)} description="Issued in selected period" icon={FileText} href="/dashboard/estate-manager/billing" change={financials.kpis.change.billed} unavailable={unavailable} />
          <KpiCard label="Total collected" value={displayedValue(financials.kpis.collected)} description="Settled cash received" icon={CircleDollarSign} href="/dashboard/estate-manager/collections" change={financials.kpis.change.collected} unavailable={unavailable} />
          <KpiCard label="Outstanding receivables" value={displayedValue(financials.kpis.receivables)} description="Still owed in this period" icon={Clock3} href="/dashboard/estate-manager/billing" change={financials.kpis.change.receivables} inverse unavailable={unavailable} />
          <KpiCard label="Operating expenses" value={displayedValue(financials.kpis.expensesIncurred)} description="Recorded expenses incurred" icon={TrendingDown} href="/dashboard/estate-manager/ledger" change={financials.kpis.change.expensesIncurred} inverse unavailable={unavailable} />
          <KpiCard label="Net operating income" value={displayedValue(financials.kpis.netOperatingIncome)} description="Collected less paid OpEx" icon={TrendingUp} href="/dashboard/estate-manager/reports" change={financials.kpis.change.netOperatingIncome} unavailable={unavailable} />
          <KpiCard label="Collection rate" value={unavailable || financials.kpis.collectionRate === null ? '—' : `${financials.kpis.collectionRate.toFixed(1)}%`} description={financials.kpis.collectionRate === null ? 'Unavailable without billed revenue' : 'Collected ÷ billed'} icon={Percent} href="/dashboard/estate-manager/collections" change={financials.kpis.change.collectionRate} unavailable={unavailable || financials.kpis.collectionRate === null} />
        </section>

        <section className={`${CARD} mb-5 p-4 sm:p-5`}>
          <SectionHeading title="Revenue vs expenses" description="Monthly billed revenue, cash collected and recorded operating outflows." action={<div className="flex items-center gap-3 text-[11px] text-zinc-500 dark:text-zinc-400"><span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-600 dark:bg-emerald-400" />Billed</span><span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-sky-500" />Collected</span><span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-rose-500" />Expenses paid</span></div>} />
          <div className="mt-5">{financials.monthlyTrend.length === 0 || !financials.hasActivity ? <EmptyAnalytics hasActivity={financials.hasActivity} /> : <div className="h-[320px] w-full"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={financials.monthlyTrend} margin={{ top: 12, right: 8, left: 0, bottom: 4 }}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(161,161,170,.25)" /><XAxis dataKey="month" tick={{ fontSize: 11, fill: '#71717a' }} tickLine={false} axisLine={false} /><YAxis tickFormatter={(value) => compactNgn(Number(value))} width={64} tick={{ fontSize: 11, fill: '#71717a' }} tickLine={false} axisLine={false} /><Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(16,185,129,.05)' }} /><Bar dataKey="billed" name="Billed" fill="#059669" radius={[3, 3, 0, 0]} maxBarSize={24} /><Bar dataKey="expensesPaid" name="Expenses paid" fill="#f43f5e" radius={[3, 3, 0, 0]} maxBarSize={24} /><Line type="monotone" dataKey="collected" name="Collected" stroke="#0ea5e9" strokeWidth={2.5} dot={{ r: 3, fill: '#0ea5e9', strokeWidth: 0 }} activeDot={{ r: 5 }} /></ComposedChart></ResponsiveContainer></div>}</div>
        </section>

        <section className="mb-5 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(300px,.65fr)]">
          <div className={`${CARD} p-4 sm:p-5`}><SectionHeading title="Cashflow analysis" description="Actual cash movement from recorded receipts and paid operating transactions." />{financials.hasActivity ? <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3"><div><p className={LABEL}>Cash inflows</p><p className="mt-2 font-mono text-xl font-semibold text-zinc-950 dark:text-white">{formatNgn(totalCashIn)}</p><p className={`mt-1 ${MUTED}`}>Settled receipts</p></div><div><p className={LABEL}>Cash outflows</p><p className="mt-2 font-mono text-xl font-semibold text-zinc-950 dark:text-white">{formatNgn(totalCashOut)}</p><p className={`mt-1 ${MUTED}`}>Paid operating records</p></div><div className="border-t border-zinc-100 pt-4 sm:border-l sm:border-t-0 sm:pl-4 sm:pt-0 dark:border-zinc-800"><p className={LABEL}>Net cash movement</p><p className={`mt-2 font-mono text-xl font-semibold ${financials.kpis.netOperatingIncome >= 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}`}>{formatNgn(financials.kpis.netOperatingIncome)}</p><p className={`mt-1 ${MUTED}`}>Cash basis, selected period</p></div></div> : <div className="mt-5"><EmptyAnalytics hasActivity={false} /></div>}</div>
          <aside className={`${CARD} p-4 sm:p-5`}><SectionHeading title="Financial health" description="Items that need a decision or follow-up." />{financials.attention.length > 0 ? <div className="mt-2 divide-y divide-zinc-100 dark:divide-zinc-800">{financials.attention.map((item) => { const isHigh = item.urgency === 'high'; return <Link key={item.id} href={item.href} className="flex items-center gap-3 py-3 transition hover:bg-zinc-50 dark:hover:bg-zinc-800/40"><span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${isHigh ? 'bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-300' : 'bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-300'}`}>{isHigh ? <AlertTriangle className="h-4 w-4" /> : <Clock3 className="h-4 w-4" />}</span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-zinc-900 dark:text-white">{item.label}</span><span className={MUTED}>{item.count} record{item.count === 1 ? '' : 's'}{item.amount !== null ? ` · ${compactNgn(item.amount)}` : ''}</span></span><ArrowRight className="h-4 w-4 shrink-0 text-zinc-400" /></Link>; })}</div> : <div className="flex min-h-[190px] flex-col items-center justify-center text-center"><span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"><CheckCircle2 className="h-4 w-4" /></span><p className="mt-3 text-sm font-medium text-zinc-900 dark:text-white">No attention items</p><p className={`mt-1 max-w-xs ${MUTED}`}>No supported overdue, failed or unpaid records were found in this scope.</p></div>}</aside>
        </section>

        <section className="mb-5 grid grid-cols-1 gap-5 xl:grid-cols-2">
          <Breakdown title="Revenue sources" description="Billed, collected and outstanding by source." rows={financials.revenueBreakdown} viewAllHref="/dashboard/estate-manager/collections" />
          <ExpenseBreakdown rows={financials.expenseBreakdown} />
        </section>

        <section className={`${CARD} mb-5 p-4 sm:p-5`}><SectionHeading title="Property performance" description="Compare billed revenue, collections and net operating income across managed properties." action={<Link href="/dashboard/estate-manager/portfolio" className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-300">Manage properties <ArrowRight className="h-3.5 w-3.5" /></Link>} />{financials.propertyPerformance.length > 0 ? <div className="mt-2 overflow-x-auto"><table className="w-full min-w-[650px] text-left"><thead><tr className="border-b border-zinc-100 dark:border-zinc-800"><th className={`${LABEL} py-3 pr-4`}>Property</th><th className={`${LABEL} px-4 py-3 text-right`}>Billed</th><th className={`${LABEL} px-4 py-3 text-right`}>Collected</th><th className={`${LABEL} px-4 py-3 text-right`}>Expenses</th><th className={`${LABEL} px-4 py-3 text-right`}>NOI</th><th className={`${LABEL} py-3 pl-4 text-right`}>Collection</th></tr></thead><tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">{financials.propertyPerformance.map((property) => <tr key={property.id} className="transition hover:bg-zinc-50 dark:hover:bg-zinc-800/30"><td className="py-3.5 pr-4 text-sm font-medium text-zinc-900 dark:text-white">{property.name}</td><td className="px-4 py-3.5 text-right font-mono text-sm text-zinc-700 dark:text-zinc-300">{formatNgn(property.billed)}</td><td className="px-4 py-3.5 text-right font-mono text-sm text-zinc-700 dark:text-zinc-300">{formatNgn(property.collected)}</td><td className="px-4 py-3.5 text-right font-mono text-sm text-zinc-700 dark:text-zinc-300">{formatNgn(property.expenses)}</td><td className={`px-4 py-3.5 text-right font-mono text-sm font-semibold ${property.netOperatingIncome >= 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}`}>{formatNgn(property.netOperatingIncome)}</td><td className="py-3.5 pl-4 text-right font-mono text-sm text-zinc-700 dark:text-zinc-300">{property.collectionRate === null ? '—' : `${property.collectionRate.toFixed(1)}%`}</td></tr>)}</tbody></table></div> : <div className="mt-4 rounded-lg border border-dashed border-zinc-200 p-8 text-center dark:border-zinc-800"><Building2 className="mx-auto h-5 w-5 text-zinc-400" /><p className="mt-2 text-sm font-medium text-zinc-900 dark:text-white">No property-level records to compare</p><p className={`mt-1 ${MUTED}`}>Assign units and record billing against a building to see performance here.</p></div>}</section>

        <section className={`${CARD} mb-5 p-4 sm:p-5`}><SectionHeading title="Estate operations" description="The operational context behind this financial scope." action={<div className="flex items-center gap-2"><Link href="/dashboard/estate-manager/portfolio" className={SECONDARY}>Properties</Link><Link href="/dashboard/estate-manager/units" className={SECONDARY}>Units</Link></div>} /><div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-4 xl:grid-cols-8">{[['Properties', financials.operations.totalProperties, '/dashboard/estate-manager/portfolio'], ['Registered units', financials.operations.totalUnits, '/dashboard/estate-manager/units'], ['Occupied units', financials.operations.occupiedUnits, '/dashboard/estate-manager/units'], ['Vacant units', financials.operations.vacantUnits, '/dashboard/estate-manager/units'], ['Billing cycles', financials.operations.activeBillingCycles, '/dashboard/estate-manager/billing'], ['Outstanding invoices', financials.operations.outstandingInvoices, '/dashboard/estate-manager/billing'], ['Pending collections', compactNgn(financials.operations.pendingCollections), '/dashboard/estate-manager/collections'], ['Pending disbursements', financials.operations.pendingDisbursements === null ? 'Not tracked' : compactNgn(financials.operations.pendingDisbursements), '/dashboard/estate-manager/disbursements']].map(([label, value, href]) => <Link key={String(label)} href={String(href)} className="group"><p className={`${LABEL} transition group-hover:text-emerald-700 dark:group-hover:text-emerald-300`}>{label}</p><p className="mt-1 font-mono text-lg font-semibold tabular-nums text-zinc-950 dark:text-white">{value}</p></Link>)}</div></section>

        <section className={`${CARD} p-4 sm:p-5`}><SectionHeading title="Recent financial transactions" description="The latest recorded movements in this scope." action={<Link href="/dashboard/estate-manager/ledger" className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-300">View all ledger <ArrowRight className="h-3.5 w-3.5" /></Link>} /><div className="mt-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between"><div className="relative w-full md:max-w-sm"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" /><input value={transactionQuery} onChange={(event) => setTransactionQuery(event.target.value)} placeholder="Search reference, property or category" className={`${INPUT} w-full pl-9`} aria-label="Search transactions" /></div><div className="flex items-center gap-2"><Filter className="h-4 w-4 text-zinc-400" /><select value={transactionStatus} onChange={(event) => setTransactionStatus(event.target.value)} className={INPUT} aria-label="Transaction status"><option value="all">All statuses</option>{Array.from(new Set(financials.recentTransactions.map((transaction) => transaction.status))).map((status) => <option key={status} value={status}>{statusMeta[status]?.label ?? status}</option>)}</select></div></div>{visibleTransactions.length > 0 ? <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[850px] text-left"><thead><tr className="border-b border-zinc-100 dark:border-zinc-800"><th className={`${LABEL} py-3 pr-4`}>Reference</th><th className={`${LABEL} px-4 py-3`}>Description</th><th className={`${LABEL} px-4 py-3`}>Property</th><th className={`${LABEL} px-4 py-3`}>Category</th><th className={`${LABEL} px-4 py-3 text-right`}>Amount</th><th className={`${LABEL} px-4 py-3`}>Date</th><th className={`${LABEL} px-4 py-3`}>Status</th><th className={`${LABEL} py-3 pl-4 text-right`}>Action</th></tr></thead><tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">{visibleTransactions.map((transaction) => { const meta = statusMeta[transaction.status] ?? { label: transaction.status, tone: 'text-zinc-600 dark:text-zinc-300', Icon: Clock3 }; const StatusIcon = meta.Icon; return <tr key={transaction.id} className="transition hover:bg-zinc-50 dark:hover:bg-zinc-800/30"><td className="max-w-[150px] truncate py-3.5 pr-4 font-mono text-xs text-zinc-700 dark:text-zinc-300">{transaction.reference}</td><td className="max-w-[200px] truncate px-4 py-3.5 text-sm text-zinc-900 dark:text-white">{transaction.description}</td><td className="max-w-[160px] truncate px-4 py-3.5 text-sm text-zinc-600 dark:text-zinc-400">{transaction.property}</td><td className="px-4 py-3.5 text-xs text-zinc-600 dark:text-zinc-400">{transaction.category}</td><td className="whitespace-nowrap px-4 py-3.5 text-right font-mono text-sm font-semibold text-zinc-900 dark:text-white">{formatNgn(transaction.amount)}</td><td className="whitespace-nowrap px-4 py-3.5 text-xs text-zinc-600 dark:text-zinc-400">{formatDate(transaction.date)}</td><td className={`whitespace-nowrap px-4 py-3.5 text-xs font-medium ${meta.tone}`}><StatusIcon className="mr-1 inline h-3.5 w-3.5" />{meta.label}</td><td className="py-3.5 pl-4 text-right"><Link href={transaction.href} aria-label={`Open ${transaction.reference}`} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-white"><ArrowRight className="h-4 w-4" /></Link></td></tr>; })}</tbody></table></div> : <div className="mt-4 rounded-lg border border-dashed border-zinc-200 p-10 text-center dark:border-zinc-800"><Wallet className="mx-auto h-5 w-5 text-zinc-400" /><p className="mt-2 text-sm font-medium text-zinc-900 dark:text-white">No transactions match this filter</p><p className={`mt-1 ${MUTED}`}>Try a different search or status.</p></div>}<div className="mt-4 flex items-center justify-between border-t border-zinc-100 pt-3 dark:border-zinc-800"><span className={MUTED}>Showing {visibleTransactions.length} of {filteredTransactions.length} records</span><div className="flex items-center gap-1"><button onClick={() => setTransactionPage((page) => Math.max(1, page - 1))} disabled={transactionPage <= 1} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 transition hover:bg-zinc-100 disabled:opacity-30 dark:hover:bg-zinc-800" aria-label="Previous transactions"><ChevronLeft className="h-4 w-4" /></button><span className="px-2 text-xs font-medium tabular-nums text-zinc-600 dark:text-zinc-300">{transactionPage} / {transactionPageCount}</span><button onClick={() => setTransactionPage((page) => Math.min(transactionPageCount, page + 1))} disabled={transactionPage >= transactionPageCount} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 transition hover:bg-zinc-100 disabled:opacity-30 dark:hover:bg-zinc-800" aria-label="Next transactions"><ChevronRight className="h-4 w-4" /></button></div></div></section>
      </main>
    </DashboardShell>
  );
}

function Breakdown({ title, description, rows, viewAllHref }: { title: string; description: string; rows: FinancialData['revenueBreakdown']; viewAllHref: string }) {
  return <div className={`${CARD} p-4 sm:p-5`}><SectionHeading title={title} description={description} action={<Link href={viewAllHref} className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-300">View all <ArrowRight className="h-3.5 w-3.5" /></Link>} /><div className="mt-2 overflow-x-auto"><table className="w-full min-w-[600px] text-left"><thead><tr className="border-b border-zinc-100 dark:border-zinc-800"><th className={`${LABEL} py-3 pr-3`}>Source</th><th className={`${LABEL} px-3 py-3 text-right`}>Billed</th><th className={`${LABEL} px-3 py-3 text-right`}>Collected</th><th className={`${LABEL} px-3 py-3 text-right`}>Outstanding</th><th className={`${LABEL} px-3 py-3 text-right`}>Share</th><th className={`${LABEL} py-3 pl-3 text-right`}>Txns</th></tr></thead><tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">{rows.length > 0 ? rows.map((row) => <tr key={row.label} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/30"><td className="py-3.5 pr-3 text-sm font-medium text-zinc-900 dark:text-white">{row.label}</td><td className="px-3 py-3.5 text-right font-mono text-sm text-zinc-700 dark:text-zinc-300">{formatNgn(row.billed)}</td><td className="px-3 py-3.5 text-right font-mono text-sm text-emerald-700 dark:text-emerald-300">{formatNgn(row.collected)}</td><td className="px-3 py-3.5 text-right font-mono text-sm text-amber-700 dark:text-amber-300">{formatNgn(row.outstanding)}</td><td className="px-3 py-3.5 text-right font-mono text-sm text-zinc-600 dark:text-zinc-400">{row.percentage.toFixed(1)}%</td><td className="py-3.5 pl-3 text-right font-mono text-sm text-zinc-600 dark:text-zinc-400">{row.transactions}</td></tr>) : <tr><td colSpan={6} className="py-10 text-center text-xs text-zinc-500 dark:text-zinc-400">No revenue records in the selected period.</td></tr>}</tbody></table></div></div>;
}

function ExpenseBreakdown({ rows }: { rows: FinancialData['expenseBreakdown'] }) {
  return <div className={`${CARD} p-4 sm:p-5`}><SectionHeading title="Expense allocations" description="Incurred and paid operating records. Supplier disbursements are not inferred." action={<Link href="/dashboard/estate-manager/ledger" className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-300">View ledger <ArrowRight className="h-3.5 w-3.5" /></Link>} /><div className="mt-2 overflow-x-auto"><table className="w-full min-w-[600px] text-left"><thead><tr className="border-b border-zinc-100 dark:border-zinc-800"><th className={`${LABEL} py-3 pr-3`}>Category</th><th className={`${LABEL} px-3 py-3 text-right`}>Incurred</th><th className={`${LABEL} px-3 py-3 text-right`}>Paid</th><th className={`${LABEL} px-3 py-3 text-right`}>Outstanding</th><th className={`${LABEL} px-3 py-3 text-right`}>Share</th><th className={`${LABEL} py-3 pl-3 text-right`}>Txns</th></tr></thead><tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">{rows.length > 0 ? rows.map((row) => <tr key={row.label} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/30"><td className="py-3.5 pr-3 text-sm font-medium text-zinc-900 dark:text-white">{row.label}</td><td className="px-3 py-3.5 text-right font-mono text-sm text-zinc-700 dark:text-zinc-300">{formatNgn(row.incurred)}</td><td className="px-3 py-3.5 text-right font-mono text-sm text-rose-700 dark:text-rose-300">{formatNgn(row.paid)}</td><td className="px-3 py-3.5 text-right font-mono text-sm text-amber-700 dark:text-amber-300">{formatNgn(row.outstanding)}</td><td className="px-3 py-3.5 text-right font-mono text-sm text-zinc-600 dark:text-zinc-400">{row.percentage.toFixed(1)}%</td><td className="py-3.5 pl-3 text-right font-mono text-sm text-zinc-600 dark:text-zinc-400">{row.transactions}</td></tr>) : <tr><td colSpan={6} className="py-10 text-center text-xs text-zinc-500 dark:text-zinc-400">No operating expense records in the selected period.</td></tr>}</tbody></table></div></div>;
}
