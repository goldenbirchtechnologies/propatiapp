'use client';

import { useTranslations, useLocale } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import Link from 'next/link';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowUpRight,
  ArrowLeft,
  ArrowRight,
  Building2,
  CalendarDays,
  CheckCircle2,
  Coins,
  CircleDot,
  Clock3,
  Columns3,
  Download,
  List,
  Paperclip,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  UserRound,
  Wrench,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';

import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import MaintenanceSectionFrame, { Editor, Empty, Metric, Period } from './MaintenanceSectionFrame';
import { useMaintenanceOptions } from './useMaintenanceOptions';

type TicketStatus = 'open' | 'assigned' | 'in_progress' | 'resolved' | 'closed';
type Ticket = {
  id: string;
  reference: string | null;
  title: string;
  description: string | null;
  category: string;
  subcategory: string | null;
  priority: 'urgent' | 'high' | 'medium' | 'low';
  status: TicketStatus;
  createdAt: string;
  updatedAt: string;
  resolutionDueAt: string | null;
  scheduledAppointmentAt: string | null;
  resolvedAt: string | null;
  photoUrls: string[];
  evidence: { id: string }[];
  slaState?: string;
  listing: { id: string; title: string; address: string | null; area: string | null } | null;
  space: {
    identifier: string | null;
    name: string | null;
    property: { name: string; address: string | null };
  } | null;
  unit: {
    unitNumber: string;
    building: { name: string; streetAddress: string | null } | null;
    organization: { name: string; address: string | null } | null;
  } | null;
  raisedByUser: { id: string; fullName: string | null } | null;
  assignedToUser: { id: string; fullName: string | null } | null;
};

