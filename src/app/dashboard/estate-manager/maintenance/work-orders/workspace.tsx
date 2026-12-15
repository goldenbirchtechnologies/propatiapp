'use client';

import { useTranslations, useLocale } from 'next-intl';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Clock3,
  Wrench,
  CalendarDays,
  CheckCircle2,
  AlertTriangle,
  ClipboardList,
  Search,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import MaintenanceSectionFrame, { Empty, Metric } from '../MaintenanceSectionFrame';

type WorkOrder = {
  id: string;
  reference: string;
  title: string;
  status: string;
  approvalStatus: string;
  scheduledAt: string | null;
  estimatedCost: string | number | null;
  approvedBudget: string | number | null;
  finalCost: string | number | null;
  contractor: { businessName: string; verifiedAt: string | null } | null;
  ticket: {
    id: string;
    reference: string | null;
    title: string;
    status: string;
    priority: string;
    listing: { title: string } | null;
    space: { identifier: string | null; property: { name: string } } | null;
    unit: { unitNumber: string } | null;
  };
};
type Response = {
  data: WorkOrder[];
  pagination: { page: number; totalPages: number; total: number };
  summary: Record<string, number>;
};
const inputClass = 'h-9 rounded-md border border-input bg-white px-3 text-sm dark:bg-zinc-900';
const statusText: Record<string, string> = {
  draft: 'Draft',
  awaiting_approval: 'Awaiting approval',
  approved: 'Approved',
  assigned: 'Assigned',
  scheduled: 'Scheduled',
  in_progress: 'In progress',
  on_hold: 'On hold',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export default function WorkOrdersWorkspace() {
  const copyText = useTranslations();
  const regionTag = useLocale() + '-NG';

  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get('status');
    if (requested && Object.keys(statusText).includes(requested)) setStatus(requested ?? '');
  }, []);
  const query = new URLSearchParams({ page: String(page), limit: '50' });
  if (status) query.set('status', status);
  if (search.trim()) query.set('q', search.trim());
  const dataQuery = useQuery({
    placeholderData: keepPreviousData,
    queryKey: ['maintenance-work-orders-list', query.toString()],
    queryFn: async () => {
      const response = await fetch(`/api/maintenance/work-orders?${query.toString()}`, { cache: 'no-store' });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || 'Work orders could not be loaded');
      return json as Response;
    },
  });
  const result = dataQuery.data;
  const reset = () => {
    setSearch('');
    setStatus('');
    setPage(1);
  };
  return (
    <MaintenanceSectionFrame
      title="Work orders"
      description="Manage repair approvals, contractor visits and completed work."
      actions={
        <Button asChild>
          <Link href="/dashboard/estate-manager/maintenance">
            {copyText('dashboard.openRequests')}
            <ArrowRight aria-hidden />
          </Link>
        </Button>
      }
    >
      {result && (
        <section className="mm-stats" aria-label="Work order overview">
          {(
            [
              ['awaiting_approval', Clock3, 'amber'],
              ['scheduled', CalendarDays, 'blue'],
              ['in_progress', Wrench],
              ['completed', CheckCircle2],
            ] as const
          ).map(([key, icon, tone]) => (
            <Metric
              key={key}
              icon={icon}
              tone={tone}
              label={statusText[key]}
              value={result.summary[key] ?? 0}
              selected={status === key}
              onClick={() => {
                setStatus(status === key ? '' : key);
                setPage(1);
              }}
            />
          ))}
        </section>
      )}
      <section className="mm-panel">
        <header className="mm-head">
          <h2>Repair orders {result && <span className="mm-count">{result.pagination.total}</span>}</h2>
        </header>
        <div className="mm-tools">
          <div className="relative min-w-0 flex-1">
            <Search
              className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              className="pl-9"
              type="search"
              aria-label="Search work orders"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Search work orders"
            />
          </div>
          <select
            aria-label={copyText('common.status')}
            className={inputClass}
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
          >
            <option value="">{copyText('common.allStatuses')}</option>
            {Object.entries(statusText).map(([key, value]) => (
              <option key={key} value={key}>
                {value}
              </option>
            ))}
          </select>
          {(search || status) && (
            <Button variant="ghost" onClick={reset}>
              {copyText('common.clear')}
            </Button>
          )}
        </div>
        {dataQuery.isError ? (
          <div
            role="alert"
            className="m-4 rounded-md bg-rose-50 p-4 text-sm text-rose-800 dark:bg-rose-950/30 dark:text-rose-200"
          >
            {dataQuery.error.message}
            <Button variant="outline" size="sm" className="ml-3" onClick={() => dataQuery.refetch()}>
              {copyText('common.tryAgain')}
            </Button>
          </div>
        ) : dataQuery.isLoading || dataQuery.isPlaceholderData ? (
          <div className="space-y-2 p-4">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : result?.data.length ? (
          <div className="overflow-x-auto">
            <table className="mm-table">
              <thead className="bg-zinc-50 text-[10px] uppercase tracking-wide text-muted-foreground dark:bg-zinc-950/50">
                <tr>
                  <th className="px-4 py-3">Work order</th>
                  <th className="px-4 py-3">Request / property</th>
                  <th className="px-4 py-3">Contractor</th>
                  <th className="px-4 py-3">{copyText('workspace.schedule')}</th>
                  <th className="px-4 py-3">Budget / final</th>
                  <th className="px-4 py-3">{copyText('common.status')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {result.data.map((item) => (
                  <tr key={item.id} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/30">
                    <td data-label="Work order" className="px-4 py-3">
                      <Link
                        href={`/dashboard/estate-manager/maintenance/${item.ticket.id}`}
                        className="font-medium hover:text-primary"
                      >
                        {item.title}
                      </Link>
                      <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">{item.reference}</p>
                    </td>
                    <td data-label="Request / property" className="px-4 py-3">
                      <p className="max-w-56 truncate text-xs font-medium">{item.ticket.title}</p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {item.ticket.space?.property.name ?? item.ticket.listing?.title ?? copyText('common.property')}
                        {item.ticket.unit?.unitNumber || item.ticket.space?.identifier
                          ? ` · ${item.ticket.unit?.unitNumber ?? item.ticket.space?.identifier}`
                          : ''}
                      </p>
                    </td>
                    <td data-label="Contractor" className="px-4 py-3 text-xs">
                      {item.contractor?.businessName ?? copyText('common.unassigned')}
                      {item.contractor && !item.contractor.verifiedAt && (
                        <p className="text-[10px] text-amber-700">{copyText('account.verificationRequired')}</p>
                      )}
                    </td>
                    <td data-label="Schedule" className="px-4 py-3 text-xs">
                      {item.scheduledAt
                        ? new Date(item.scheduledAt).toLocaleString(regionTag, {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })
                        : 'Not scheduled'}
                    </td>
                    <td data-label="Budget / final" className="px-4 py-3 text-xs">
                      {item.approvedBudget == null && item.estimatedCost == null
                        ? 'Budget not recorded'
                        : `₦${Number(item.approvedBudget ?? item.estimatedCost).toLocaleString(regionTag)}`}{' '}
                      / {item.finalCost == null ? '—' : `₦${Number(item.finalCost).toLocaleString(regionTag)}`}
                    </td>
                    <td data-label="Status" className="px-4 py-3">
                      <span
                        className={cn(
                          'rounded-full px-2 py-1 text-[10px] font-semibold',
                          item.approvalStatus === 'pending'
                            ? 'bg-amber-50 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200'
                            : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300',
                        )}
                      >
                        {statusText[item.status] ?? item.status.replaceAll('_', ' ')}
                      </span>
                      {item.approvalStatus === 'pending' && (
                        <p className="mt-1 inline-flex items-center gap-1 text-[10px] text-amber-700 dark:text-amber-300">
                          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                          Landlord approval
                        </p>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty
            icon={ClipboardList}
            title="No work orders yet"
            description="Open a request and create a work order when the repair is ready to begin."
            reset={status || search ? reset : undefined}
          >
            <Link href="/dashboard/estate-manager/maintenance" className="mm-link">
              View requests <ArrowRight size={15} aria-hidden />
            </Link>
          </Empty>
        )}
        {result && result.pagination.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-zinc-200 px-4 py-3 text-xs dark:border-zinc-800">
            <span>
              {copyText('common.page')} {result.pagination.page} of {result.pagination.totalPages}
            </span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                {copyText('common.previous')}
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= result.pagination.totalPages}
                onClick={() => setPage(page + 1)}
              >
                {copyText('common.next')}
              </Button>
            </div>
          </div>
        )}
      </section>
    </MaintenanceSectionFrame>
  );
}
