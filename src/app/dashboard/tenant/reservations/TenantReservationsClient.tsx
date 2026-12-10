'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle, BedDouble, CalendarDays, Check, ChevronLeft, ChevronRight, Clock3,
  Filter, MapPin, Search, SlidersHorizontal, WalletCards,
} from 'lucide-react';
import CancellationDialog from './CancellationDialog';

type ReservationStatus = 'all' | 'pending' | 'confirmed' | 'upcoming' | 'ongoing' | 'completed' | 'cancelled';
type SortOrder = 'newest' | 'oldest' | 'upcoming' | 'updated' | 'amount_high' | 'amount_low';

export type TenantReservation = {
  id: string;
  status: string;
  paymentStatus: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  adults: number;
  children: number;
  totalPrice: number;
  basePrice: number;
  specialRequests: string | null;
  createdAt: string;
  updatedAt: string;
  cancelledAt: string | null;
  transactionId: string | null;
  transaction: { id: string; status: string; amount: number } | null;
  listing: { id: string; title: string; address: string; area: string; city: string | null; state: string; image: string | null };
};

type ReservationFilters = {
  q: string; status: ReservationStatus; paymentStatus: string; propertyId: string;
  checkInFrom: string; checkInTo: string; checkOutFrom: string; checkOutTo: string;
  requestFrom: string; requestTo: string; guests: string; sort: SortOrder; page: number; limit: number;
};

type ReservationResponse = {
  bookings: TenantReservation[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
  counts: Record<ReservationStatus, number>;
  metrics: { totalReservations: number; upcomingStays: number; activeStays: number; pendingPayments: number; pendingRefunds: null };
  properties: { id: string; title: string }[];
};

const initialFilters: ReservationFilters = {
  q: '', status: 'all', paymentStatus: 'all', propertyId: 'all',
  checkInFrom: '', checkInTo: '', checkOutFrom: '', checkOutTo: '',
  requestFrom: '', requestTo: '', guests: 'all', sort: 'newest', page: 1, limit: 10,
};

const tabs: { id: ReservationStatus; label: string }[] = [
  { id: 'all', label: 'All reservations' }, { id: 'pending', label: 'Pending' },
  { id: 'confirmed', label: 'Confirmed' }, { id: 'upcoming', label: 'Upcoming' },
  { id: 'ongoing', label: 'Ongoing' }, { id: 'completed', label: 'Completed' },
  { id: 'cancelled', label: 'Cancelled' },
];

const money = (amount: number) => `₦${Math.round(amount).toLocaleString('en-NG')}`;
const dateLabel = (value: string) => new Date(`${value.slice(0, 10)}T12:00:00`).toLocaleDateString('en-NG', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Lagos',
});
const timestampLabel = (value: string) => new Date(value).toLocaleDateString('en-NG', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Lagos',
});
const statusName = (value: string) => value === 'checked_in' || value === 'ongoing'
  ? 'Ongoing' : value.charAt(0).toUpperCase() + value.slice(1).replaceAll('_', ' ');

function statusTone(value: string) {
  if (value === 'confirmed' || value === 'checked_in' || value === 'ongoing') return 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300';
  if (value === 'pending') return 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300';
  if (value === 'cancelled') return 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300';
  return 'border-zinc-200 bg-zinc-100 text-zinc-700 dark:border-white/[0.08] dark:bg-zinc-800 dark:text-zinc-300';
}

function paymentName(value: string) {
  const names: Record<string, string> = { pending: 'Pending', paid: 'Paid', failed: 'Failed', refunded: 'Refunded' };
  return names[value] || statusName(value);
}

function canSelfCancel(reservation: TenantReservation) {
  return reservation.status === 'pending' && reservation.paymentStatus === 'pending' && !reservation.transactionId;
}

