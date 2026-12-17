'use client';

import { useTranslations } from 'next-intl';
import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowDownToLine,
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock3,
  FileSearch,
  Info,
  Mail,
  MapPin,
  Search,
  XCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { toast } from 'sonner';
import { formatDateLong, formatNairaFull } from '@/lib/utils';

type ApplicationStatus = 'pending' | 'under_review' | 'accepted' | 'rejected' | 'withdrawn';
type ApplicationFilter = 'all' | 'pending' | 'under_review' | 'action_required' | 'accepted' | 'closed';

type Application = {
  id: string;
  status: ApplicationStatus;
  stage: string | null;
  message: string | null;
  moveInDate: string | null;
  occupants: number | null;
  monthlyBudget: string | null;
  landlordNotes: string | null;
  rejectionReason: string | null;
  requestedInfoAt: string | null;
  requestedInfo?: Record<string, unknown> | null;
  requestedInfoDueAt?: string | null;
  createdAt: string;
  updatedAt: string;
  reviewedAt: string | null;
  listing: {
    id: string;
    title: string;
    address: string;
    area: string;
    state: string;
    price: string;
    pricePeriod: string | null;
    listingType: string;
    images: { url: string; isCover: boolean }[];
  };
  landlord: {
    id: string;
    fullName: string;
    email: string;
    avatarUrl: string | null;
  };
};

const STATUS_META: Record<ApplicationStatus, { label: string; tone: string; explanation: string }> = {
  pending: {
    label: 'Awaiting review',
    tone: 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200',
    explanation: 'Submitted to the property owner',
  },
  under_review: {
    label: 'Under review',
    tone: 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-200',
    explanation: 'The property owner is reviewing this application',
  },
  accepted: {
    label: 'Accepted',
    tone: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200',
    explanation: 'The application was accepted',
  },
  rejected: {
    label: 'Declined',
    tone: 'border-red-200 bg-red-50 text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200',
    explanation: 'The application was declined',
  },
  withdrawn: {
    label: 'Withdrawn',
    tone: 'border-zinc-200 bg-zinc-100 text-zinc-700 dark:border-white/10 dark:bg-white/[0.06] dark:text-zinc-300',
    explanation: 'You withdrew this application',
  },
};

function applicationReference(id: string) {
  return 'APP-' + id.slice(-8).toUpperCase();
}

function formatDate(value: string | null | undefined) {
  return value ? formatDateLong(value) : '—';
}

function matchesDateRange(value: string, from: string, to: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return false;
  if (from && date < new Date(from + 'T00:00:00')) return false;
  if (to && date > new Date(to + 'T23:59:59.999')) return false;
  return true;
}

