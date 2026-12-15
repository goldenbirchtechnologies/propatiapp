'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, ClipboardList, Download, FilterX, Plus, Search, Wrench } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export type MaintenanceListTicket = {
  id: string;
  reference: string | null;
  title: string;
  description: string;
  status: string;
  priority: string;
  category: string;
  subcategory: string | null;
  createdAt: string;
  updatedAt: string;
  resolutionDueAt: string | null;
  slaState: 'not_recorded' | 'on_track' | 'overdue' | 'met' | 'missed';
  assignedTo: string | null;
  property: string | null;
  address: string | null;
  unit: string | null;
};

type Filters = { q: string; property: string; unit: string; category: string; priority: string; status: string; date: string; contractor: string; target: string; sort: string; page: number };
const EMPTY: Filters = { q: '', property: '', unit: '', category: '', priority: '', status: '', date: '', contractor: '', target: '', sort: 'newest', page: 1 };
const PAGE_SIZE = 10;
const STATUS_LABELS: Record<string, string> = { open: 'Submitted', assigned: 'Assigned', in_progress: 'In progress', resolved: 'Awaiting confirmation', closed: 'Closed', awaiting_information: 'Awaiting information', awaiting_approval: 'Awaiting approval', awaiting_tenant_confirmation: 'Awaiting confirmation' };
const CATEGORY_LABELS: Record<string, string> = { plumbing: 'Plumbing', electrical: 'Electrical', structural: 'Structural', security: 'Security and access', cleaning: 'Cleaning', other: 'Other', hvac: 'HVAC / air conditioning', roofing: 'Roofing and ceiling', doors_windows: 'Doors and windows', appliances: 'Appliances', water_supply: 'Water supply', drainage: 'Drainage', pest_control: 'Pest control', common_area: 'Common area' };
const PRIORITY_LABELS: Record<string, string> = { urgent: 'P1 · Critical', high: 'P2 · High', medium: 'P3 · Routine', low: 'P4 · Low' };

