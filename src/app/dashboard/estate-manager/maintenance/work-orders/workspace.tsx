'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ClipboardList, Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import MaintenanceSectionFrame from '../MaintenanceSectionFrame';

type WorkOrder = { id: string; reference: string; title: string; status: string; approvalStatus: string; scheduledAt: string | null; estimatedCost: string | number | null; approvedBudget: string | number | null; finalCost: string | number | null; contractor: { businessName: string; verifiedAt: string | null } | null; ticket: { id: string; reference: string | null; title: string; status: string; priority: string; listing: { title: string } | null; space: { identifier: string | null; property: { name: string } } | null; unit: { unitNumber: string } | null } };
type Response = { data: WorkOrder[]; pagination: { page: number; totalPages: number; total: number }; summary: Record<string, number> };
const inputClass = 'h-9 rounded-md border border-input bg-white px-3 text-sm dark:bg-zinc-900';
const statusText: Record<string, string> = { draft: 'Draft', awaiting_approval: 'Awaiting approval', approved: 'Approved', assigned: 'Assigned', scheduled: 'Scheduled', in_progress: 'In progress', on_hold: 'On hold', completed: 'Completed', cancelled: 'Cancelled' };

export default function WorkOrdersWorkspace() {
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get('status');
    if (requested === 'awaiting_approval' || Object.keys(statusText).includes(requested ?? '')) setStatus(requested ?? '');
  }, []);
  const query = new URLSearchParams({ page: String(page), limit: '50' });
  if (status) query.set('status', status);
  if (search.trim()) query.set('q', search.trim());
  const dataQuery = useQuery({ queryKey: ['maintenance-work-orders-list', query.toString()], queryFn: async () => {
    const response = await fetch(`/api/maintenance/work-orders?${query.toString()}`, { cache: 'no-store' });
    const json = await response.json(); if (!response.ok) throw new Error(json.error || 'Work orders could not be loaded'); return json as Response;
  } });
  const result = dataQuery.data;
  return <MaintenanceSectionFrame title="Work orders" description="Authorised repair work, approvals, contractor visits and verified completion.">
    <div className="flex flex-wrap items-end justify-between gap-3 rounded-lg border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="relative min-w-[220px] flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" /><Input className="pl-9" aria-label="Search work orders" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search work or request reference, property, contractor" /></div>
      <label className="space-y-1 text-xs font-medium text-muted-foreground">Status<select className={cn(inputClass, 'block min-w-48')} value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}><option value="">All statuses</option>{Object.entries(statusText).map(([key, value]) => <option key={key} value={key}>{value}</option>)}</select></label>
      <Link href="/dashboard/estate-manager/maintenance" className="inline-flex h-9 items-center rounded-md border border-zinc-300 px-3 text-sm font-medium hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800">Open requests</Link>
    </div>
    <section className="overflow-hidden rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3 dark:border-zinc-800"><div><h2 className="text-sm font-semibold">Repair work orders</h2><p className="mt-0.5 text-xs text-muted-foreground">{result?.pagination.total ?? 0} authorised records</p></div><div className="flex items-center gap-3 text-xs text-muted-foreground"><span>{result?.summary.awaiting_approval ?? 0} awaiting approval</span><span>{result?.summary.in_progress ?? 0} in progress</span></div></div>
      {dataQuery.isError ? <div role="alert" className="m-4 rounded-md bg-rose-50 p-4 text-sm text-rose-800 dark:bg-rose-950/30 dark:text-rose-200">{dataQuery.error.message}<Button variant="outline" size="sm" className="ml-3" onClick={() => dataQuery.refetch()}>Try again</Button></div> : dataQuery.isLoading ? <div className="space-y-2 p-4"><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /></div> : result?.data.length ? <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-zinc-50 text-[10px] uppercase tracking-wide text-muted-foreground dark:bg-zinc-950/50"><tr><th className="px-4 py-3">Work order</th><th className="px-4 py-3">Request / property</th><th className="px-4 py-3">Contractor</th><th className="px-4 py-3">Schedule</th><th className="px-4 py-3">Budget / final</th><th className="px-4 py-3">Status</th></tr></thead><tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">{result.data.map((item) => <tr key={item.id} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/30"><td className="px-4 py-3"><Link href={`/dashboard/estate-manager/maintenance/${item.ticket.id}`} className="font-medium hover:text-primary">{item.title}</Link><p className="mt-0.5 font-mono text-[10px] text-muted-foreground">{item.reference}</p></td><td className="px-4 py-3"><p className="max-w-56 truncate text-xs font-medium">{item.ticket.title}</p><p className="mt-0.5 text-[11px] text-muted-foreground">{item.ticket.space?.property.name ?? item.ticket.listing?.title ?? 'Property'}{item.ticket.unit?.unitNumber || item.ticket.space?.identifier ? ` · ${item.ticket.unit?.unitNumber ?? item.ticket.space?.identifier}` : ''}</p></td><td className="px-4 py-3 text-xs">{item.contractor?.businessName ?? 'Unassigned'}{item.contractor && !item.contractor.verifiedAt && <p className="text-[10px] text-amber-700">Verification required</p>}</td><td className="px-4 py-3 text-xs">{item.scheduledAt ? new Date(item.scheduledAt).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' }) : 'Not scheduled'}</td><td className="px-4 py-3 text-xs">{item.approvedBudget == null && item.estimatedCost == null ? 'Budget not recorded' : `₦${Number(item.approvedBudget ?? item.estimatedCost).toLocaleString('en-NG')}`} / {item.finalCost == null ? '—' : `₦${Number(item.finalCost).toLocaleString('en-NG')}`}</td><td className="px-4 py-3"><span className={cn('rounded-full px-2 py-1 text-[10px] font-semibold', item.approvalStatus === 'pending' ? 'bg-amber-50 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200' : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300')}>{statusText[item.status] ?? item.status.replaceAll('_', ' ')}</span>{item.approvalStatus === 'pending' && <p className="mt-1 inline-flex items-center gap-1 text-[10px] text-amber-700 dark:text-amber-300"><AlertTriangle className="h-3 w-3" aria-hidden="true" />Landlord approval</p>}</td></tr>)}</tbody></table></div> : <div className="flex min-h-52 flex-col items-center justify-center text-center"><ClipboardList className="h-8 w-8 text-muted-foreground" aria-hidden="true" /><h3 className="mt-3 text-sm font-semibold">No work orders found</h3><p className="mt-1 max-w-sm text-xs text-muted-foreground">Open a maintenance request and create a separate work order when repair activity is authorised.</p></div>}
      {result && result.pagination.totalPages > 1 && <div className="flex items-center justify-between border-t border-zinc-200 px-4 py-3 text-xs dark:border-zinc-800"><span>Page {result.pagination.page} of {result.pagination.totalPages}</span><div className="flex gap-2"><Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button><Button variant="outline" size="sm" disabled={page >= result.pagination.totalPages} onClick={() => setPage(page + 1)}>Next</Button></div></div>}
    </section>
  </MaintenanceSectionFrame>;
}