function SkeletonCard() {
  return <div className="animate-pulse overflow-hidden rounded-xl border border-zinc-200 bg-white p-4 dark:border-white/[0.08] dark:bg-zinc-900 sm:p-5" aria-hidden="true">
    <div className="flex flex-col gap-5 sm:flex-row"><div className="h-40 w-full shrink-0 rounded-lg bg-zinc-100 dark:bg-zinc-800 sm:h-36 sm:w-56" />
      <div className="min-w-0 flex-1 space-y-4"><div className="h-5 w-2/3 rounded bg-zinc-100 dark:bg-zinc-800" /><div className="h-4 w-1/2 rounded bg-zinc-100 dark:bg-zinc-800" /><div className="grid gap-3 sm:grid-cols-3"><div className="h-14 rounded bg-zinc-100 dark:bg-zinc-800" /><div className="h-14 rounded bg-zinc-100 dark:bg-zinc-800" /><div className="h-14 rounded bg-zinc-100 dark:bg-zinc-800" /></div></div>
    </div>
  </div>;
}

export default function TenantReservationsClient() {
  const [filters, setFilters] = useState<ReservationFilters>(initialFilters);
  const [response, setResponse] = useState<ReservationResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value === '' || value === 'all' || (key === 'sort' && value === 'newest')) continue;
      params.set(key, String(value));
    }
    return params.toString();
  }, [filters]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const result = await fetch(`/api/bookings?${queryString}`, { cache: 'no-store', signal: controller.signal });
        const json = await result.json();
        if (!result.ok) throw new Error(json.error || 'Reservations could not be loaded.');
        setResponse(json as ReservationResponse);
      } catch (requestError) {
        if (controller.signal.aborted) return;
        setError(requestError instanceof Error ? requestError.message : 'Reservations could not be loaded.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 180);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [queryString, retryKey]);

  function updateFilter<K extends keyof ReservationFilters>(key: K, value: ReservationFilters[K]) {
    setFilters((current) => ({ ...current, [key]: value, page: key === 'page' ? Number(value) : 1 }));
  }
  function clearFilters() { setFilters(initialFilters); }

  const resultCount = response?.pagination.total ?? 0;
  const pageCount = Math.max(response?.pagination.totalPages ?? 0, 1);
  const metrics = response?.metrics;
  const counts = response?.counts;
  const activeFilterCount = [
    filters.q, filters.paymentStatus !== 'all' ? filters.paymentStatus : '', filters.propertyId !== 'all' ? filters.propertyId : '',
    filters.checkInFrom, filters.checkInTo, filters.checkOutFrom, filters.checkOutTo, filters.requestFrom, filters.requestTo,
    filters.guests !== 'all' ? filters.guests : '', filters.status !== 'all' ? filters.status : '',
  ].filter(Boolean).length;

  function setMetricFilter(status: ReservationStatus, paymentStatus = 'all') {
    setFilters((current) => ({ ...current, status, paymentStatus, page: 1 }));
    setNotice(null);
  }

  const metricItems = [
    { label: 'Total reservations', value: metrics?.totalReservations ?? '—', icon: CalendarDays, action: () => setMetricFilter('all'), disabled: false },
    { label: 'Upcoming stays', value: metrics?.upcomingStays ?? '—', icon: CalendarDays, action: () => setMetricFilter('upcoming'), disabled: false },
    { label: 'Active stays', value: metrics?.activeStays ?? '—', icon: BedDouble, action: () => setMetricFilter('ongoing'), disabled: false },
    { label: 'Pending payments', value: metrics?.pendingPayments ?? '—', icon: WalletCards, action: () => setMetricFilter('all', 'pending'), disabled: false },
    { label: 'Pending refunds', value: 'Not tracked', icon: Clock3, action: undefined, disabled: true },
  ];
  const hasFilters = activeFilterCount > 0 || filters.sort !== 'newest' || filters.limit !== 10;
  const activeFilters: { label: string; clear: () => void }[] = [];
  if (filters.q) activeFilters.push({ label: `Search: ${filters.q}`, clear: () => updateFilter('q', '') });
  if (filters.status !== 'all') activeFilters.push({ label: `Status: ${tabs.find((tab) => tab.id === filters.status)?.label}`, clear: () => updateFilter('status', 'all') });
  if (filters.paymentStatus !== 'all') activeFilters.push({ label: `Payment: ${paymentName(filters.paymentStatus)}`, clear: () => updateFilter('paymentStatus', 'all') });
  if (filters.propertyId !== 'all') activeFilters.push({ label: `Property: ${response?.properties.find((property) => property.id === filters.propertyId)?.title || 'Selected'}`, clear: () => updateFilter('propertyId', 'all') });
  if (filters.guests !== 'all') activeFilters.push({ label: `${filters.guests} guest${filters.guests === '1' ? '' : 's'}`, clear: () => updateFilter('guests', 'all') });
  for (const [key, label] of [['checkInFrom', 'Check-in from'], ['checkInTo', 'Check-in to'], ['checkOutFrom', 'Check-out from'], ['checkOutTo', 'Check-out to'], ['requestFrom', 'Requested from'], ['requestTo', 'Requested to']] as const) {
    const value = filters[key];
    if (value) activeFilters.push({ label: `${label}: ${dateLabel(value)}`, clear: () => updateFilter(key, '') });
  }

  return <main className="mx-auto flex w-full max-w-[1320px] flex-col gap-6 px-4 py-5 sm:px-6 lg:px-8">
    <header className="flex flex-col justify-between gap-4 border-b border-zinc-200 pb-5 dark:border-white/[0.08] sm:flex-row sm:items-end">
      <div className="max-w-2xl"><p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">Tenant workspace</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">My reservations</h1><p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-400">Manage your shortlet bookings, upcoming stays, payments and reservation details in one place.</p></div>
      <Link href="/listings?category=short-let" className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-white transition hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 active:scale-[0.98]"><CalendarDays className="h-4 w-4" /> Find a shortlet</Link>
    </header>

    <section aria-label="Reservation overview" className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
      {metricItems.map(({ label, value, icon: Icon, action, disabled }) => {
        const content = <><div className="flex items-center justify-between gap-2 text-zinc-500 dark:text-zinc-400"><span className="text-xs font-medium">{label}</span><Icon className="h-4 w-4" /></div><div className={`mt-2 text-xl font-semibold tabular-nums ${value === 'Not tracked' ? 'text-sm text-zinc-500 dark:text-zinc-400' : 'text-zinc-950 dark:text-white'}`}>{value}</div>{disabled && <div className="mt-1 text-[11px] leading-4 text-zinc-500 dark:text-zinc-500">Shortlet refunds are not linked to booking records.</div>}</>;
        return action ? <button key={label} type="button" onClick={action} className="rounded-lg border border-zinc-200 bg-white p-3 text-left transition hover:border-emerald-300 hover:bg-emerald-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-white/[0.08] dark:bg-zinc-900 dark:hover:border-emerald-500/40 dark:hover:bg-emerald-500/[0.04]">{content}</button> : <div key={label} className="rounded-lg border border-dashed border-zinc-200 bg-zinc-50/60 p-3 dark:border-white/[0.08] dark:bg-zinc-900/60">{content}</div>;
      })}
    </section>

    <section aria-label="Search and filter reservations" className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <label className="relative min-w-0 flex-1"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" /><span className="sr-only">Search reservations</span><input value={filters.q} onChange={(event) => updateFilter('q', event.target.value)} placeholder="Search by property, address or booking reference" className="h-10 w-full rounded-lg border border-zinc-200 bg-white pl-9 pr-3 text-sm text-zinc-900 outline-none transition placeholder:text-zinc-500 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white" /></label>
        <label className="relative sm:w-52"><SlidersHorizontal className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" /><span className="sr-only">Sort reservations</span><select value={filters.sort} onChange={(event) => updateFilter('sort', event.target.value as SortOrder)} className="h-10 w-full appearance-none rounded-lg border border-zinc-200 bg-white pl-9 pr-8 text-sm text-zinc-800 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"><option value="newest">Newest bookings</option><option value="oldest">Oldest bookings</option><option value="upcoming">Upcoming check-in</option><option value="updated">Recently updated</option><option value="amount_high">Highest amount</option><option value="amount_low">Lowest amount</option></select></label>
        <button type="button" aria-expanded={showFilters} onClick={() => setShowFilters((current) => !current)} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"><Filter className="h-4 w-4" /> Filters{activeFilterCount > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-emerald-100 px-1 text-xs font-semibold text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">{activeFilterCount}</span>}</button>
      </div>
      {showFilters && <div className="grid gap-3 rounded-lg border border-zinc-200 bg-white p-4 dark:border-white/[0.08] dark:bg-zinc-900 sm:grid-cols-2 lg:grid-cols-4">
        <label className="space-y-1 text-xs font-medium text-zinc-600 dark:text-zinc-400">Reservation status<select value={filters.status} onChange={(event) => updateFilter('status', event.target.value as ReservationStatus)} className="h-10 w-full rounded-md border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none focus:border-emerald-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white">{tabs.map((tab) => <option key={tab.id} value={tab.id}>{tab.label}</option>)}</select></label>
        <label className="space-y-1 text-xs font-medium text-zinc-600 dark:text-zinc-400">Payment status<select value={filters.paymentStatus} onChange={(event) => updateFilter('paymentStatus', event.target.value)} className="h-10 w-full rounded-md border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none focus:border-emerald-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"><option value="all">Any payment status</option><option value="pending">Pending</option><option value="paid">Paid</option><option value="failed">Failed</option><option value="refunded">Refunded</option></select></label>
        <label className="space-y-1 text-xs font-medium text-zinc-600 dark:text-zinc-400">Property<select value={filters.propertyId} onChange={(event) => updateFilter('propertyId', event.target.value)} className="h-10 w-full rounded-md border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none focus:border-emerald-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"><option value="all">All properties</option>{response?.properties.map((property) => <option key={property.id} value={property.id}>{property.title}</option>)}</select></label>
        <label className="space-y-1 text-xs font-medium text-zinc-600 dark:text-zinc-400">Guest count<select value={filters.guests} onChange={(event) => updateFilter('guests', event.target.value)} className="h-10 w-full rounded-md border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none focus:border-emerald-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"><option value="all">Any guest count</option>{Array.from({ length: 10 }, (_, index) => index + 1).map((count) => <option key={count} value={String(count)}>{count} {count === 1 ? 'guest' : 'guests'}</option>)}</select></label>
        <label className="space-y-1 text-xs font-medium text-zinc-600 dark:text-zinc-400">Check-in from<input type="date" value={filters.checkInFrom} onChange={(event) => updateFilter('checkInFrom', event.target.value)} className="mt-1 h-10 w-full rounded-md border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none focus:border-emerald-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white" /></label>
        <label className="space-y-1 text-xs font-medium text-zinc-600 dark:text-zinc-400">Check-in to<input type="date" value={filters.checkInTo} onChange={(event) => updateFilter('checkInTo', event.target.value)} className="mt-1 h-10 w-full rounded-md border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none focus:border-emerald-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white" /></label>
        <label className="space-y-1 text-xs font-medium text-zinc-600 dark:text-zinc-400">Check-out from<input type="date" value={filters.checkOutFrom} onChange={(event) => updateFilter('checkOutFrom', event.target.value)} className="mt-1 h-10 w-full rounded-md border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none focus:border-emerald-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white" /></label>
        <label className="space-y-1 text-xs font-medium text-zinc-600 dark:text-zinc-400">Check-out to<input type="date" value={filters.checkOutTo} onChange={(event) => updateFilter('checkOutTo', event.target.value)} className="mt-1 h-10 w-full rounded-md border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none focus:border-emerald-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white" /></label>
        <label className="space-y-1 text-xs font-medium text-zinc-600 dark:text-zinc-400">Requested from<input type="date" value={filters.requestFrom} onChange={(event) => updateFilter('requestFrom', event.target.value)} className="mt-1 h-10 w-full rounded-md border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none focus:border-emerald-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white" /></label>
        <label className="space-y-1 text-xs font-medium text-zinc-600 dark:text-zinc-400">Requested to<input type="date" value={filters.requestTo} onChange={(event) => updateFilter('requestTo', event.target.value)} className="mt-1 h-10 w-full rounded-md border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none focus:border-emerald-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white" /></label>
        <div className="flex items-end lg:col-span-2"><button type="button" onClick={clearFilters} className="h-10 rounded-md px-3 text-sm font-semibold text-emerald-800 underline-offset-4 hover:underline dark:text-emerald-300">Clear all filters</button></div>
      </div>}
      {activeFilters.length > 0 && <div className="flex flex-wrap items-center gap-2" aria-label="Active filters"><span className="mr-1 text-xs font-medium text-zinc-500 dark:text-zinc-400">Active filters</span>{activeFilters.map((filter) => <span key={filter.label} className="inline-flex max-w-full items-center gap-1 rounded-md bg-zinc-100 py-1 pl-2.5 pr-1 text-xs text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"><span className="max-w-[15rem] truncate">{filter.label}</span><button type="button" onClick={filter.clear} aria-label={`Remove ${filter.label} filter`} className="grid h-5 w-5 shrink-0 place-items-center rounded hover:bg-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:hover:bg-zinc-700">×</button></span>)}</div>}
    </section>

    <nav aria-label="Reservation status" className="-mx-4 overflow-x-auto border-b border-zinc-200 px-4 dark:border-white/[0.08] sm:mx-0 sm:px-0"><div className="flex min-w-max gap-1" role="tablist">
      {tabs.map((tab) => { const selected = filters.status === tab.id; return <button key={tab.id} type="button" role="tab" aria-selected={selected} onClick={() => updateFilter('status', tab.id)} className={`inline-flex min-h-10 items-center gap-2 border-b-2 px-3 text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${selected ? 'border-emerald-600 font-semibold text-emerald-800 dark:text-emerald-300' : 'border-transparent font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white'}`}>
        {tab.label}<span className={`rounded-full px-1.5 py-0.5 text-xs tabular-nums ${selected ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300' : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400'}`}>{counts?.[tab.id] ?? '—'}</span>
      </button>; })}
    </div></nav>

    <section aria-label="Reservation results" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <div className="text-zinc-600 dark:text-zinc-400"><span className="font-semibold text-zinc-900 dark:text-white">{loading ? 'Updating…' : resultCount}</span> {resultCount === 1 ? 'reservation' : 'reservations'}{filters.status !== 'all' ? ` · ${tabs.find((tab) => tab.id === filters.status)?.label}` : ''}</div>
        <div className="flex items-center gap-3">{hasFilters && <button type="button" onClick={clearFilters} className="font-semibold text-emerald-800 hover:underline dark:text-emerald-300">Clear filters</button>}<label className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">Rows<select aria-label="Rows per page" value={filters.limit} onChange={(event) => updateFilter('limit', Number(event.target.value))} className="h-8 rounded-md border border-zinc-200 bg-white px-2 text-sm text-zinc-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"><option value={10}>10</option><option value={20}>20</option><option value={50}>50</option></select></label></div>
      </div>

      {notice && <div role="status" className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-200"><Check className="h-4 w-4" />{notice}</div>}
      {error ? <div className="rounded-lg border border-rose-200 bg-rose-50 px-5 py-6 dark:border-rose-500/20 dark:bg-rose-500/[0.06]"><div className="flex gap-3"><AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-700 dark:text-rose-300" /><div><h2 className="font-semibold text-rose-900 dark:text-rose-200">Reservations could not be loaded</h2><p className="mt-1 text-sm text-rose-800 dark:text-rose-300">{error}</p><button type="button" onClick={() => setRetryKey((key) => key + 1)} className="mt-3 text-sm font-semibold text-rose-900 underline underline-offset-4 dark:text-rose-200">Retry</button></div></div></div>
        : loading ? <div className="grid gap-3"><SkeletonCard /><SkeletonCard /></div>
        : response?.bookings.length ? <div className="grid gap-3">{response.bookings.map((reservation) => {
          const paid = reservation.transaction && ['in_escrow', 'commission_held', 'released'].includes(reservation.transaction.status) ? reservation.transaction.amount / 100 : 0;
          const outstanding = Math.max(0, reservation.totalPrice - paid);
          const location = [reservation.listing.address, reservation.listing.area, reservation.listing.city, reservation.listing.state].filter(Boolean).join(', ');
          return <article key={reservation.id} className="overflow-hidden rounded-xl border border-zinc-200 bg-white transition-colors hover:border-zinc-300 dark:border-white/[0.08] dark:bg-zinc-900 dark:hover:border-white/[0.14]">
            <div className="grid gap-4 p-4 sm:grid-cols-[13.5rem_minmax(0,1fr)] sm:p-5 lg:grid-cols-[14rem_minmax(0,1fr)_12rem]">
              <div className="relative aspect-[16/10] overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-800 sm:aspect-[4/3]">{reservation.listing.image ? <img src={reservation.listing.image} alt={reservation.listing.title} loading="lazy" decoding="async" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center text-zinc-400 dark:text-zinc-500"><CalendarDays className="h-8 w-8" /></div>}</div>
              <div className="min-w-0"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><Link href={`/dashboard/tenant/reservations/${reservation.id}`} className="text-base font-semibold text-zinc-950 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:text-white">{reservation.listing.title}</Link><p className="mt-1 flex items-start gap-1.5 text-sm text-zinc-600 dark:text-zinc-400"><MapPin className="mt-0.5 h-4 w-4 shrink-0" /><span>{location}</span></p><p className="mt-2 break-all text-xs text-zinc-500 dark:text-zinc-500">Booking ref · {reservation.id}</p></div><span className={`inline-flex shrink-0 items-center rounded-md border px-2.5 py-1 text-xs font-semibold ${statusTone(reservation.status)}`}>{statusName(reservation.status)}</span></div>
                <div className="mt-4 grid gap-3 border-t border-zinc-100 pt-3 dark:border-white/[0.06] sm:grid-cols-3 sm:border-t-0 sm:pt-0">
                  <div><p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Stay</p><p className="mt-1 text-sm font-medium text-zinc-900 dark:text-zinc-100">{dateLabel(reservation.checkIn)} – {dateLabel(reservation.checkOut)}</p><p className="mt-1 flex items-center gap-1 text-xs text-zinc-500 dark:text-zinc-500"><CalendarDays className="h-3.5 w-3.5" />{reservation.nights} night{reservation.nights === 1 ? '' : 's'}</p></div>
                  <div><p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Guests</p><p className="mt-1 text-sm font-medium text-zinc-900 dark:text-zinc-100">{reservation.adults + reservation.children} guest{reservation.adults + reservation.children === 1 ? '' : 's'}</p><p className="mt-1 flex items-center gap-1 text-xs text-zinc-500 dark:text-zinc-500"><BedDouble className="h-3.5 w-3.5" />{reservation.adults} adult{reservation.adults === 1 ? '' : 's'}{reservation.children ? ` · ${reservation.children} child${reservation.children === 1 ? '' : 'ren'}` : ''}</p></div>
                  <div><p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Payment</p><p className="mt-1 text-sm font-medium text-zinc-900 dark:text-zinc-100">{paymentName(reservation.paymentStatus)}</p><p className="mt-1 text-xs text-zinc-500 dark:text-zinc-500">Paid {money(paid)}{outstanding > 0 && reservation.status !== 'cancelled' && reservation.paymentStatus !== 'refunded' ? ` · Due ${money(outstanding)}` : ''}</p></div>
                </div>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-zinc-100 pt-3 text-xs text-zinc-500 dark:border-white/[0.06] dark:text-zinc-500"><span>Requested {timestampLabel(reservation.createdAt)}</span><span>Updated {timestampLabel(reservation.updatedAt)}</span></div>
              </div>
              <aside className="flex flex-row items-center justify-between gap-4 border-t border-zinc-100 pt-3 sm:col-span-2 lg:col-span-1 lg:flex-col lg:items-end lg:justify-center lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0 dark:border-white/[0.06]"><div className="text-left lg:text-right"><p className="text-xs text-zinc-500 dark:text-zinc-400">Total booking amount</p><p className="mt-1 text-xl font-semibold tabular-nums tracking-tight text-zinc-950 dark:text-white">{money(reservation.totalPrice)}</p></div><div className="flex flex-wrap items-center gap-2 lg:justify-end"><Link href={`/dashboard/tenant/reservations/${reservation.id}`} className="inline-flex min-h-9 items-center rounded-md bg-primary px-3 text-sm font-semibold text-white transition hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2">View reservation</Link><Link href="/dashboard/tenant/messages" aria-label={`Open messages about ${reservation.listing.title}`} className="inline-flex min-h-9 items-center rounded-md border border-zinc-200 px-3 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800">Contact host</Link>{canSelfCancel(reservation) && <CancellationDialog reservation={{ id: reservation.id, title: reservation.listing.title, checkIn: reservation.checkIn, checkOut: reservation.checkOut }} onCancelled={() => { setNotice('Reservation cancelled.'); setRetryKey((key) => key + 1); }} />}</div></aside>
            </div>
          </article>;
        })}</div>
        : response && response.metrics.totalReservations === 0 && activeFilterCount === 0 ? <div className="rounded-xl border border-dashed border-zinc-300 bg-white px-6 py-14 text-center dark:border-white/[0.12] dark:bg-zinc-900"><div className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300"><CalendarDays className="h-6 w-6" /></div><h2 className="mt-4 text-lg font-semibold text-zinc-950 dark:text-white">No reservations yet</h2><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-zinc-600 dark:text-zinc-400">Your shortlet bookings will appear here once you make a reservation.</p><Link href="/listings?category=short-let" className="mt-5 inline-flex min-h-10 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-white hover:bg-emerald-700">Explore shortlets</Link></div>
        : <div className="rounded-xl border border-zinc-200 bg-white px-6 py-12 text-center dark:border-white/[0.08] dark:bg-zinc-900"><div className="mx-auto grid h-11 w-11 place-items-center rounded-lg bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400"><Search className="h-5 w-5" /></div><h2 className="mt-3 font-semibold text-zinc-950 dark:text-white">No reservations match these filters</h2><p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">Try another search or clear your filters to see more bookings.</p><button type="button" onClick={clearFilters} className="mt-4 text-sm font-semibold text-emerald-800 underline underline-offset-4 dark:text-emerald-300">Clear filters</button></div>}

      {!error && !loading && resultCount > 0 && <div className="flex flex-col items-center justify-between gap-3 border-t border-zinc-200 pt-4 dark:border-white/[0.08] sm:flex-row"><p className="text-sm text-zinc-600 dark:text-zinc-400">Page <span className="font-semibold text-zinc-900 dark:text-white">{response?.pagination.page ?? 1}</span> of <span className="font-semibold text-zinc-900 dark:text-white">{pageCount}</span></p><div className="flex items-center gap-2"><button type="button" disabled={filters.page <= 1} onClick={() => updateFilter('page', filters.page - 1)} className="inline-flex h-9 items-center gap-1 rounded-md border border-zinc-200 px-3 text-sm font-medium text-zinc-700 disabled:cursor-not-allowed disabled:opacity-45 dark:border-zinc-700 dark:text-zinc-200"><ChevronLeft className="h-4 w-4" />Previous</button><button type="button" disabled={filters.page >= pageCount} onClick={() => updateFilter('page', filters.page + 1)} className="inline-flex h-9 items-center gap-1 rounded-md border border-zinc-200 px-3 text-sm font-medium text-zinc-700 disabled:cursor-not-allowed disabled:opacity-45 dark:border-zinc-700 dark:text-zinc-200">Next<ChevronRight className="h-4 w-4" /></button></div></div>}
    </section>
  </main>;
}