type MaintenanceResponse = {
  success: boolean;
  data: Ticket[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
  summary: {
    totalOpen: number;
    newRequests: number;
    inProgress: number;
    overdue: number;
    urgent: number;
    awaitingApproval: number;
    expenditure: number;
    reportingDays: number;
    awaitingVerification: number;
  };
  statusCounts: Record<TicketStatus, number>;
};

type ScheduledWorkOrder = {
  id: string;
  reference: string;
  title: string;
  scheduledAt: string | null;
  ticket: {
    id: string;
    reference: string | null;
    listing: { title: string } | null;
    space: { identifier: string | null; property: { name: string } } | null;
    unit: { unitNumber: string } | null;
  };
};
type WorkspaceView = 'board' | 'list' | 'calendar';

const columns: { status: TicketStatus; title: string; hint: string; icon: typeof CircleDot }[] = [
  { status: 'open', title: 'New', hint: 'Needs review', icon: CircleDot },
  { status: 'assigned', title: 'Assigned', hint: 'Team member selected', icon: UserRound },
  { status: 'in_progress', title: 'In progress', hint: 'Repair underway', icon: Wrench },
  { status: 'resolved', title: 'Awaiting verification', hint: 'Confirm the repair', icon: CheckCircle2 },
  { status: 'closed', title: 'Closed', hint: 'Completed requests', icon: CheckCircle2 },
];

const priorityText: Record<Ticket['priority'], string> = {
  urgent: 'Urgent',
  high: 'High',
  medium: 'Routine',
  low: 'Low',
};

const priorityStyle: Record<Ticket['priority'], string> = {
  urgent: 'bg-rose-50 text-rose-800 dark:bg-rose-500/10 dark:text-rose-300',
  high: 'bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300',
  medium: 'bg-sky-50 text-sky-800 dark:bg-sky-500/10 dark:text-sky-300',
  low: 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300',
};

const controlClass =
  'h-9 rounded-md border border-input bg-white px-3 text-sm text-foreground outline-none transition focus-visible:ring-2 focus-visible:ring-ring dark:bg-zinc-900';

function locationLabel(ticket: Ticket) {
  return (
    ticket.space?.property?.name ??
    ticket.listing?.title ??
    ticket.unit?.building?.name ??
    ticket.unit?.organization?.name ??
    'Property not recorded'
  );
}

function unitLabel(ticket: Ticket) {
  return ticket.space?.identifier ?? ticket.unit?.unitNumber ?? ticket.space?.name ?? null;
}

function dateLabel(value: string | null) {
  if (!value) return 'No response target';
  return new Date(value).toLocaleDateString('en-NG', { day: 'numeric', month: 'short' });
}

function titleize(value: string) {
  return value.replaceAll('_', ' ').replace(/\b\w/g, (character) => character.toUpperCase());
}

function TicketCard({ ticket }: { ticket: Ticket }) {
  const copyText = useTranslations();

  const isOverdue =
    ticket.slaState === 'overdue' ||
    (!!ticket.resolutionDueAt &&
      new Date(ticket.resolutionDueAt).getTime() < Date.now() &&
      !ticket.resolvedAt &&
      ticket.status !== 'closed');
  const attachmentCount = ticket.photoUrls.length + (ticket.evidence?.length ?? 0);

  return (
    <Link
      href={`/dashboard/estate-manager/maintenance/${ticket.id}`}
      className="group block rounded-lg border border-zinc-200 bg-white p-3.5 transition-colors hover:border-emerald-300 hover:bg-emerald-50/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-emerald-700 dark:hover:bg-emerald-500/[0.04]"
    >
      <div className="flex items-start justify-between gap-3">
        <span className="font-mono text-[11px] font-medium text-muted-foreground">
          {ticket.reference ?? ticket.id}
        </span>
        <span
          className={cn('rounded-full px-2 py-0.5 text-[10px] font-semibold', priorityStyle[ticket.priority])}
        >
          {ticket.priority === 'urgent' && (
            <AlertTriangle className="mr-1 inline h-3 w-3" aria-hidden="true" />
          )}
          {priorityText[ticket.priority]}
        </span>
      </div>
      <h3 className="mt-2 line-clamp-2 text-sm font-semibold leading-5 text-foreground group-hover:text-primary">
        {ticket.title}
      </h3>
      <p className="mt-2 flex items-center gap-1.5 truncate text-xs text-muted-foreground">
        <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {locationLabel(ticket)}
        {unitLabel(ticket) && <span className="truncate">· {unitLabel(ticket)}</span>}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <Wrench className="h-3 w-3" aria-hidden="true" />
          {titleize(ticket.subcategory ?? ticket.category)}
        </span>
        <span className="inline-flex items-center gap-1">
          <Clock3 className="h-3 w-3" aria-hidden="true" />
          {dateLabel(ticket.resolutionDueAt)}
        </span>
      </div>
      <div className="mt-3 flex items-center justify-between border-t border-zinc-100 pt-2.5 text-[11px] dark:border-zinc-800">
        <span className="flex min-w-0 items-center gap-1.5 truncate text-muted-foreground">
          <UserRound className="h-3 w-3 shrink-0" aria-hidden="true" />
          {ticket.raisedByUser?.fullName ?? 'Reporter not recorded'}
        </span>
        <span className="flex shrink-0 items-center gap-2 text-muted-foreground">
          {attachmentCount > 0 && (
            <span className="inline-flex items-center gap-1" title={`${attachmentCount} attachments`}>
              <Paperclip className="h-3 w-3" aria-hidden="true" />
              {attachmentCount}
            </span>
          )}
          <span>{dateLabel(ticket.createdAt)}</span>
        </span>
      </div>
      {isOverdue && (
        <div className="mt-2 inline-flex items-center gap-1 rounded bg-rose-50 px-2 py-1 text-[10px] font-semibold text-rose-800 dark:bg-rose-500/10 dark:text-rose-300">
          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
          Overdue response target
        </div>
      )}
      {ticket.assignedToUser?.fullName && (
        <p className="mt-2 text-[11px] text-muted-foreground">
          {copyText('common.assignedTo')} <span className="font-medium text-foreground">{ticket.assignedToUser.fullName}</span>
        </p>
      )}
    </Link>
  );
}

function getLocalKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export default function EstateManagerMaintenanceWorkspace() {
  const copyText = useTranslations();
  const regionTag = useLocale() + '-NG';

  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [view, setView] = useState<WorkspaceView>('board');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [category, setCategory] = useState('');
  const [target, setTarget] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [reportingDays, setReportingDays] = useState(90);
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [listingId, setListingId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [createCategory, setCreateCategory] = useState('other');
  const [createPriority, setCreatePriority] = useState('medium');
  const [calendarMonth, setCalendarMonth] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  );
  const [selectedDate, setSelectedDate] = useState(() => getLocalKey(new Date()));

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const queryString = useMemo(() => {
    const params = new URLSearchParams({
      page: String(page),
      limit: '100',
      sort,
      periodDays: String(reportingDays),
    });
    if (debouncedSearch) params.set('q', debouncedSearch);
    if (status) params.set('status', status);
    if (priority) params.set('priority', priority);
    if (category) params.set('category', category);
    if (target) params.set('target', target);
    return params.toString();
  }, [page, sort, debouncedSearch, status, priority, category, target, reportingDays]);

  const maintenanceQuery = useQuery({
    queryKey: ['estate-manager-maintenance', queryString],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const response = await fetch(`/api/maintenance?${queryString}`, { cache: 'no-store' });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || 'Maintenance requests could not be loaded');
      return json as MaintenanceResponse;
    },
  });

  const workOrderCalendarQuery = useQuery({
    queryKey: ['maintenance-work-orders-calendar'],
    queryFn: async () => {
      const response = await fetch('/api/maintenance/work-orders?limit=100', { cache: 'no-store' });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || 'Work-order appointments could not be loaded');
      return json.data as ScheduledWorkOrder[];
    },
    enabled: view === 'calendar',
  });

  const locationQuery = useMaintenanceOptions(createOpen);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const result = maintenanceQuery.data;
  const tickets = useMemo(() => result?.data ?? [], [result]);
  const metrics = result?.summary;
  const activeFilters = [status, priority, category, target].filter(Boolean).length;
  const hasFilters = !!(search || status || priority || category || target);

  const calendarEvents = useMemo(() => {
    const events = new Map<
      string,
      { key: string; href: string; label: string; title: string; location: string; reference: string }[]
    >();
    for (const ticket of tickets) {
      for (const [dateValue, label] of [
        [ticket.scheduledAppointmentAt, 'Scheduled visit'],
        [ticket.resolutionDueAt, 'Response target'],
      ] as const) {
        if (!dateValue) continue;
        const key = getLocalKey(new Date(dateValue));
        events.set(key, [
          ...(events.get(key) ?? []),
          {
            key: `${ticket.id}-${label}`,
            href: `/dashboard/estate-manager/maintenance/${ticket.id}`,
            label,
            title: ticket.title,
            location: locationLabel(ticket),
            reference: ticket.reference ?? ticket.id,
          },
        ]);
      }
    }
    for (const workOrder of workOrderCalendarQuery.data ?? []) {
      if (!workOrder.scheduledAt) continue;
      const key = getLocalKey(new Date(workOrder.scheduledAt));
      const location =
        workOrder.ticket.space?.property.name ?? workOrder.ticket.listing?.title ?? 'Managed property';
      events.set(key, [
        ...(events.get(key) ?? []),
        {
          key: workOrder.id,
          href: `/dashboard/estate-manager/maintenance/${workOrder.ticket.id}`,
          label: 'Work-order visit',
          title: workOrder.title,
          location,
          reference: workOrder.reference,
        },
      ]);
    }
    return events;
  }, [tickets, workOrderCalendarQuery.data]);

  const days = useMemo(() => {
    const first = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1);
    const offset = (first.getDay() + 6) % 7;
    const count = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 0).getDate();
    return Array.from({ length: offset + count }, (_, index) => (index < offset ? null : index - offset + 1));
  }, [calendarMonth]);

  const changeMonth = (step: number) => {
    const next = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + step, 1);
    setCalendarMonth(next);
    setSelectedDate(getLocalKey(next));
  };

  const resetFilters = () => {
    setSearch('');
    setDebouncedSearch('');
    setStatus('');
    setPriority('');
    setCategory('');
    setTarget('');
    setPage(1);
  };

  const applyMetric = (key: 'open' | 'new' | 'progress' | 'overdue' | 'urgent' | 'verification') => {
    setStatus('');
    setPriority('');
    setTarget('');
    if (key === 'open') setStatus('active');
    if (key === 'new') setStatus('open');
    if (key === 'progress') setStatus('in_progress');
    if (key === 'overdue') setTarget('overdue');
    if (key === 'urgent') setPriority('urgent');
    if (key === 'verification') setStatus('resolved');
    setPage(1);
  };

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCreating(true);
    setCreateError('');
    try {
      const response = await fetch('/api/maintenance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          listingId,
          title,
          description,
          category: createCategory,
          priority: createPriority,
        }),
      });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || 'The request could not be created');
      toast({
        title: 'Request created',
        description: `${json.data.reference ?? 'Maintenance request'} is ready for review.`,
      });
      setCreateOpen(false);
      setTitle('');
      setDescription('');
      setListingId('');
      await queryClient.invalidateQueries({ queryKey: ['estate-manager-maintenance'] });
    } catch (error) {
      setCreateError(
        error instanceof Error ? error.message : 'The request could not be created. Please try again.',
      );
    } finally {
      setCreating(false);
    }
  };

  const exportHref = `/api/maintenance/export?${queryString.replace(/(^|&)page=\d+/, '').replace(/^&/, '')}`;

  return (
    <MaintenanceSectionFrame
      title={copyText('navigation.maintenance')}
      description="Track requests, response targets and repairs across your properties."
      actions={
        <>
          <Button asChild variant="outline">
            <a href={exportHref} download>
              <Download aria-hidden />
              {copyText('common.exportCsv')}
            </a>
          </Button>
          <Button
            onClick={() => {
              setCreateError('');
              setCreateOpen(true);
            }}
          >
            <Plus aria-hidden />
            {copyText('workspace.createRequest')}
          </Button>
        </>
      }
    >
      {metrics && result ? (
        <section aria-label="Maintenance overview" className="mm-stats">
          <Metric
            label={copyText('dashboard.openRequests')}
            value={metrics.totalOpen}
            icon={Wrench}
            selected={status === 'active'}
            onClick={() => applyMetric('open')}
          >
            <button aria-pressed={status === 'open'} onClick={() => applyMetric('new')}>
              {metrics.newRequests} new <ArrowUpRight size={13} aria-hidden />
            </button>
          </Metric>
          <Metric
            label={copyText('common.inProgress')}
            tone="blue"
            value={metrics.inProgress}
            icon={RefreshCw}
            selected={status === 'in_progress'}
            onClick={() => applyMetric('progress')}
          >
            <button aria-pressed={status === 'resolved'} onClick={() => applyMetric('verification')}>
              {metrics.awaitingVerification} awaiting verification <ArrowUpRight size={13} aria-hidden />
            </button>
          </Metric>
          <Metric
            label={copyText('common.overdue')}
            tone="red"
            value={metrics.overdue}
            icon={Clock3}
            selected={target === 'overdue'}
            onClick={() => applyMetric('overdue')}
          >
            <button aria-pressed={priority === 'urgent'} onClick={() => applyMetric('urgent')}>
              {metrics.urgent} urgent <ArrowUpRight size={13} aria-hidden />
            </button>
          </Metric>
          <Metric
            label="Repair costs"
            icon={Coins}
            value={'₦' + metrics.expenditure.toLocaleString(regionTag)}
            href={'/dashboard/estate-manager/maintenance/expenses?period=' + metrics.reportingDays}
          >
            <Period
              label="Spend period"
              value={String(reportingDays)}
              onChange={(value) => setReportingDays(Number(value))}
            />
          </Metric>
        </section>
      ) : (
        maintenanceQuery.isLoading && <Skeleton className="h-32 rounded-xl" />
      )}

      <section className="mm-panel" aria-label="Request queue">
        <header className="mm-head">
          <div className="mm-row">
            <h2>{copyText('navigation.requests')} {result && <span className="mm-count">{result.pagination.total}</span>}</h2>
            {metrics && (
              <Link
                className="mm-link"
                href="/dashboard/estate-manager/maintenance/work-orders?status=awaiting_approval"
              >
                <Clock3 size={14} aria-hidden />
                {metrics.awaitingApproval} awaiting approval
                <ArrowUpRight size={14} aria-hidden />
              </Link>
            )}
          </div>
          <div className="mm-switch" role="group" aria-label="Request view">
            {(
              [
                ['board', 'Board', Columns3],
                ['list', 'List', List],
                ['calendar', 'Calendar', CalendarDays],
              ] as const
            ).map(([key, label, Icon]) => (
              <button key={key} onClick={() => setView(key)} aria-pressed={view === key}>
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
        </header>
        <div className="mm-tools">
          <div className="relative min-w-0 flex-1">
            <Search
              className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              type="search"
              aria-label="Search maintenance requests"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Search requests"
              className="pl-9"
            />
          </div>
          <Button
            variant="outline"
            aria-expanded={filtersOpen}
            aria-controls="mm-filters"
            onClick={() => setFiltersOpen(!filtersOpen)}
          >
            <SlidersHorizontal aria-hidden /> {copyText('common.filters')}{' '}
            {activeFilters > 0 && <span className="mm-count">{activeFilters}</span>}
          </Button>
          <label className="sr-only" htmlFor="maintenance-sort">
            Sort requests
          </label>
          <select
            id="maintenance-sort"
            className={controlClass}
            value={sort}
            onChange={(event) => {
              setSort(event.target.value);
              setPage(1);
            }}
          >
            <option value="newest">{copyText('common.newestFirst')}</option>
            <option value="oldest">{copyText('workspace.oldestFirst')}</option>
            <option value="priority">{copyText('common.priority')}</option>
            <option value="due">Response target</option>
            <option value="status">{copyText('common.status')}</option>
            <option value="title">Issue</option>
          </select>

          {hasFilters && (
            <Button variant="ghost" size="sm" onClick={resetFilters}>
              {copyText('common.clear')}
            </Button>
          )}
        </div>
        <div id="mm-filters" className="mm-filters" hidden={!filtersOpen}>
          <label>
            {copyText('common.status')}
            <select
              id="maintenance-status"
              className={controlClass}
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
            >
              <option value="">{copyText('common.allStatuses')}</option>
              <option value="active">{copyText('dashboard.openRequests')}</option>
              <option value="open">{copyText('account.new')}</option>
              <option value="assigned">{copyText('common.assigned')}</option>
              <option value="in_progress">{copyText('common.inProgress')}</option>
              <option value="resolved">Awaiting verification</option>
              <option value="closed">{copyText('common.closed')}</option>
            </select>
          </label>
          <label>
            {copyText('common.priority')}
            <select
              id="maintenance-priority"
              className={controlClass}
              value={priority}
              onChange={(event) => {
                setPriority(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All priorities</option>
              <option value="urgent">Urgent</option>
              <option value="high">High</option>
              <option value="medium">Routine</option>
              <option value="low">Low</option>
            </select>
          </label>
          <label>
            {copyText('common.category')}
            <select
              id="maintenance-category"
              className={controlClass}
              value={category}
              onChange={(event) => {
                setCategory(event.target.value);
                setPage(1);
              }}
            >
              <option value="">{copyText('common.allCategories')}</option>
              <option value="plumbing">Plumbing</option>
              <option value="electrical">Electrical</option>
              <option value="structural">Structural</option>
              <option value="security">{copyText('common.security')}</option>
              <option value="cleaning">Cleaning</option>
              <option value="other">{copyText('common.other')}</option>
            </select>
          </label>
          <label>
            Response target
            <select
              id="maintenance-target"
              className={controlClass}
              value={target}
              onChange={(event) => {
                setTarget(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All response targets</option>
              <option value="overdue">{copyText('common.overdue')}</option>
              <option value="on_track">On track</option>
              <option value="not_recorded">No target recorded</option>
            </select>
          </label>
        </div>
        {result && result.pagination.total > result.data.length && (
          <p className="px-4 pb-3 text-xs text-muted-foreground">
            {copyText('common.showing')} {(page - 1) * result.pagination.limit + 1}–
            {(page - 1) * result.pagination.limit + result.data.length}
          </p>
        )}
        {maintenanceQuery.isError ? (
          <div className="mm-failure" role="alert">
            {maintenanceQuery.error.message}
            <Button variant="outline" onClick={() => maintenanceQuery.refetch()}>
              <RefreshCw aria-hidden />
              {copyText('common.tryAgain')}
            </Button>
          </div>
        ) : maintenanceQuery.isLoading || maintenanceQuery.isPlaceholderData ? (
          <div className="space-y-3 p-4" role="status" aria-label="Loading requests">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-16" />
            ))}
          </div>
        ) : !tickets.length && view !== 'calendar' ? (
          <Empty
            icon={Wrench}
            title="No maintenance requests yet"
            description="Create a request to log a repair, or check back when a resident reports an issue."
            reset={hasFilters ? resetFilters : undefined}
          >
            <Button
              variant="outline"
              onClick={() => {
                setCreateError('');
                setCreateOpen(true);
              }}
            >
              <Plus aria-hidden />
              {copyText('workspace.createRequest')}
            </Button>
          </Empty>
        ) : view === 'board' ? (
          <div className="px-3.5 pb-4">
            <div className="mm-board">
              {columns.map(({ status: columnStatus, title: columnTitle, hint, icon: Icon }) => {
                const columnTickets = tickets.filter((ticket) => ticket.status === columnStatus);
                return (
                  <section
                    key={columnStatus}
                    aria-label={`${columnTitle}, ${result?.statusCounts?.[columnStatus] ?? columnTickets.length} requests`}
                    className="min-w-0 rounded-lg bg-zinc-50 p-2.5 dark:bg-zinc-950/50"
                  >
                    <div className="mb-2.5 flex items-start justify-between gap-2 px-1 pt-1">
                      <div className="min-w-0">
                        <h2 className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                          <Icon className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                          {columnTitle}
                        </h2>
                        <p className="mt-0.5 pl-5 text-[10px] text-muted-foreground">{hint}</p>
                      </div>
                      <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-muted-foreground dark:bg-zinc-900">
                        {result?.statusCounts?.[columnStatus] ?? columnTickets.length}
                      </span>
                    </div>
                    <div className="space-y-2">
                      {columnTickets.map((ticket) => (
                        <TicketCard key={ticket.id} ticket={ticket} />
                      ))}
                      {columnTickets.length === 0 && (
                        <div className="rounded-md border border-dashed border-zinc-300 px-3 py-7 text-center text-xs text-muted-foreground dark:border-zinc-700">
                          No requests in this stage
                        </div>
                      )}
                    </div>
                  </section>
                );
              })}
            </div>
          </div>
        ) : view === 'list' ? (
          <div className="overflow-x-auto">
            <table className="mm-table">
              <thead className="bg-zinc-50 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground dark:bg-zinc-950/50">
                <tr>
                  <th className="px-4 py-3">Request</th>
                  <th className="px-4 py-3">{copyText('workspace.propertyUnit')}</th>
                  <th className="px-4 py-3">{copyText('common.priority')}</th>
                  <th className="px-4 py-3">{copyText('common.status')}</th>
                  <th className="px-4 py-3">Reported by</th>
                  <th className="px-4 py-3">Response target</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {tickets.map((ticket) => (
                  <tr key={ticket.id} className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/30">
                    <td data-label="Request" className="px-4 py-3">
                      <Link
                        href={`/dashboard/estate-manager/maintenance/${ticket.id}`}
                        className="font-medium text-foreground hover:text-primary focus-visible:outline-none focus-visible:underline"
                      >
                        {ticket.title}
                      </Link>
                      <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                        {ticket.reference ?? ticket.id}
                      </div>
                    </td>
                    <td data-label="Property / unit" className="px-4 py-3">
                      <div className="font-medium text-foreground">{locationLabel(ticket)}</div>
                      <div className="mt-0.5 text-xs text-muted-foreground">
                        {unitLabel(ticket) ?? 'Property level'}
                      </div>
                    </td>
                    <td data-label="Priority" className="px-4 py-3">
                      <span
                        className={cn(
                          'rounded-full px-2 py-1 text-[11px] font-medium',
                          priorityStyle[ticket.priority],
                        )}
                      >
                        {priorityText[ticket.priority]}
                      </span>
                    </td>
                    <td data-label="Status" className="px-4 py-3 text-xs text-foreground">
                      {columns.find((column) => column.status === ticket.status)?.title ??
                        titleize(ticket.status)}
                    </td>
                    <td data-label="Reported by" className="px-4 py-3 text-xs text-muted-foreground">
                      {ticket.raisedByUser?.fullName ?? copyText('common.notRecorded')}
                    </td>
                    <td data-label="Response target" className="px-4 py-3 text-xs text-muted-foreground">
                      {dateLabel(ticket.resolutionDueAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-3 dark:border-zinc-800">
              <div>
                <h2 className="text-sm font-semibold text-foreground">Maintenance dates</h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Request response targets, scheduled tenant visits and contractor work-order appointments.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="icon-sm"
                  aria-label={copyText('workspace.previousMonth')}
                  onClick={() => changeMonth(-1)}
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                </Button>
                <span className="min-w-28 text-center text-sm font-medium">
                  {calendarMonth.toLocaleDateString(regionTag, { month: 'long', year: 'numeric' })}
                </span>
                <Button
                  variant="outline"
                  size="icon-sm"
                  aria-label={copyText('workspace.nextMonth')}
                  onClick={() => changeMonth(1)}
                >
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
            {workOrderCalendarQuery.isError && (
              <p role="alert" className="mm-failure">
                {workOrderCalendarQuery.error.message}
                <Button variant="outline" onClick={() => workOrderCalendarQuery.refetch()}>
                  {copyText('common.retry')}
                </Button>
              </p>
            )}
            <div className="mt-3 grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(260px,0.8fr)]">
              <div className="mm-calendar grid grid-cols-7 gap-1.5">
                {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => (
                  <div key={day} className="py-1 text-center text-[10px] font-semibold text-muted-foreground">
                    {day}
                  </div>
                ))}
                {days.map((day, index) => {
                  const key = day
                    ? getLocalKey(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), day))
                    : `blank-${index}`;
                  const events = day ? (calendarEvents.get(key) ?? []) : [];
                  return (
                    <button
                      key={key}
                      disabled={!day}
                      onClick={() => day && setSelectedDate(key)}
                      aria-pressed={!!day && selectedDate === key}
                      className={cn(
                        'min-h-16 rounded-md border p-1.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                        !day && 'border-transparent',
                        day && selectedDate === key
                          ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-500/10'
                          : day
                            ? 'border-zinc-200 bg-white hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:bg-zinc-800'
                            : '',
                      )}
                    >
                      {day && (
                        <>
                          <span className="text-xs font-medium text-foreground">{day}</span>
                          {events.length > 0 && (
                            <span className="mt-1 block rounded bg-emerald-100 px-1 py-0.5 text-[9px] font-medium text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-200">
                              {events.length} {events.length === 1 ? 'item' : 'items'}
                            </span>
                          )}
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
              <aside className="border-t border-zinc-200 pt-3 xl:border-l xl:border-t-0 xl:pl-4 xl:pt-0 dark:border-zinc-800">
                <h3 className="text-sm font-semibold text-foreground">
                  {new Date(`${selectedDate}T12:00:00`).toLocaleDateString(regionTag, {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                  })}
                </h3>
                <div className="mt-3 space-y-2">
                  {(calendarEvents.get(selectedDate) ?? []).map((event) => (
                    <Link
                      key={event.key}
                      href={event.href}
                      className="block rounded-md border border-zinc-200 p-3 hover:border-emerald-300 dark:border-zinc-800 dark:hover:border-emerald-700"
                    >
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
                        {event.label}
                      </span>
                      <p className="mt-1 text-sm font-medium text-foreground">{event.title}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {event.location} · {event.reference}
                      </p>
                    </Link>
                  ))}
                  {(calendarEvents.get(selectedDate) ?? []).length === 0 && (
                    <p className="rounded-md bg-zinc-50 p-3 text-xs text-muted-foreground dark:bg-zinc-950/50">
                      No request or work-order dates recorded on this day.
                    </p>
                  )}
                </div>
              </aside>
            </div>
          </div>
        )}

        {!maintenanceQuery.isLoading && result && result.pagination.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-zinc-200 px-4 py-3 text-xs text-muted-foreground dark:border-zinc-800">
            <span>
              {copyText('common.page')} {result.pagination.page} of {result.pagination.totalPages}
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((value) => Math.max(1, value - 1))}
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                {copyText('common.previous')}
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= result.pagination.totalPages}
                onClick={() => setPage((value) => value + 1)}
              >
                {copyText('common.next')}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </div>
          </div>
        )}
      </section>

      <Editor
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create maintenance request"
        description="Choose a property and describe the issue for the repair team."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label htmlFor="request-property" className="mb-1.5 block text-sm font-medium text-foreground">
              {copyText('common.property')}
            </label>
            <select
              id="request-property"
              required
              className={cn(controlClass, 'h-10 w-full')}
              value={listingId}
              onChange={(event) => setListingId(event.target.value)}
            >
              <option value="">{copyText('workspace.selectAProperty')}</option>
              {(locationQuery.data?.properties ?? []).map((property) => (
                <option key={property.id} value={property.id}>
                  {property.title}
                  {property.area ? ` · ${property.area}` : ''}
                </option>
              ))}
            </select>
            {locationQuery.isLoading && (
              <p className="mt-1 text-xs text-muted-foreground">Loading authorised properties…</p>
            )}
            {locationQuery.isError && (
              <p role="alert" className="mt-1 text-xs text-rose-700 dark:text-rose-300">
                {locationQuery.error.message}
              </p>
            )}
            {!locationQuery.isLoading &&
              !locationQuery.isError &&
              locationQuery.data?.properties.length === 0 && (
                <p className="mt-1 text-xs text-muted-foreground">
                  No properties are available for request creation under your current permissions.
                </p>
              )}
          </div>
          <div>
            <label htmlFor="request-title" className="mb-1.5 block text-sm font-medium text-foreground">
              {copyText('workspace.issueTitle')}
            </label>
            <Input
              id="request-title"
              required
              minLength={5}
              maxLength={200}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="For example, leaking kitchen tap"
            />
          </div>
          <div>
            <label htmlFor="request-description" className="mb-1.5 block text-sm font-medium text-foreground">
              {copyText('common.description')}
            </label>
            <textarea
              id="request-description"
              required
              minLength={10}
              maxLength={5000}
              rows={4}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Describe the issue and where it is happening"
              className="w-full resize-y rounded-md border border-input bg-white px-3 py-2 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring dark:bg-zinc-900"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="request-category" className="mb-1.5 block text-sm font-medium text-foreground">
                {copyText('common.category')}
              </label>
              <select
                id="request-category"
                className={cn(controlClass, 'h-10 w-full')}
                value={createCategory}
                onChange={(event) => setCreateCategory(event.target.value)}
              >
                <option value="plumbing">Plumbing</option>
                <option value="electrical">Electrical</option>
                <option value="structural">Structural</option>
                <option value="security">{copyText('common.security')}</option>
                <option value="cleaning">Cleaning</option>
                <option value="other">{copyText('common.other')}</option>
              </select>
            </div>
            <div>
              <label htmlFor="request-priority" className="mb-1.5 block text-sm font-medium text-foreground">
                {copyText('common.priority')}
              </label>
              <select
                id="request-priority"
                className={cn(controlClass, 'h-10 w-full')}
                value={createPriority}
                onChange={(event) => setCreatePriority(event.target.value)}
              >
                <option value="low">Low</option>
                <option value="medium">Routine</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
          </div>
          {createError && (
            <p
              role="alert"
              className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-800 dark:bg-rose-950/30 dark:text-rose-200"
            >
              {createError}
            </p>
          )}
          <div className="flex justify-end gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              {copyText('common.cancel')}
            </Button>
            <Button
              type="submit"
              disabled={creating || !listingId || locationQuery.isError || locationQuery.isLoading}
            >
              {creating ? copyText('common.creating') : copyText('workspace.createRequest')}
            </Button>
          </div>
        </form>
      </Editor>
    </MaintenanceSectionFrame>
  );
}