function reference(ticket: MaintenanceListTicket) { return ticket.reference ?? 'MNT-' + ticket.id.toUpperCase(); }
function label(map: Record<string, string>, key: string) { return map[key] ?? key.replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase()); }
function dateLabel(value: string) { return new Intl.DateTimeFormat('en-NG', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Lagos' }).format(new Date(value)); }
function statusGroup(status: string) {
  if (status === 'open') return 'open';
  if (['assigned', 'in_progress', 'contractor_assigned', 'dispatched', 'appointment_scheduled', 'awaiting_parts'].includes(status)) return 'progress';
  if (['awaiting_information', 'awaiting_approval', 'awaiting_tenant_confirmation', 'resolved'].includes(status)) return 'awaiting';
  if (['closed', 'completed'].includes(status)) return 'resolved';
  return 'other';
}
function statusClass(status: string) {
  const group = statusGroup(status);
  if (group === 'resolved') return 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300';
  if (group === 'awaiting') return 'bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300';
  if (group === 'progress') return 'bg-blue-50 text-blue-800 dark:bg-blue-500/10 dark:text-blue-300';
  return 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200';
}
function priorityClass(priority: string) {
  if (priority === 'urgent') return 'text-red-700 dark:text-red-300';
  if (priority === 'high') return 'text-amber-800 dark:text-amber-300';
  return 'text-zinc-700 dark:text-zinc-200';
}
function slaLabel(ticket: MaintenanceListTicket) {
  if (!ticket.resolutionDueAt) return 'No target recorded';
  if (ticket.slaState === 'overdue') return 'Overdue · ' + dateLabel(ticket.resolutionDueAt);
  if (ticket.slaState === 'met') return 'Target met';
  if (ticket.slaState === 'missed') return 'Target missed';
  return 'Resolution target · ' + dateLabel(ticket.resolutionDueAt);
}

type RawTicket = {
  id: string; reference?: string | null; title: string; description?: string | null;
  status: string; priority: string; category: string; subcategory?: string | null;
  createdAt: string; updatedAt: string; resolvedAt?: string | null; resolutionDueAt?: string | null;
  slaState?: MaintenanceListTicket['slaState'];
  assignedToUser?: { fullName?: string | null } | null;
  listing?: { title: string; address: string } | null;
  space?: { identifier: string; property: { name: string; address: string } } | null;
  unit?: { unitNumber: string; building?: { name: string; streetAddress: string | null } | null; organization?: { name: string; address: string | null } | null } | null;
};
type Summary = { all: number; open: number; progress: number; awaiting: number; resolved: number };
type FilterOptions = { properties: string[]; units: string[]; categories: string[]; contractors: string[]; statuses: string[] };
const EMPTY_SUMMARY: Summary = { all: 0, open: 0, progress: 0, awaiting: 0, resolved: 0 };
const EMPTY_OPTIONS: FilterOptions = { properties: [], units: [], categories: [], contractors: [], statuses: [] };

function searchQuery(filters: Filters, includePage: boolean) {
  const search = new URLSearchParams();
  (Object.entries(filters) as [keyof Filters, string | number][]).forEach(([key, value]) => {
    if (key === 'page' && !includePage) return;
    if (value && value !== EMPTY[key]) search.set(key, String(value));
  });
  if (includePage) search.set('limit', String(PAGE_SIZE));
  return search.toString();
}

function mapTicket(ticket: RawTicket): MaintenanceListTicket {
  return {
    id: ticket.id, reference: ticket.reference ?? null, title: ticket.title,
    description: ticket.description ?? '', status: ticket.status, priority: ticket.priority,
    category: ticket.category, subcategory: ticket.subcategory ?? null,
    createdAt: ticket.createdAt, updatedAt: ticket.updatedAt,
    resolutionDueAt: ticket.resolutionDueAt ?? null, slaState: ticket.slaState ?? 'not_recorded',
    assignedTo: ticket.assignedToUser?.fullName ?? null,
    property: ticket.space?.property.name ?? ticket.listing?.title ?? ticket.unit?.building?.name ?? ticket.unit?.organization?.name ?? null,
    address: ticket.space?.property.address ?? ticket.listing?.address ?? ticket.unit?.building?.streetAddress ?? ticket.unit?.organization?.address ?? null,
    unit: ticket.space?.identifier ?? ticket.unit?.unitNumber ?? null,
  };
}

export default function TenantMaintenanceClient() {
  const copyText = useTranslations();

  const [filters, setFilters] = useState<Filters>(EMPTY);
  const [ready, setReady] = useState(false);
  const [tickets, setTickets] = useState<MaintenanceListTicket[]>([]);
  const [summary, setSummary] = useState<Summary>(EMPTY_SUMMARY);
  const [filterOptions, setFilterOptions] = useState<FilterOptions>(EMPTY_OPTIONS);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 0 });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [retry, setRetry] = useState(0);
  const [hasLoaded, setHasLoaded] = useState(false);

  useEffect(() => {
    const search = new URLSearchParams(window.location.search);
    setFilters({
      q: search.get('q') ?? '', property: search.get('property') ?? '', unit: search.get('unit') ?? '',
      category: search.get('category') ?? '', priority: search.get('priority') ?? '', status: search.get('status') ?? '',
      date: search.get('date') ?? '', contractor: search.get('contractor') ?? '', target: search.get('target') ?? '',
      sort: search.get('sort') ?? 'newest', page: Math.max(1, Number(search.get('page')) || 1),
    });
    setReady(true);
  }, []);

  const query = useMemo(() => searchQuery(filters, true), [filters]);
  const exportQuery = useMemo(() => searchQuery(filters, false), [filters]);

  useEffect(() => {
    if (!ready) return;
    const urlQuery = searchQuery(filters, false);
    const pageSuffix = filters.page > 1 ? (urlQuery ? '&' : '') + 'page=' + filters.page : '';
    const visible = urlQuery + pageSuffix;
    window.history.replaceState(window.history.state, '', window.location.pathname + (visible ? '?' + visible : ''));
  }, [filters, ready]);

  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    setLoading(true); setLoadError('');
    const timer = setTimeout(async () => {
      try {
        const response = await fetch('/api/maintenance?' + query, { cache: 'no-store', signal: controller.signal });
        const json = await response.json();
        if (!response.ok) throw new Error(typeof json.error === 'string' ? json.error : 'Requests could not be loaded.');
        if (json.pagination?.totalPages > 0 && filters.page > json.pagination.totalPages) {
          setFilters((current) => ({ ...current, page: json.pagination.totalPages }));
          return;
        }
        setTickets(Array.isArray(json.data) ? json.data.map(mapTicket) : []);
        setSummary(json.summary ?? EMPTY_SUMMARY);
        setFilterOptions(json.filterOptions ?? EMPTY_OPTIONS);
        setPagination(json.pagination ?? { page: 1, total: 0, totalPages: 0 });
        setHasLoaded(true);
      } catch (cause) {
        if (!controller.signal.aborted) setLoadError(cause instanceof Error ? cause.message : 'Requests could not be loaded.');
      } finally { if (!controller.signal.aborted) setLoading(false); }
    }, filters.q ? 250 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, ready, retry, filters.q, filters.page]);

  const update = (key: keyof Filters, value: string | number) => setFilters((current) => ({ ...current, [key]: value, page: key === 'page' ? Number(value) : 1 }));
  const clear = () => setFilters(EMPTY);
  const counts = summary;
  const properties = filterOptions.properties ?? [];
  const units = filterOptions.units ?? [];
  const categories = filterOptions.categories ?? [];
  const contractors = filterOptions.contractors ?? [];
  const pageCount = Math.max(1, pagination.totalPages);
  const currentPage = pagination.page;
  const pageTickets = tickets;
  const activeFilters = Object.entries(filters).filter(([key, value]) => key !== 'page' && key !== 'sort' && Boolean(value)).length;
  const detailHref = (ticketId: string) => {
    const savedFilters = searchQuery(filters, false);
    const backQuery = savedFilters + (filters.page > 1 ? `${savedFilters ? '&' : ''}page=${filters.page}` : '');
    return `/dashboard/tenant/maintenance/${ticketId}${backQuery ? `?back=${encodeURIComponent(backQuery)}` : ''}`;
  };

  return (
    <div className="min-w-0 space-y-6 pb-8">


      <header className="flex flex-col gap-4 border-b border-zinc-200 pb-6 dark:border-zinc-800 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <h1 className="text-[30px] font-semibold leading-tight tracking-tight text-zinc-950 dark:text-white">{copyText('navigation.maintenance')}</h1>
          <p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-300">Report a problem, follow repairs and confirm completed work.</p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button asChild variant="outline" className="min-h-10"><Link href="/dashboard/tenant/maintenance/emergency">{copyText('navigation.emergencyAssistance')}</Link></Button>
          <Button asChild className="min-h-10"><Link href="/dashboard/tenant/maintenance/new"><Plus aria-hidden="true" className="mr-1 h-4 w-4" />{copyText('navigation.newRequest')}</Link></Button>
        </div>
      </header>

      {loadError ? (
        <section role="alert" className="rounded-xl border border-red-200 bg-white p-6 dark:border-red-900 dark:bg-zinc-900">
          <AlertCircle className="h-6 w-6 text-red-700 dark:text-red-300" /><h2 className="mt-3 text-lg font-semibold text-zinc-900 dark:text-white">Requests could not be loaded</h2>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">{loadError} Your request records have not been changed.</p>
          <Button className="mt-4" onClick={() => setRetry((count) => count + 1)}>{copyText('common.retry')}</Button>
        </section>
      ) : !hasLoaded ? (
        <div aria-label="Loading maintenance requests" className="space-y-4"><div className="h-28 animate-pulse rounded-xl bg-zinc-200 motion-reduce:animate-none dark:bg-zinc-800" /><div className="h-28 animate-pulse rounded-xl bg-zinc-200 motion-reduce:animate-none dark:bg-zinc-800" /></div>
      ) : (
        <>
          {summary.all > 0 && <section aria-label={copyText('support.requestSummary')} className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {([
              { key: 'open', title: 'Open Requests', description: 'Submitted, awaiting review', icon: ClipboardList, count: counts.open },
              { key: 'progress', title: 'In Progress', description: 'Assigned or work underway', icon: Wrench, count: counts.progress },
              { key: 'awaiting', title: 'Awaiting Action', description: 'Needs a tenant response or confirmation', icon: AlertCircle, count: counts.awaiting },
              { key: 'resolved', title: 'Resolved', description: 'Confirmed and closed', icon: CheckCircle2, count: counts.resolved },
            ] as const).map((card) => {
              const Icon = card.icon;
              return <button key={card.key} type="button" onClick={() => update('status', filters.status === card.key ? '' : card.key)} aria-pressed={filters.status === card.key} className="min-h-28 rounded-xl border border-zinc-200 bg-white p-4 text-left transition-colors hover:border-emerald-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 aria-pressed:border-emerald-600 aria-pressed:bg-emerald-50 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-emerald-500 dark:aria-pressed:bg-emerald-500/10">
                <span className="flex items-start justify-between gap-3"><span className="text-sm font-medium text-zinc-700 dark:text-zinc-200">{card.title}</span><Icon aria-hidden="true" className="h-5 w-5 text-emerald-700 dark:text-emerald-400" /></span>
                <span className="mt-2 block text-3xl font-semibold tabular-nums text-zinc-950 dark:text-white">{card.count}</span>
                <span className="mt-1 hidden text-xs text-zinc-600 sm:block dark:text-zinc-400">{card.description}</span>
              </button>;
            })}
          </section>}

          {summary.all === 0 ? (
            <section className="rounded-xl border border-zinc-200 bg-white px-6 py-10 text-center dark:border-zinc-800 dark:bg-zinc-900">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"><Wrench aria-hidden="true" className="h-6 w-6" /></div>
              <h2 className="mt-4 text-lg font-semibold text-zinc-950 dark:text-white">No repair requests yet</h2>
              <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-zinc-600 dark:text-zinc-300">Submit a request to get a reference number and track the repair here.</p>
              <div className="mt-5 flex flex-col justify-center gap-2 sm:flex-row"><Button asChild><Link href="/dashboard/tenant/maintenance/new">Report a repair</Link></Button><Button asChild variant="outline"><Link href="/dashboard/tenant/maintenance/protocol">Maintenance guidelines</Link></Button></div>
            </section>
          ) : (
            <>
              <section aria-label="Search and filter requests" className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
                  <label className="block min-w-0 flex-1 text-xs font-medium text-zinc-700 dark:text-zinc-200"><span>{copyText('operations.searchRequests')}</span><span className="relative mt-1.5 block"><Search aria-hidden="true" className="absolute left-3 top-3 h-4 w-4 text-zinc-500" /><Input value={filters.q} onChange={(event) => update('q', event.target.value)} placeholder="Reference, issue, property, unit or contractor" className="h-10 pl-9" /></span></label>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-200"><span>{copyText('discovery.sortBy')}</span><select value={filters.sort} onChange={(event) => update('sort', event.target.value)} className="mt-1.5 h-10 w-full rounded-md border border-zinc-300 bg-white px-3 text-sm text-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white lg:w-44"><option value="newest">{copyText('common.newestFirst')}</option><option value="oldest">{copyText('workspace.oldestFirst')}</option><option value="priority">{copyText('common.priority')}</option><option value="title">{copyText('workspace.issueTitle')}</option><option value="status">{copyText('common.status')}</option></select></label>
                  <Button asChild variant="outline" className="h-10"><a href={'/api/maintenance/export' + (exportQuery ? '?' + exportQuery : '')}><Download aria-hidden="true" className="mr-1 h-4 w-4" />{copyText('common.exportCsv')}</a></Button>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
                  <Filter label={copyText('common.property')} value={filters.property} onChange={(value) => { setFilters((current) => ({ ...current, property: value, unit: '', page: 1 })); }} options={properties.map((value) => [value, value])} />
                  <Filter label={copyText('common.unit')} value={filters.unit} onChange={(value) => update('unit', value)} options={units.map((value) => [value, value])} />
                  <Filter label={copyText('common.category')} value={filters.category} onChange={(value) => update('category', value)} options={categories.map((value) => [value, label(CATEGORY_LABELS, value)])} />
                  <Filter label={copyText('common.priority')} value={filters.priority} onChange={(value) => update('priority', value)} options={Object.entries(PRIORITY_LABELS)} />
                  <Filter label={copyText('common.status')} value={filters.status} onChange={(value) => update('status', value)} options={[["open", "Submitted"], ["progress", "Assigned or in progress"], ["assigned", "Assigned"], ["in_progress", "In progress"], ["awaiting", "Awaiting confirmation"], ["resolved", "Closed"]]} />
                  <Filter label={copyText('common.submitted')} value={filters.date} onChange={(value) => update('date', value)} options={[["7d", "Past 7 days"], ["30d", "Past 30 days"]]} />
                  <Filter label="Assigned person" value={filters.contractor} onChange={(value) => update('contractor', value)} options={contractors.map((value) => [value, value])} />
                  <Filter label="SLA status" value={filters.target} onChange={(value) => update('target', value)} options={[["on_track", "On track"], ["overdue", "Overdue"], ["met", "Met"], ["missed", "Missed"], ["not_recorded", "Not recorded"]]} />
                </div>
                {activeFilters > 0 && <div className="mt-4 flex items-center justify-between border-t border-zinc-200 pt-3 text-xs text-zinc-600 dark:border-zinc-800 dark:text-zinc-300"><span>{activeFilters} active filter{activeFilters === 1 ? '' : 's'}</span><button type="button" onClick={clear} className="inline-flex items-center gap-1 font-medium text-emerald-800 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:text-emerald-300"><FilterX aria-hidden="true" className="h-4 w-4" />{copyText('workspace.clearAll')}</button></div>}
              </section>

              {loading ? <div aria-label="Updating maintenance requests" className="space-y-3"><div className="h-16 animate-pulse rounded-xl bg-zinc-200 motion-reduce:animate-none dark:bg-zinc-800" /><div className="h-16 animate-pulse rounded-xl bg-zinc-200 motion-reduce:animate-none dark:bg-zinc-800" /></div> : tickets.length === 0 ? <section className="rounded-xl border border-zinc-200 bg-white p-8 text-center dark:border-zinc-800 dark:bg-zinc-900"><Search aria-hidden="true" className="mx-auto h-7 w-7 text-zinc-500" /><h2 className="mt-3 text-base font-semibold text-zinc-900 dark:text-white">No matching requests</h2><p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">Try another search or clear the filters.</p><Button variant="outline" className="mt-4" onClick={clear}>{copyText('common.clearFilters')}</Button></section> : <>
                <section aria-label={copyText('navigation.maintenanceRequests')} className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
                  <div className="hidden overflow-x-auto xl:block"><table className="w-full min-w-[900px] text-left text-sm"><thead className="bg-zinc-50 text-xs text-zinc-600 dark:bg-zinc-800/50 dark:text-zinc-300"><tr><th scope="col" className="px-4 py-3 font-medium">Ticket / issue</th><th scope="col" className="px-4 py-3 font-medium">{copyText('workspace.propertyUnit')}</th><th scope="col" className="px-4 py-3 font-medium">{copyText('common.category')}</th><th scope="col" className="px-4 py-3 font-medium">{copyText('common.priority')}</th><th scope="col" className="px-4 py-3 font-medium">{copyText('common.submitted')}</th><th scope="col" className="px-4 py-3 font-medium">{copyText('common.assigned')}</th><th scope="col" className="px-4 py-3 font-medium">{copyText('common.status')}</th><th scope="col" className="px-4 py-3 font-medium">{copyText('common.open')}</th></tr></thead><tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">{pageTickets.map((ticket) => <tr key={ticket.id} className="align-top hover:bg-zinc-50 dark:hover:bg-zinc-800/30"><td className="max-w-56 px-4 py-4"><Link href={detailHref(ticket.id)} className="font-medium text-zinc-950 hover:text-emerald-700 hover:underline dark:text-white dark:hover:text-emerald-300">{ticket.title}</Link><span className="mt-1 block break-all text-xs text-zinc-600 dark:text-zinc-400">{reference(ticket)}</span></td><td className="max-w-44 px-4 py-4 text-zinc-700 dark:text-zinc-200">{ticket.property ?? copyText('common.notRecorded')}{ticket.unit && <span className="mt-1 block text-xs text-zinc-600 dark:text-zinc-400">{copyText('common.unit')} {ticket.unit}</span>}</td><td className="px-4 py-4 text-zinc-700 dark:text-zinc-200">{label(CATEGORY_LABELS, ticket.subcategory ?? ticket.category)}</td><td className="whitespace-nowrap px-4 py-4 font-medium"><span className={priorityClass(ticket.priority)}>{label(PRIORITY_LABELS, ticket.priority)}</span></td><td className="whitespace-nowrap px-4 py-4 text-zinc-700 dark:text-zinc-200">{dateLabel(ticket.createdAt)}<span className={"mt-1 block text-xs " + (ticket.slaState === "overdue" ? "font-medium text-red-700 dark:text-red-300" : "text-zinc-600 dark:text-zinc-400")}>{slaLabel(ticket)}</span></td><td className="px-4 py-4 text-zinc-700 dark:text-zinc-200">{ticket.assignedTo ?? copyText('common.notAssigned')}</td><td className="px-4 py-4"><span className={'inline-flex rounded-full px-2.5 py-1 text-xs font-medium ' + statusClass(ticket.status)}>{label(STATUS_LABELS, ticket.status)}</span></td><td className="px-4 py-4"><Button asChild variant="outline" size="sm"><Link href={detailHref(ticket.id)}>{copyText('common.view')}</Link></Button></td></tr>)}</tbody></table></div>
                  <div className="divide-y divide-zinc-200 xl:hidden dark:divide-zinc-800">{pageTickets.map((ticket) => <article key={ticket.id} className="p-4"><div className="flex flex-wrap items-start justify-between gap-2"><span className="break-all text-xs font-medium text-emerald-800 dark:text-emerald-300">{reference(ticket)}</span><span className={'inline-flex rounded-full px-2.5 py-1 text-xs font-medium ' + statusClass(ticket.status)}>{label(STATUS_LABELS, ticket.status)}</span></div><h2 className="mt-2 text-base font-semibold text-zinc-950 dark:text-white">{ticket.title}</h2><p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">{ticket.property ?? 'Property not recorded'}{ticket.unit ? ' · Unit ' + ticket.unit : ''}</p><dl className="mt-3 grid grid-cols-2 gap-3 text-xs"><div><dt className="text-zinc-500 dark:text-zinc-400">{copyText('common.priority')}</dt><dd className={'mt-1 font-medium ' + priorityClass(ticket.priority)}>{label(PRIORITY_LABELS, ticket.priority)}</dd></div><div><dt className="text-zinc-500 dark:text-zinc-400">{copyText('common.submitted')}</dt><dd className="mt-1 text-zinc-700 dark:text-zinc-200">{dateLabel(ticket.createdAt)}<span className="mt-1 block">{slaLabel(ticket)}</span></dd></div><div><dt className="text-zinc-500 dark:text-zinc-400">{copyText('common.category')}</dt><dd className="mt-1 text-zinc-700 dark:text-zinc-200">{label(CATEGORY_LABELS, ticket.subcategory ?? ticket.category)}</dd></div><div><dt className="text-zinc-500 dark:text-zinc-400">Assigned person</dt><dd className="mt-1 text-zinc-700 dark:text-zinc-200">{ticket.assignedTo ?? copyText('common.notAssigned')}</dd></div></dl><Button asChild variant="outline" className="mt-4 w-full"><Link href={detailHref(ticket.id)}>View request</Link></Button></article>)}</div>
                </section>
                <nav aria-label="Request pages" className="flex flex-col gap-3 text-sm text-zinc-600 dark:text-zinc-300 sm:flex-row sm:items-center sm:justify-between"><span>{copyText('common.showing')} {(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, pagination.total)} of {pagination.total}</span><div className="flex items-center gap-2"><Button variant="outline" size="sm" disabled={currentPage <= 1} onClick={() => update('page', currentPage - 1)}><ChevronLeft aria-hidden="true" className="h-4 w-4" />{copyText('common.previous')}</Button><span className="px-2 tabular-nums">{currentPage} / {pageCount}</span><Button variant="outline" size="sm" disabled={currentPage >= pageCount} onClick={() => update('page', currentPage + 1)}>{copyText('common.next')}<ChevronRight aria-hidden="true" className="h-4 w-4" /></Button></div></nav>
              </>}
            </>
          )}
        </>
      )}
      <p className="text-xs leading-5 text-zinc-600 dark:text-zinc-400">Service targets and contractor details appear when they are recorded for your property and ticket. For immediate danger, use the <Link href="/dashboard/tenant/maintenance/emergency" className="font-medium text-emerald-800 underline dark:text-emerald-300">emergency support page</Link>.</p>
    </div>
  );
}

function Filter({ label: filterLabel, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: string[][] }) {
  const copyText = useTranslations();

  return <label className="block min-w-0 text-xs font-medium text-zinc-700 dark:text-zinc-200"><span>{filterLabel}</span><select value={value} onChange={(event) => onChange(event.target.value)} className="mt-1.5 h-10 w-full rounded-md border border-zinc-300 bg-white px-3 text-sm text-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white"><option value="">{copyText('common.all')} {filterLabel.toLowerCase()}</option>{options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}</select></label>;
}
