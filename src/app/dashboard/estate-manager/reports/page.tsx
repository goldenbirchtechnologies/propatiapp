'use client';

import { useTranslations, useLocale } from 'next-intl';
import { useState, useCallback, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { base, Empty, Heading, Metric, Loading, money } from '../_finance/ui';
import { FileText, Wallet, ChartNoAxesCombined, ArrowUpRight } from 'lucide-react';
import { useActiveOrganization } from '@/contexts/ActiveOrganizationContext';
import { NoOrgState } from '@/components/organizations/NoOrgState';
import {
  Download,
  Loader2,
  TrendingUp,
  CheckCircle2,
  Hourglass,
  AlertCircle,
  PieChart,
} from 'lucide-react';
import {
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart as RechartsPie,
  Pie,
  Cell,
  Legend,
  LineChart,
  Line,
} from 'recharts';

type TxnStatus =
  'completed' | 'paid' | 'released' | 'pending' | 'in_escrow' | 'failed' | 'cancelled' | 'refunded';

interface RecentTxn {
  id: string;
  description: string;
  reference: string | null;
  amount: number;
  status: TxnStatus;
  createdAt: string;
  type: string;
}

const REPORT_TYPES = [
  { value: 'pl', label: 'Profit & Loss (P&L)' },
  { value: 'balance-sheet', label: 'Balance Sheet' },
  { value: 'cashflow', label: 'Cash Flow' },
] as const;

const FORMAT_OPTIONS = [
  { value: 'csv', label: 'CSV' },
  { value: 'pdf', label: 'PDF' },
] as const;

const PERIOD_OPTIONS = [
  { value: 'week', label: 'This Week' },
  { value: 'month', label: 'This Month' },
  { value: 'quarter', label: 'This Quarter' },
  { value: 'year', label: 'This Year' },
] as const;

function isoDay(value: Date) {
  return [
    value.getFullYear(),
    String(value.getMonth() + 1).padStart(2, '0'),
    String(value.getDate()).padStart(2, '0'),
  ].join('-');
}
function getPeriodDates(period: string): { from: string; to: string } {
  const now = new Date();
  const to = isoDay(now);
  let from: string;
  switch (period) {
    case 'week': {
      const weekStart = new Date(now);
      weekStart.setDate(now.getDate() - now.getDay());
      from = isoDay(weekStart);
      break;
    }
    case 'month':
      from = isoDay(new Date(now.getFullYear(), now.getMonth(), 1));
      break;
    case 'quarter': {
      const qStart = Math.floor(now.getMonth() / 3) * 3;
      from = isoDay(new Date(now.getFullYear(), qStart, 1));
      break;
    }
    default:
      from = isoDay(new Date(now.getFullYear(), 0, 1));
  }
  return { from, to };
}

interface Summary {
  totalRevenue: number;
  totalExpenses: number;
  netProfit: number;
  margin: number;
  unitCount: number;
  collected: number;
  growth: number | null;
  monthlyTrend: { month: string; revenue: number; expenses: number; profit: number }[];
  revenueBreakdown: { label: string; amount: number }[];
}
export default function EstateManagerReportsPage() {
  const copyText = useTranslations();
  const regionTag = useLocale() + '-NG';

  const { organization: activeOrg, loading: orgLoading } = useActiveOrganization();
  const [period, setPeriod] = useState('month');
  const [reportType, setReportType] = useState<string>('pl');
  const [format, setFormat] = useState<string>('csv');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pl, setPl] = useState<Summary | null>(null);
  const [plLoading, setPlLoading] = useState(false);
  const [txns, setTxns] = useState<RecentTxn[]>([]);
  const [txnsLoading, setTxnsLoading] = useState(false);

  const { from, to } = useMemo(() => getPeriodDates(period), [period]);

  useEffect(() => {
    if (!activeOrg) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ orgId: activeOrg.id, from, to });
    setPlLoading(true);
    setError(null);
    setPl(null);
    fetch('/api/dashboard/estate-manager/financials?' + params, {
      signal: controller.signal,
      cache: 'no-store',
    })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!data.pl) throw new Error();
        if (!controller.signal.aborted)
          setPl({ ...data.pl, collected: data.kpis.collected, growth: data.kpis.change.billed });
      })
      .catch(() => {
        if (!controller.signal.aborted) setError('Could not load the financial summary.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setPlLoading(false);
      });
    return () => controller.abort();
  }, [activeOrg, from, to]);
  // Fetch recent wallet transactions for the table
  useEffect(() => {
    if (!activeOrg) return;
    let cancelled = false;
    setTxnsLoading(true);
    fetch(`/api/wallet/transactions?orgId=${activeOrg.id}&limit=10`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((json) => {
        if (!cancelled) {
          const raw = json.items || json.data || [];
          setTxns(
            raw.map((t: RecentTxn) => ({
              id: t.id,
              description: t.description || t.reference || 'Transaction',
              reference: t.reference || null,
              amount: Number(t.amount || 0),
              status: t.status as TxnStatus,
              createdAt: t.createdAt,
              type: t.type,
            }))
          );
        }
      })
      .catch(() => {
        if (!cancelled) setTxns([]);
      })
      .finally(() => {
        if (!cancelled) setTxnsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeOrg]);

  const downloadReport = useCallback(async () => {
    if (!activeOrg) return;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        type: reportType,
        format,
        from,
        to,
        orgId: activeOrg.id,
      });
      const res = await fetch(`/api/reports/export?${params.toString()}`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `Server error ${res.status}`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const ext = format === 'pdf' ? 'pdf' : 'csv';
      const a = document.createElement('a');
      a.href = url;
      a.download = `${reportType}-report-${from}-to-${to}.${ext}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download failed');
    } finally {
      setLoading(false);
    }
  }, [reportType, format, from, to, activeOrg]);

  const revenueTrend = pl?.monthlyTrend ?? [];
  const pieData =
    pl?.revenueBreakdown
      .filter((r) => r.amount > 0)
      .map((r) => ({ name: r.label, value: r.amount })) ?? [];
  const COLORS = ['#138269', '#e6ad65', '#6497ac', '#8daf8b', '#657778'];
  const statusIcon = (s: TxnStatus) => {
    switch (s) {
      case 'completed':
      case 'paid':
      case 'released':
        return <CheckCircle2 className="h-4 w-4 text-primary" />;
      case 'pending':
      case 'in_escrow':
        return <Hourglass className="h-4 w-4 text-amber-500" />;
      case 'failed':
      case 'cancelled':
      case 'refunded':
        return <AlertCircle className="h-4 w-4 text-rose-500" />;
      default:
        return <AlertCircle className="h-4 w-4 text-zinc-400" />;
    }
  };

  if (orgLoading) return <Loading />;
  if (!activeOrg)
    return (
      <NoOrgState
        title={copyText('workflow.organisation')}
        description="Select or create an organization to view reports."
      />
    );

  return (
    <div className="ef">
      <Heading
        title={copyText('sections.financialReports')}
        description={'Billing, expenses and net income for ' + activeOrg.name + '.'}
      >
        <Link className="ef-btn" href={base + '/reports/revenue-signature'}>
          <ChartNoAxesCombined />
          Revenue signature
          <ArrowUpRight />
        </Link>
      </Heading>
      <div className="ef-panel">
        <div className="ef-tools">
          <h2>Report settings</h2>
          <select
            aria-label={copyText('workflow.period')}
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
          >
            {PERIOD_OPTIONS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
          <select
            aria-label="Report type"
            value={reportType}
            onChange={(e) => setReportType(e.target.value)}
          >
            {REPORT_TYPES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
          <select
            aria-label="File format"
            value={format}
            onChange={(e) => setFormat(e.target.value)}
          >
            {FORMAT_OPTIONS.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>

          <button className="ef-btn ef-primary" onClick={downloadReport} disabled={loading}>
            {loading ? <Loader2 className="animate-spin" /> : <Download />}
            {loading ? copyText('common.preparing') : copyText('workflow.exportReport')}
          </button>
        </div>
      </div>
      {error && (
        <p className="ef-error" role="alert">
          {error}
        </p>
      )}
      {plLoading ? (
        <Loading />
      ) : (
        <>
          <section className="ef-metrics" aria-label="Performance">
            <Metric
              icon={FileText}
              label={copyText('workspace.billed')}
              value={pl ? money(pl.totalRevenue) : '—'}
              hint={pl && pl.unitCount + ' units'}
            />
            <Metric
              icon={Wallet}
              label={copyText('common.collected')}
              value={pl ? money(pl.collected) : '—'}
              hint="Payments received"
            />
            <Metric
              icon={TrendingUp}
              label="Net income"
              value={pl ? money(pl.netProfit) : '—'}
              hint={pl && pl.totalRevenue > 0 ? pl.margin + '% margin' : 'After paid expenses'}
            />
            <Metric
              icon={ChartNoAxesCombined}
              label="Billing growth"
              value={
                pl?.growth == null ? '—' : (pl.growth > 0 ? '+' : '') + pl.growth.toFixed(1) + '%'
              }
              hint="Compared with prior period"
            />
          </section>
          <div className="ef-charts">
            <section className="ef-panel p-5">
              <h2>Revenue and expenses</h2>
              {!revenueTrend.some((m) => m.revenue || m.expenses || m.profit) ? (
                <Empty icon={TrendingUp} title="No activity this period">
                  <p>Choose another period to see monthly totals.</p>
                </Empty>
              ) : (
                <div className="ef-chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={revenueTrend} margin={{ right: 14, top: 10 }}>
                      <CartesianGrid
                        strokeDasharray="4 4"
                        vertical={false}
                        stroke="var(--border)"
                      />
                      <XAxis
                        dataKey="month"
                        tick={{ fontSize: 11 }}
                        tickLine={false}
                        axisLine={false}
                      />
                      <YAxis
                        tickFormatter={(v) =>
                          new Intl.NumberFormat(regionTag, { notation: 'compact' }).format(v)
                        }
                        tick={{ fontSize: 11 }}
                        tickLine={false}
                        axisLine={false}
                        width={45}
                      />
                      <Tooltip
                        formatter={(v) => money(Number(v))}
                        contentStyle={{
                          backgroundColor: 'var(--card)',
                          border: 'var(--em-line)',
                          borderRadius: 10,
                        }}
                      />
                      <Legend iconType="circle" iconSize={8} />
                      <Line name="Billed" dataKey="revenue" stroke={COLORS[0]} strokeWidth={2.5} />
                      <Line
                        name="Expenses"
                        dataKey="expenses"
                        stroke={COLORS[1]}
                        strokeWidth={2.5}
                      />
                      <Line name="Net cash" dataKey="profit" stroke={COLORS[2]} strokeWidth={2.5} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>
            <section className="ef-panel p-5">
              <h2>Billed by source</h2>
              {!pieData.length ? (
                <Empty icon={PieChart} title="No billed revenue">
                  <p>Issued bills will appear by category here.</p>
                </Empty>
              ) : (
                <div className="ef-chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <RechartsPie>
                      <Pie
                        data={pieData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={55}
                        outerRadius={85}
                        paddingAngle={2}
                      >
                        {pieData.map((_, i) => (
                          <Cell key={`cell-${i}`} fill={COLORS[i % COLORS.length]} />
                        ))}
                      </Pie>

                      <Legend iconSize={8} iconType="circle" />
                      <Tooltip
                        formatter={(v) => money(Number(v))}
                        contentStyle={{ backgroundColor: 'var(--card)', borderRadius: 10 }}
                      />
                    </RechartsPie>
                  </ResponsiveContainer>
                </div>
              )}
            </section>
          </div>
        </>
      )}
      <section className="ef-panel">
        <div className="ef-tools">
          <h2>Recent wallet transactions</h2>
          <Link className="ef-btn" href={base + '/ledger'}>
            {copyText('workflow.ledger')}
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800">
                <th className="p-4 text-left text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                  {copyText('workspace.transactions')}
                </th>
                <th className="p-4 text-right text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                  {copyText('common.amount')}
                </th>
                <th className="p-4 text-left text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                  {copyText('common.date')}
                </th>
              </tr>
            </thead>
            <tbody>
              {txnsLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i} className="border-b border-zinc-200 dark:border-zinc-800">
                    <td className="p-4">
                      <div className="h-4 w-3/4 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
                    </td>
                    <td className="p-4 text-right">
                      <div className="h-4 w-20 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800 ml-auto" />
                    </td>
                    <td className="p-4">
                      <div className="h-4 w-24 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
                    </td>
                  </tr>
                ))
              ) : txns.length === 0 ? (
                <tr>
                  <td
                    colSpan={3}
                    className="p-8 text-center text-sm text-zinc-600 dark:text-zinc-400"
                  >
                    No recent transactions — transactions appear once collections or disbursements
                    are processed.
                  </td>
                </tr>
              ) : (
                txns.map((r) => (
                  <tr
                    key={r.id}
                    className="border-b border-zinc-200 transition-colors hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800/40"
                  >
                    <td className="p-4 text-sm">
                      <div className="flex items-center gap-2.5">
                        <div className="flex-shrink-0">{statusIcon(r.status)}</div>
                        <div>
                          <span className="font-medium text-zinc-900 dark:text-white">
                            {r.description}
                          </span>
                          <div className="text-xs text-zinc-500 dark:text-zinc-400">
                            {r.reference || ''}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="p-4 text-right font-mono text-sm text-zinc-900 dark:text-white">
                      {money(Number(r.amount))}
                    </td>
                    <td className="p-4 text-sm text-zinc-600 dark:text-zinc-400">
                      {new Date(r.createdAt).toLocaleDateString(regionTag, {
                        day: 'numeric',
                        month: 'short',
                      })}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
