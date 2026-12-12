'use client';

import { useQuery } from '@tanstack/react-query';
import { BarChart3, Clock3, RefreshCw, Wrench } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import MaintenanceSectionFrame from '../MaintenanceSectionFrame';

type Report = { period: { from: string; to: string }; requestVolume: number; averageResolutionHours: number | null; overdueRequests: number; byCategory: { category: string; count: number }[]; byPriority: { priority: string; count: number }[]; byStatus: { status: string; count: number }[]; workOrders: { total: number; active: number; completed: number; estimatedTotal: number; finalCostTotal: number } };

export default function MaintenanceReportsWorkspace() {
  const query = useQuery({ queryKey: ['maintenance-reports'], queryFn: async () => { const response = await fetch('/api/maintenance/reports?from=' + encodeURIComponent(new Date(Date.now() - 90 * 86_400_000).toISOString()), { cache: 'no-store' }); const json = await response.json(); if (!response.ok) throw new Error(json.error || 'Maintenance report could not be loaded'); return json.data as Report; } });
  const report = query.data;
  const maxCategory = Math.max(1, ...(report?.byCategory.map((item) => item.count) ?? []));
  const metrics: { Icon: LucideIcon; label: string; value: string }[] = report ? [
    { Icon: BarChart3, label: 'Requests', value: report.requestVolume.toLocaleString('en-NG') },
    { Icon: Clock3, label: 'Average resolution', value: report.averageResolutionHours == null ? 'No completed records' : `${report.averageResolutionHours} hours` },
    { Icon: Wrench, label: 'Overdue requests', value: report.overdueRequests.toLocaleString('en-NG') },
    { Icon: Wrench, label: 'Work orders', value: `${report.workOrders.completed} completed · ${report.workOrders.active} active` },
  ] : [];
  return <MaintenanceSectionFrame title="Reports" description="Request, service and expenditure reporting from recorded maintenance activity in the last 90 days.">
    {query.isError ? <div role="alert" className="rounded-lg bg-rose-50 p-4 text-sm text-rose-800 dark:bg-rose-950/30">{query.error.message}<Button size="sm" variant="outline" className="ml-3" onClick={() => query.refetch()}><RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />Retry</Button></div> : query.isLoading ? <div className="grid gap-3 md:grid-cols-3">{[0, 1, 2].map((item) => <div key={item} className="h-24 animate-pulse rounded-lg bg-zinc-100 dark:bg-zinc-800" />)}</div> : report ? <>
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{metrics.map(({ Icon, label, value }) => <div key={label} className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"><div className="flex items-center gap-2 text-xs text-muted-foreground"><Icon className="h-4 w-4" aria-hidden="true" />{label}</div><p className="mt-2 text-lg font-semibold">{value}</p></div>)}</section>
      <section className="grid gap-4 lg:grid-cols-2"><article className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"><h2 className="text-sm font-semibold">Requests by category</h2>{report.byCategory.length ? <div className="mt-4 space-y-3">{report.byCategory.map((item) => <div key={item.category}><div className="mb-1 flex justify-between text-xs"><span className="capitalize">{item.category.replaceAll('_', ' ')}</span><span className="tabular-nums text-muted-foreground">{item.count}</span></div><div className="h-2 rounded-full bg-zinc-100 dark:bg-zinc-800"><div className="h-full rounded-full bg-emerald-600" style={{ width: `${item.count / maxCategory * 100}%` }} /></div></div>)}</div> : <p className="mt-4 text-xs text-muted-foreground">No requests were recorded in this period.</p>}</article>
      <article className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"><h2 className="text-sm font-semibold">Work order cost summary</h2><div className="mt-4 grid gap-4 sm:grid-cols-2"><div><p className="text-xs text-muted-foreground">Estimated work orders</p><p className="mt-1 text-lg font-semibold">₦{report.workOrders.estimatedTotal.toLocaleString('en-NG')}</p></div><div><p className="text-xs text-muted-foreground">Recorded final costs</p><p className="mt-1 text-lg font-semibold">₦{report.workOrders.finalCostTotal.toLocaleString('en-NG')}</p></div></div><p className="mt-4 border-t border-zinc-100 pt-3 text-xs text-muted-foreground dark:border-zinc-800">A recorded final cost does not mean that payment has been made.</p><div className="mt-3 space-y-2">{report.byPriority.map((item) => <p key={item.priority} className="flex justify-between text-xs"><span className="capitalize">{item.priority} requests</span><span className="tabular-nums">{item.count}</span></p>)}</div></article></section>
      <section className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800"><h2 className="text-sm font-semibold">Current request statuses</h2><div className="mt-3 flex flex-wrap gap-2">{report.byStatus.map((item) => <span key={item.status} className="rounded-full bg-zinc-100 px-3 py-1.5 text-xs dark:bg-zinc-800">{item.status.replaceAll('_', ' ')} · {item.count}</span>)}</div></section>
    </> : null}
  </MaintenanceSectionFrame>;
}