function csvCell(value: string | number) {
  return '"' + String(value).replace(/"/g, '""') + '"';
}

function StatusPill({ status }: { status: ApplicationStatus }) {
  const meta = STATUS_META[status] ?? STATUS_META.pending;
  return (
    <span className={'inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium ' + meta.tone}>
      {meta.label}
    </span>
  );
}

function Metric({
  title,
  count,
  caption,
  selected,
  onClick,
  icon: Icon,
}: {
  title: string;
  count: number;
  caption: string;
  selected: boolean;
  onClick: () => void;
  icon: typeof FileSearch;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={
        'min-w-0 rounded-xl border bg-white p-4 text-left transition-colors hover:border-emerald-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:bg-zinc-900 ' +
        (selected
          ? 'border-emerald-500 ring-1 ring-emerald-500/20 dark:border-emerald-400'
          : 'border-zinc-200 dark:border-white/[0.08]')
      }
    >
      <span className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium text-zinc-600 dark:text-zinc-300">{title}</span>
        <Icon className="h-4 w-4 shrink-0 text-zinc-500 dark:text-zinc-400" aria-hidden="true" />
      </span>
      <span className="mt-3 block text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">{count}</span>
      <span className="mt-1 hidden text-xs leading-5 text-zinc-600 sm:block dark:text-zinc-400">{caption}</span>
    </button>
  );
}

export default function TenantApplicationsClient({
  applications,
  loadError,
}: {
  applications: Application[];
  loadError?: string | null;
}) {
  const copyText = useTranslations();

  const [filter, setFilter] = useState<ApplicationFilter>('all');
  const [query, setQuery] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);
  const [withdrawTarget, setWithdrawTarget] = useState<Application | null>(null);
  const [withdrawing, setWithdrawing] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  const counts = useMemo(() => ({
    total: applications.length,
    pending: applications.filter((item) => item.status === 'pending').length,
    underReview: applications.filter((item) => item.status === 'under_review').length,
    actionRequired: applications.filter((item) => item.status === 'under_review' && !!item.requestedInfoAt).length,
    accepted: applications.filter((item) => item.status === 'accepted').length,
    closed: applications.filter((item) => item.status === 'rejected' || item.status === 'withdrawn').length,
  }), [applications]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return applications.filter((item) => {
      const statusMatches =
        filter === 'all' ||
        (filter === 'pending' && item.status === 'pending') ||
        (filter === 'under_review' && item.status === 'under_review' && !item.requestedInfoAt) ||
        (filter === 'action_required' && item.status === 'under_review' && !!item.requestedInfoAt) ||
        (filter === 'accepted' && item.status === 'accepted') ||
        (filter === 'closed' && (item.status === 'rejected' || item.status === 'withdrawn'));
      if (!statusMatches) return false;
      if ((fromDate || toDate) && !matchesDateRange(item.createdAt, fromDate, toDate)) return false;
      if (!term) return true;
      const haystack = [
        item.listing.title,
        item.listing.address,
        item.listing.area,
        item.listing.state,
        item.landlord.fullName,
        item.id,
        applicationReference(item.id),
        STATUS_META[item.status]?.label ?? item.status,
      ].join(' ').toLowerCase();
      return haystack.includes(term);
    });
  }, [applications, filter, query, fromDate, toDate]);

  const pageSize = 8;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);
  const rangeStart = filtered.length === 0 ? 0 : (page - 1) * pageSize + 1;
  const rangeEnd = Math.min(page * pageSize, filtered.length);

  function setActiveFilter(next: ApplicationFilter) {
    setFilter(next);
    setPage(1);
  }

  function exportCsv() {
    const rows = filtered.map((item) => [
      applicationReference(item.id),
      item.listing.title,
      item.listing.area,
      item.listing.state,
      item.landlord.fullName,
      STATUS_META[item.status]?.label ?? item.status,
      item.createdAt,
      item.listing.price,
    ].map(csvCell).join(','));
    const csv = [
      ['Reference', 'Property', 'Area', 'State', 'Landlord', 'Status', 'Submitted', 'Advertised rent'].map(csvCell).join(','),
      ...rows,
    ].join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'propatibox-applications.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  function withdrawApplication() {
    if (!withdrawTarget || withdrawing) return;
    const target = withdrawTarget;
    setWithdrawing(true);
    startTransition(async () => {
      try {
        const response = await fetch('/api/applications/' + target.id, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'withdrawn' }),
        });
        if (!response.ok) {
          const result = await response.json().catch(() => ({}));
          toast.error(result.error || 'We could not withdraw this application.');
          return;
        }
        toast.success('Application withdrawn.');
        setWithdrawTarget(null);
        router.refresh();
      } catch {
        toast.error('We could not reach the server. Please try again.');
      } finally {
        setWithdrawing(false);
      }
    });
  }

  return (
    <main className="mx-auto w-full max-w-[1400px] space-y-6 pb-8">


      <header className="flex flex-col gap-4 border-b border-zinc-200 pb-5 dark:border-white/[0.08] sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-3xl">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">{copyText('navigation.applications')}</h1>
          <p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-400">Track each application and see when a landlord needs more information.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => setHelpOpen((open) => !open)} aria-expanded={helpOpen}>
            <Info className="mr-2 h-4 w-4" /> Application help
          </Button>
          {applications.length > 0 && <Button asChild size="sm" className="bg-primary text-white hover:bg-primary/90">
            <Link href="/dashboard/tenant/search"><Building2 className="mr-2 h-4 w-4" /> {copyText('public.exploreProperties')}</Link>
          </Button>}
        </div>
      </header>

      {helpOpen && (
        <section className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-sm dark:border-emerald-500/20 dark:bg-emerald-500/[0.06]" aria-label="Application help">
          <div className="flex gap-3">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-300" />
            <div>
              <h2 className="font-medium text-zinc-900 dark:text-white">Understanding your application</h2>
              <p className="mt-1 leading-6 text-zinc-700 dark:text-zinc-300">
                Statuses reflect the application record shared with the property owner. Open an application to review its notes and the documents already attached to it.
              </p>
            </div>
          </div>
        </section>
      )}

      {loadError ? (
        <section className="rounded-xl border border-red-200 bg-red-50 p-5 dark:border-red-500/20 dark:bg-red-500/[0.08]" role="alert">
          <h2 className="font-semibold text-zinc-900 dark:text-white">Applications couldn’t be loaded</h2>
          <p className="mt-1 text-sm text-zinc-700 dark:text-zinc-300">{loadError}</p>
          <Button type="button" variant="outline" size="sm" className="mt-4" onClick={() => router.refresh()}>{copyText('common.tryAgain')}</Button>
        </section>
      ) : (
        <>
          {applications.length > 0 && (
            <section className="grid grid-cols-2 gap-3 xl:grid-cols-4" aria-label="Application overview">
              <Metric title={copyText('common.submitted')} count={counts.pending} caption="Waiting for an initial review" selected={filter === 'pending'} onClick={() => setActiveFilter(filter === 'pending' ? 'all' : 'pending')} icon={Clock3} />
              <Metric title={copyText('common.inProgress')} count={counts.underReview} caption="Being reviewed by the property owner" selected={filter === 'under_review'} onClick={() => setActiveFilter(filter === 'under_review' ? 'all' : 'under_review')} icon={FileSearch} />
              <Metric title={copyText('common.actionRequired')} count={counts.actionRequired} caption="A follow-up was recorded for you" selected={filter === 'action_required'} onClick={() => setActiveFilter(filter === 'action_required' ? 'all' : 'action_required')} icon={Info} />
              <Metric title={copyText('common.accepted')} count={counts.accepted} caption="Accepted applications" selected={filter === 'accepted'} onClick={() => setActiveFilter(filter === 'accepted' ? 'all' : 'accepted')} icon={CheckCircle2} />
            </section>
          )}

          <section className="space-y-4" aria-label={copyText('navigation.applications')}>
            {applications.length > 0 && (
              <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-white/[0.08] dark:bg-zinc-900">
                <div className="flex flex-col gap-3">
                  <div className="flex gap-2 overflow-x-auto pb-1 sm:flex-wrap" role="group" aria-label="Filter applications by status">
                    {([
                      ['all', 'All', counts.total],
                      ['pending', 'Awaiting review', counts.pending],
                      ['under_review', 'In progress', counts.underReview - counts.actionRequired],
                      ['action_required', 'Action required', counts.actionRequired],
                      ['accepted', 'Accepted', counts.accepted],
                      ['closed', 'Closed', counts.closed],
                    ] as [ApplicationFilter, string, number][]).map(([key, label, count]) => (
                      <button
                        type="button"
                        key={key}
                        onClick={() => setActiveFilter(key)}
                        aria-pressed={filter === key}
                        className={'inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ' +
                          (filter === key
                            ? 'bg-emerald-700 text-white dark:bg-emerald-500 dark:text-zinc-950'
                            : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-white/[0.06] dark:text-zinc-300 dark:hover:bg-white/[0.1]')}
                      >
                        {label}<span className={filter === key ? 'text-white/80 dark:text-zinc-950/70' : 'text-zinc-500'}>{count}</span>
                      </button>
                    ))}
                  </div>
                  <div className="grid items-end gap-3 md:grid-cols-[minmax(190px,1fr)_160px_160px_auto]">
                    <label className="relative block">
                      <span className="sr-only">{copyText('operations.searchApplications')}</span>
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" aria-hidden="true" />
                      <Input
                        value={query}
                        onChange={(event) => { setQuery(event.target.value); setPage(1); }}
                        placeholder="Property, landlord or reference"
                        className="h-10 pl-9"
                      />
                    </label>
                    <label className="grid gap-1 text-xs text-muted-foreground">Submitted from
                      <Input type="date" value={fromDate} onChange={(event) => { setFromDate(event.target.value); setPage(1); }} className="h-10" aria-label="Submitted from" />
                    </label>
                    <label className="grid gap-1 text-xs text-muted-foreground">Submitted through
                      <Input type="date" value={toDate} onChange={(event) => { setToDate(event.target.value); setPage(1); }} className="h-10" aria-label="Submitted through" />
                    </label>
                    <Button type="button" variant="outline" className="h-10" onClick={exportCsv} disabled={filtered.length === 0}>
                      <ArrowDownToLine className="mr-2 h-4 w-4" /> {copyText('common.export')}
                    </Button>
                  </div>
                </div>
              </div>
            )}
            {filtered.length === 0 ? (
              applications.length === 0 ? (
                <section className="rounded-xl border border-zinc-200 bg-white px-5 py-12 text-center dark:border-white/[0.08] dark:bg-zinc-900">
                  <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                    <Building2 className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h2 className="mt-4 text-lg font-semibold text-zinc-950 dark:text-white">{copyText('workflow.emptyApplications')}</h2>
                  <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-zinc-600 dark:text-zinc-400">
                    Start an application from a property listing. You can track the landlord’s response here.
                  </p>
                  <Button asChild className="mt-5 bg-primary text-white hover:bg-primary/90">
                    <Link href="/dashboard/tenant/search">{copyText('public.exploreProperties')} <ArrowRight className="ml-2 h-4 w-4" /></Link>
                  </Button>
                </section>
              ) : (
                <section className="rounded-xl border border-dashed border-zinc-300 px-5 py-10 text-center dark:border-white/15">
                  <Search className="mx-auto h-5 w-5 text-zinc-500" aria-hidden="true" />
                  <h2 className="mt-3 font-semibold text-zinc-900 dark:text-white">No applications match these filters</h2>
                  <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">Adjust your search or date range to see more records.</p>
                  <Button type="button" variant="outline" size="sm" className="mt-4" onClick={() => { setQuery(''); setFromDate(''); setToDate(''); setActiveFilter('all'); }}>{copyText('common.clearFilters')}</Button>
                </section>
              )
            ) : (
              <>
                <div className="hidden overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-white/[0.08] dark:bg-zinc-900 xl:block">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[1080px] text-left text-sm">
                      <thead className="bg-zinc-50 text-xs font-medium text-zinc-600 dark:bg-white/[0.04] dark:text-zinc-400">
                        <tr>
                          <th className="px-4 py-3">{copyText('common.property')}</th>
                          <th className="px-4 py-3">Landlord / agent</th>
                          <th className="px-4 py-3">{copyText('workflow.rent')}</th>
                          <th className="px-4 py-3">{copyText('common.reference')}</th>
                          <th className="px-4 py-3">{copyText('common.submitted')}</th>
                          <th className="px-4 py-3">Current stage</th>
                          <th className="px-4 py-3 text-right">{copyText('common.actions')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100 dark:divide-white/[0.06]">
                        {visible.map((item) => {
                          const image = item.listing.images[0]?.url;
                          const canWithdraw = item.status === 'pending' || item.status === 'under_review';
                          return (
                            <tr key={item.id} className="transition-colors hover:bg-zinc-50/80 dark:hover:bg-white/[0.025]">
                              <td className="px-4 py-4">
                                <div className="flex min-w-[250px] items-center gap-3">
                                  <div className="h-14 w-[76px] shrink-0 overflow-hidden rounded-md bg-zinc-100 dark:bg-zinc-800">
                                    {image ? <img src={image} alt="" className="h-full w-full object-cover" /> : <span className="flex h-full w-full items-center justify-center"><Building2 className="h-5 w-5 text-zinc-400" /></span>}
                                  </div>
                                  <div className="min-w-0">
                                    <p className="truncate font-medium text-zinc-950 dark:text-white">{item.listing.title}</p>
                                    <p className="mt-1 flex items-center gap-1 truncate text-xs text-zinc-600 dark:text-zinc-400"><MapPin className="h-3 w-3 shrink-0" />{item.listing.area}, {item.listing.state}</p>
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-4">
                                <p className="max-w-[190px] truncate font-medium text-zinc-800 dark:text-zinc-200">{item.landlord.fullName || copyText('common.propertyOwner')}</p>
                                {item.landlord.email && <a href={'mailto:' + item.landlord.email} className="mt-1 inline-flex max-w-[190px] items-center gap-1 truncate text-xs text-zinc-600 underline-offset-2 hover:underline dark:text-zinc-400"><Mail className="h-3 w-3 shrink-0" />{item.landlord.email}</a>}
                              </td>
                              <td className="whitespace-nowrap px-4 py-4">
                                <p className="font-medium text-zinc-950 dark:text-white">{formatNairaFull(Number(item.listing.price))}</p>
                                <p className="mt-1 text-xs text-zinc-500">per {item.listing.pricePeriod || 'year'}</p>
                              </td>
                              <td className="whitespace-nowrap px-4 py-4 font-mono text-xs text-zinc-700 dark:text-zinc-300">{applicationReference(item.id)}</td>
                              <td className="whitespace-nowrap px-4 py-4 text-zinc-700 dark:text-zinc-300">{formatDate(item.createdAt)}</td>
                              <td className="px-4 py-4">
                                <StatusPill status={item.status} />
                                {item.requestedInfoAt && item.status === 'under_review' && (
                                  <p className="mt-1.5 max-w-[190px] text-xs leading-5 text-amber-800 dark:text-amber-200">A follow-up is recorded. Review the application notes.</p>
                                )}
                                <p className="mt-1 text-xs text-zinc-500">{copyText('common.updated')} {formatDate(item.updatedAt)}</p>
                              </td>
                              <td className="whitespace-nowrap px-4 py-4 text-right">
                                <div className="flex justify-end gap-2">
                                  <Button asChild variant="outline" size="sm">
                                    <Link href={'/dashboard/tenant/applications/' + item.id}>View application</Link>
                                  </Button>
                                  {canWithdraw && (
                                    <Button type="button" variant="ghost" size="sm" className="text-red-700 hover:text-red-800 dark:text-red-300" onClick={() => setWithdrawTarget(item)}>
                                      {copyText('workspace.withdraw')}
                                    </Button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="grid gap-3 xl:hidden">
                  {visible.map((item) => {
                    const image = item.listing.images[0]?.url;
                    const canWithdraw = item.status === 'pending' || item.status === 'under_review';
                    return (
                      <article key={item.id} className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-white/[0.08] dark:bg-zinc-900">
                        <div className="flex gap-3">
                          <div className="h-[72px] w-[88px] shrink-0 overflow-hidden rounded-md bg-zinc-100 dark:bg-zinc-800">
                            {image ? <img src={image} alt="" className="h-full w-full object-cover" /> : <span className="flex h-full w-full items-center justify-center"><Building2 className="h-5 w-5 text-zinc-400" /></span>}
                          </div>
                          <div className="min-w-0 flex-1">
                            <h2 className="truncate font-semibold text-zinc-950 dark:text-white">{item.listing.title}</h2>
                            <p className="mt-1 flex items-center gap-1 truncate text-xs text-zinc-600 dark:text-zinc-400"><MapPin className="h-3 w-3 shrink-0" />{item.listing.area}, {item.listing.state}</p>
                            <div className="mt-2"><StatusPill status={item.status} /></div>
                          </div>
                        </div>
                        <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-3 border-t border-zinc-100 pt-3 text-sm dark:border-white/[0.06]">
                          <div><p className="text-xs text-zinc-500">{copyText('workflow.rent')}</p><p className="mt-1 font-medium text-zinc-900 dark:text-zinc-100">{formatNairaFull(Number(item.listing.price))}<span className="ml-1 text-xs font-normal text-zinc-500">/ {item.listing.pricePeriod || 'year'}</span></p></div>
                          <div><p className="text-xs text-zinc-500">{copyText('common.reference')}</p><p className="mt-1 font-mono text-xs text-zinc-800 dark:text-zinc-200">{applicationReference(item.id)}</p></div>
                          <div><p className="text-xs text-zinc-500">{copyText('common.submitted')}</p><p className="mt-1 text-zinc-800 dark:text-zinc-200">{formatDate(item.createdAt)}</p></div>
                          <div><p className="text-xs text-zinc-500">{copyText('navigation.landlord')}</p><p className="mt-1 truncate text-zinc-800 dark:text-zinc-200">{item.landlord.fullName || copyText('common.propertyOwner')}</p></div>
                        </div>
                        {item.requestedInfoAt && item.status === 'under_review' && (
                          <p className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900 dark:bg-amber-500/10 dark:text-amber-100">A follow-up is recorded. Review the application notes.</p>
                        )}
                        <div className="mt-4 flex flex-wrap gap-2">
                          <Button asChild size="sm" className="bg-primary text-white hover:bg-primary/90">
                            <Link href={'/dashboard/tenant/applications/' + item.id}>View application <ArrowRight className="ml-2 h-4 w-4" /></Link>
                          </Button>
                          {canWithdraw && <Button type="button" variant="outline" size="sm" onClick={() => setWithdrawTarget(item)}>{copyText('workspace.withdraw')}</Button>}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </>
            )}

            {filtered.length > 0 && (
              <div className="flex flex-col gap-3 text-sm text-zinc-600 dark:text-zinc-400 sm:flex-row sm:items-center sm:justify-between">
                <p>{copyText('common.showing')} {rangeStart}–{rangeEnd} of {filtered.length} matching applications</p>
                <div className="flex items-center gap-2">
                  <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))}>{copyText('common.previous')}</Button>
                  <span aria-live="polite" className="min-w-16 text-center text-xs">{copyText('common.page')} {page} of {pageCount}</span>
                  <Button type="button" variant="outline" size="sm" disabled={page >= pageCount} onClick={() => setPage((current) => Math.min(pageCount, current + 1))}>{copyText('common.next')}</Button>
                </div>
              </div>
            )}
          </section>
        </>
      )}

      <Dialog open={!!withdrawTarget} onOpenChange={(open) => !open && !withdrawing && setWithdrawTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Withdraw this application?</DialogTitle>
            <DialogDescription>
              This will change the application status to withdrawn for {withdrawTarget?.listing.title || 'this property'}. Any payment or refund questions follow the payment provider’s process and applicable terms.
            </DialogDescription>
          </DialogHeader>
          <p className="rounded-lg bg-zinc-50 p-3 font-mono text-xs text-zinc-600 dark:bg-white/[0.04] dark:text-zinc-300">
            {copyText('workspace.referenceCaption')} {withdrawTarget ? applicationReference(withdrawTarget.id) : '—'}
          </p>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setWithdrawTarget(null)} disabled={withdrawing}>Keep application</Button>
            <Button type="button" variant="destructive" onClick={withdrawApplication} disabled={withdrawing || isPending}>
              <XCircle className="mr-2 h-4 w-4" />{withdrawing ? 'Withdrawing…' : copyText('workspace.confirmWithdrawal')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
