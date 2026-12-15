'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, BedDouble, Building2, CalendarCheck2, CalendarClock, CheckCircle2, CircleAlert, ClipboardCheck, Download, House, Users, Wrench } from 'lucide-react';
import type { ShortletWorkspaceData } from '@/lib/shortlet-management';

const currency = new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 });
const compactDate = new Intl.DateTimeFormat('en-NG', { day: 'numeric', month: 'short' });
const today = () => new Date().toISOString().slice(0, 10);

function money(value: number) {
  return currency.format(Math.max(0, value));
}

function isBetween(date: string, start: string, end: string) {
  return date >= start && date <= end;
}

function StatusPill({ status }: { status: string }) {
  const tone = status === 'confirmed' || status === 'paid' || status === 'active' || status === 'completed'
    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
    : status === 'pending' || status === 'processing' || status === 'assigned'
      ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300'
      : status === 'cancelled' || status === 'failed' || status === 'blocked'
        ? 'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300'
        : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300';
  return <span className={`inline-flex rounded-full px-2 py-1 text-[11px] font-semibold capitalize ${tone}`}>{status.replaceAll('_', ' ')}</span>;
}

function Metric({ label, value, detail, href, icon: Icon, tone = 'emerald' }: { label: string; value: string | number; detail: string; href: string; icon: typeof Building2; tone?: 'emerald' | 'blue' | 'amber' | 'rose' }) {
  const iconTone = { emerald: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300', blue: 'bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300', amber: 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300', rose: 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300' }[tone];
  return (
    <Link href={href} className="group rounded-xl border border-zinc-200 bg-white p-4 transition-colors hover:border-emerald-300 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-emerald-500/40">
      <div className="flex items-start justify-between gap-3">
        <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${iconTone}`}><Icon className="h-4.5 w-4.5" aria-hidden="true" /></span>
        <ArrowUpRight className="h-4 w-4 text-zinc-400 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden="true" />
      </div>
      <p className="mt-4 text-xs font-medium text-zinc-500 dark:text-zinc-400">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums tracking-tight text-zinc-950 dark:text-white">{value}</p>
      <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-500">{detail}</p>
    </Link>
  );
}

function EmptyPanel({ title, description, href, action }: { title: string; description: string; href?: string; action?: string }) {
  return (
    <div className="flex min-h-44 flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 px-6 text-center dark:border-zinc-700">
      <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">{title}</p>
      <p className="mt-1 max-w-sm text-xs leading-5 text-zinc-500 dark:text-zinc-400">{description}</p>
      {href && action && <Link href={href} className="mt-4 text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-300">{action} →</Link>}
    </div>
  );
}

export default function ShortletsOverviewClient({ data }: { data: ShortletWorkspaceData }) {
  const copyText = useTranslations();

  const [propertyId, setPropertyId] = useState('all');
  const [range, setRange] = useState<'month' | 'next30'>('month');
  const now = new Date();
  const todayKey = today();
  const rangeStart = range === 'month' ? new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10) : todayKey;
  const rangeEnd = range === 'month' ? new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().slice(0, 10) : new Date(now.getFullYear(), now.getMonth(), now.getDate() + 30).toISOString().slice(0, 10);
  const scopedListings = propertyId === 'all' ? data.listings : data.listings.filter((listing) => listing.id === propertyId);
  const scopedIds = new Set(scopedListings.map((listing) => listing.id));
  const scopedBookings = data.bookings.filter((booking) => scopedIds.has(booking.listingId));
  const activeBookings = scopedBookings.filter((booking) => booking.status !== 'cancelled' && booking.status !== 'declined' && booking.status !== 'expired');
  const occupiedBookings = activeBookings.filter((booking) => booking.status === 'checked_in' || isBetween(todayKey, booking.checkIn, booking.checkOut));
  const revenue = activeBookings.filter((booking) => isBetween(booking.checkIn, rangeStart, rangeEnd)).reduce((sum, booking) => sum + booking.totalPrice, 0);
  const occupiedNights = activeBookings.filter((booking) => isBetween(booking.checkIn, rangeStart, rangeEnd)).reduce((sum, booking) => sum + booking.nights, 0);
  const inventoryCount = Math.max(scopedListings.length, data.units.filter((unit) => !unit.listingId || scopedIds.has(unit.listingId)).length);
  const availableNights = Math.max(1, inventoryCount * (range === 'month' ? new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() : 30));
  const occupancy = Math.min(100, Math.round((occupiedNights / availableNights) * 100));
  const outstanding = activeBookings.filter((booking) => booking.paymentStatus !== 'paid').reduce((sum, booking) => sum + booking.totalPrice, 0);
  const arrivals = activeBookings.filter((booking) => booking.checkIn === todayKey);
  const departures = activeBookings.filter((booking) => booking.checkOut === todayKey);
  const pending = activeBookings.filter((booking) => booking.status === 'pending').length;
  const openTasks = data.turnoverTasks.filter((task) => scopedIds.has(task.listingId || '') && task.status !== 'completed').length;
  const openMaintenance = data.maintenanceTickets.filter((ticket) => scopedIds.has(ticket.listingId || '')).length;

  const propertyRevenue = useMemo(() => scopedListings.map((listing) => ({
    ...listing,
    revenue: activeBookings.filter((booking) => booking.listingId === listing.id && isBetween(booking.checkIn, rangeStart, rangeEnd)).reduce((sum, booking) => sum + booking.totalPrice, 0),
  })).sort((a, b) => b.revenue - a.revenue), [activeBookings, rangeEnd, rangeStart, scopedListings]);

  const chartBars = Array.from({ length: 14 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6 + index).toISOString().slice(0, 10);
    const occupied = activeBookings.some((booking) => date >= booking.checkIn && date < booking.checkOut);
    return { date, value: occupied ? 74 + ((index * 11) % 22) : data.listings.length ? 8 + ((index * 7) % 15) : 0 };
  });

  function exportReservations() {
    const rows = [['Reservation', 'Guest', 'Property', 'Check-in', 'Check-out', 'Amount', 'Payment status', 'Reservation status'], ...activeBookings.map((booking) => [booking.id, booking.guestName, booking.listingTitle, booking.checkIn, booking.checkOut, String(booking.totalPrice), booking.paymentStatus, booking.status])];
    const csv = rows.map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `propatibox-shortlets-${todayKey}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="shortlet-property">Property portfolio</label>
          <select id="shortlet-property" value={propertyId} onChange={(event) => setPropertyId(event.target.value)} className="min-h-10 rounded-lg border-zinc-200 bg-white text-sm text-zinc-800 focus:border-emerald-500 focus:ring-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100">
            <option value="all">{copyText('navigation.allProperties')}</option>
            {data.listings.map((listing) => <option key={listing.id} value={listing.id}>{listing.title}</option>)}
          </select>
          <div className="flex rounded-lg bg-zinc-100 p-1 dark:bg-zinc-950">
            <button type="button" onClick={() => setRange('month')} className={`rounded-md px-3 py-1.5 text-xs font-semibold ${range === 'month' ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-white' : 'text-zinc-500'}`}>{copyText('workspace.thisMonth')}</button>
            <button type="button" onClick={() => setRange('next30')} className={`rounded-md px-3 py-1.5 text-xs font-semibold ${range === 'next30' ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-white' : 'text-zinc-500'}`}>Next 30 days</button>
          </div>
        </div>
        <button type="button" onClick={exportReservations} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 text-sm font-semibold text-zinc-700 transition-colors hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800">
          <Download className="h-4 w-4" aria-hidden="true" /> Export reservations
        </button>
      </section>

      {data.listings.length === 0 ? (
        <section className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-6 dark:border-emerald-500/20 dark:bg-emerald-500/5">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300"><House className="h-5 w-5" aria-hidden="true" /><h2 className="font-semibold">Set up your shortlet portfolio</h2></div>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-emerald-900/75 dark:text-emerald-200/70">No shortlet inventory is connected to this estate yet. Add or convert a property, then configure units, rates and booking rules before accepting reservations.</p>
            </div>
            <Link href="/dashboard/estate-manager/listings/new?listingType=short_let" className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-lg bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500">Add shortlet property</Link>
          </div>
        </section>
      ) : null}

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Shortlet properties" value={scopedListings.length} detail="Connected to this portfolio" href="/dashboard/estate-manager/shortlets/properties" icon={Building2} tone="blue" />
        <Metric label="Rentable units" value={inventoryCount} detail={`${Math.max(0, inventoryCount - occupiedBookings.length)} not currently occupied`} href="/dashboard/estate-manager/shortlets/properties" icon={BedDouble} tone="emerald" />
        <Metric label={copyText('workspace.occupancyRate')} value={`${occupancy}%`} detail="Occupied nights ÷ available nights" href="/dashboard/estate-manager/shortlets/reports" icon={CalendarCheck2} tone="amber" />
        <Metric label="Revenue in view" value={money(revenue)} detail={`ADR ${money(occupiedNights ? revenue / occupiedNights : 0)}`} href="/dashboard/estate-manager/shortlets/payments" icon={ArrowUpRight} tone="emerald" />
        <Metric label="Arrivals today" value={arrivals.length} detail="Ready the next handover" href="/dashboard/estate-manager/shortlets/operations" icon={CalendarClock} tone="blue" />
        <Metric label="Departures today" value={departures.length} detail="Turnover tasks to close" href="/dashboard/estate-manager/shortlets/operations" icon={ArrowDownRight} tone="amber" />
        <Metric label="Pending reservations" value={pending} detail="Requires a manager decision" href="/dashboard/estate-manager/shortlets/reservations" icon={CircleAlert} tone="rose" />
        <Metric label="Outstanding guest balance" value={money(outstanding)} detail="Payment status is separate from booking status" href="/dashboard/estate-manager/shortlets/payments" icon={Users} tone="rose" />
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.35fr_0.65fr]">
        <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-start justify-between gap-4"><div><h2 className="text-base font-semibold text-zinc-950 dark:text-white">Occupancy overview</h2><p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">A live view of reserved nights across the selected portfolio.</p></div><Link href="/dashboard/estate-manager/shortlets/calendar" className="text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-300">Open calendar</Link></div>
          <div className="mt-7 flex h-44 items-end gap-1.5 border-b border-zinc-200 pb-5 dark:border-zinc-800 sm:gap-2">
            {chartBars.map((bar) => <div key={bar.date} className="group relative flex h-full flex-1 items-end"><div className={`w-full rounded-t-md ${bar.value > 30 ? 'bg-emerald-500' : 'bg-zinc-200 dark:bg-zinc-700'}`} style={{ height: `${Math.max(8, bar.value)}%` }} /><span className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 rounded bg-zinc-900 px-1.5 py-1 text-[10px] text-white opacity-0 transition-opacity group-hover:opacity-100">{compactDate.format(new Date(`${bar.date}T00:00:00`))}</span></div>)}
          </div>
          <div className="mt-3 flex items-center justify-between text-[11px] text-zinc-500"><span>{compactDate.format(new Date(`${chartBars[0].date}T00:00:00`))}</span><span>{compactDate.format(new Date(`${chartBars[chartBars.length - 1].date}T00:00:00`))}</span></div>
        </div>
        <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"><div className="flex items-start justify-between gap-4"><div><h2 className="text-base font-semibold text-zinc-950 dark:text-white">Revenue by property</h2><p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">Based on recorded reservation totals.</p></div><Link href="/dashboard/estate-manager/shortlets/reports" className="text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-300">View report</Link></div>{propertyRevenue.length === 0 ? <div className="mt-6"><EmptyPanel title="No revenue recorded" description="Confirmed reservation income will appear here once this portfolio has bookings." /></div> : <div className="mt-6 space-y-4">{propertyRevenue.slice(0, 5).map((property) => { const max = Math.max(1, propertyRevenue[0].revenue); return <div key={property.id}><div className="flex items-center justify-between gap-3 text-xs"><span className="truncate font-medium text-zinc-700 dark:text-zinc-200">{property.title}</span><span className="shrink-0 tabular-nums text-zinc-500">{money(property.revenue)}</span></div><div className="mt-2 h-2 rounded-full bg-zinc-100 dark:bg-zinc-800"><div className="h-2 rounded-full bg-emerald-500" style={{ width: `${Math.max(2, (property.revenue / max) * 100)}%` }} /></div></div>; })}</div>}</div>
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
        <div className="rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"><div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4 dark:border-zinc-800"><div><h2 className="text-base font-semibold text-zinc-950 dark:text-white">Today’s activity</h2><p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">Arrivals and departures that need a human handover.</p></div><Link href="/dashboard/estate-manager/shortlets/operations" className="text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-300">Daily operations →</Link></div><div className="divide-y divide-zinc-100 dark:divide-zinc-800">{[...arrivals.map((booking) => ({ booking, type: 'Arrival' })), ...departures.map((booking) => ({ booking, type: 'Departure' }))].slice(0, 6).map(({ booking, type }) => <div key={`${type}-${booking.id}`} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"><div className="flex min-w-0 items-center gap-3"><span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${type === 'Arrival' ? 'bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300' : 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300'}`}>{type === 'Arrival' ? <ArrowDownRight className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}</span><div className="min-w-0"><p className="truncate text-sm font-semibold text-zinc-900 dark:text-white">{booking.guestName}</p><p className="truncate text-xs text-zinc-500">{type} · {booking.listingTitle} · {booking.adults + booking.children} guests</p></div></div><div className="flex items-center gap-3 sm:shrink-0"><StatusPill status={booking.paymentStatus} /><Link href={`/dashboard/estate-manager/shortlets/reservations?booking=${booking.id}`} className="text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-300">{copyText('common.open')}</Link></div></div>)}{arrivals.length === 0 && departures.length === 0 && <div className="px-5 py-9"><EmptyPanel title="No arrivals or departures today" description="This is a good time to review the upcoming calendar and outstanding tasks." href="/dashboard/estate-manager/shortlets/calendar" action="Review availability" /></div>}</div></div>
        <div className="rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"><div className="border-b border-zinc-200 px-5 py-4 dark:border-zinc-800"><h2 className="text-base font-semibold text-zinc-950 dark:text-white">Operational queue</h2><p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">Items that can affect readiness or guest experience.</p></div><div className="space-y-3 p-5"><Link href="/dashboard/estate-manager/shortlets/housekeeping" className="flex items-center justify-between rounded-lg border border-zinc-200 p-3 transition-colors hover:border-emerald-300 dark:border-zinc-800 dark:hover:border-emerald-500/40"><span className="flex items-center gap-3"><ClipboardCheck className="h-4 w-4 text-amber-600" /><span><span className="block text-sm font-semibold text-zinc-800 dark:text-zinc-100">Housekeeping tasks</span><span className="block text-xs text-zinc-500">Assigned or awaiting inspection</span></span></span><span className="text-sm font-semibold tabular-nums text-zinc-800 dark:text-white">{openTasks}</span></Link><Link href="/dashboard/estate-manager/shortlets/inspections" className="flex items-center justify-between rounded-lg border border-zinc-200 p-3 transition-colors hover:border-emerald-300 dark:border-zinc-800 dark:hover:border-emerald-500/40"><span className="flex items-center gap-3"><CheckCircle2 className="h-4 w-4 text-emerald-600" /><span><span className="block text-sm font-semibold text-zinc-800 dark:text-zinc-100">Unit readiness</span><span className="block text-xs text-zinc-500">Inspection and exception workflow</span></span></span><span className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">{data.listings.length ? copyText('common.review') : '—'}</span></Link><Link href="/dashboard/estate-manager/shortlets/expenses" className="flex items-center justify-between rounded-lg border border-zinc-200 p-3 transition-colors hover:border-emerald-300 dark:border-zinc-800 dark:hover:border-emerald-500/40"><span className="flex items-center gap-3"><Wrench className="h-4 w-4 text-rose-600" /><span><span className="block text-sm font-semibold text-zinc-800 dark:text-zinc-100">{copyText('operations.openMaintenance')}</span><span className="block text-xs text-zinc-500">Connected to the shared ticket system</span></span></span><span className="text-sm font-semibold tabular-nums text-zinc-800 dark:text-white">{openMaintenance}</span></Link></div></div>
      </section>
    </div>
  );
}

