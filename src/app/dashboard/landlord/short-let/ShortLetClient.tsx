'use client';

import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Banknote,
  CalendarDays,
  CalendarCheck,
  ChevronDown,
  CircleDollarSign,
  Clock3,
  Download,
  House,
  MessageSquare,
  RefreshCw,
  Users,
  Wallet,
} from 'lucide-react';
import { Empty, PageHead, Panel, SearchBox, Stats, Status, s } from '../_portfolio/Workspace';
import Availability, { type Slot } from './Availability';
import ui from '../_workspace.module.css';

export type BookingRow = {
  id: string;
  status: string;
  paymentStatus: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  totalPrice: number;
  ownerAmount: number | null;
  transactionStatus: string | null;
  guestName: string;
  guestPhone?: string | null;
  guestEmail?: string | null;
  guestId: string;
  specialRequests?: string | null;
  listingId: string;
  listingTitle: string;
  listingAddress?: string | null;
};
export type Listing = { id: string; title: string };
const root = '/dashboard/landlord/short-let';
const earningsPath = '/dashboard/landlord/earnings/short-let';
const pages = {
  overview: ['Short-let overview', 'Track requests, arrivals and payments across your short-lets.'],
  reservations: [
    'Reservations',
    'Review guest requests and manage stays from arrival to checkout.',
  ],
  guests: ['Guests', 'Find contact details and booking history for each guest.'],
  calendar: ['Availability', 'Choose a property to review stays and block or reopen nights.'],
  earnings: ['Payments & earnings', 'Compare guest payments with the amounts released to you.'],
};
export type ShortLetView = keyof typeof pages;
const money = (n: number) => '₦' + n.toLocaleString('en-NG', { maximumFractionDigits: 2 });
const date = (iso: string) =>
  new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
const paid = (row: BookingRow) =>
  row.paymentStatus === 'paid' &&
  row.status !== 'cancelled' &&
  row.transactionStatus !== 'refunded';
const sum = (rows: BookingRow[]) => rows.reduce((n, b) => n + b.totalPrice, 0);
function exportRows(rows: BookingRow[]) {
  const data = [
    [
      'Reference',
      'Guest',
      'Property',
      'Check-in',
      'Check-out',
      'Nights',
      'Total (NGN)',
      'Status',
      'Payment',
      'Transaction',
      'Owner amount (NGN)',
    ],
    ...rows.map((b) => [
      b.id,
      b.guestName,
      b.listingTitle,
      b.checkIn,
      b.checkOut,
      b.nights,
      b.totalPrice,
      b.status,
      b.paymentStatus,
      b.transactionStatus ?? '',
      b.ownerAmount ?? '',
    ]),
  ];
  const csv = data
    .map((row) =>
      row
        .map((value) => {
          const cell = String(value).replace(/"/g, '""');
          return '"' + (/^[\s]*[=+@-]/.test(cell) ? "'" : '') + cell + '"';
        })
        .join(','),
    )
    .join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'short-let-bookings.csv';
  a.click();
  URL.revokeObjectURL(url);
}

export default function ShortLetClient({
  view,
  bookings,
  listings,
  today,
  slots,
}: {
  view: ShortLetView;
  bookings: BookingRow[];
  listings: Listing[];
  today: string;
  slots: Slot[];
}) {
  const copyText = useTranslations();

  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [query, setQuery] = useState('');
  const [listing, setListing] = useState('');
  const [status, setStatus] = useState('');
  const overview = view === 'overview',
    earnings = view === 'earnings',
    guests = view === 'guests';
  const scoped = bookings.filter((b) => !listing || b.listingId === listing);
  const active = (b: BookingRow) =>
    b.status === 'checked_in' ||
    (b.status === 'confirmed' && b.checkIn <= today && b.checkOut > today);
  const upcoming = (b: BookingRow) => b.status === 'confirmed' && b.checkIn >= today;
  const filtered = scoped
    .filter((b) => {
      if (status === 'active') return active(b);
      if (status === 'upcoming') return upcoming(b);
      return !status || (earnings ? b.paymentStatus : b.status) === status;
    })
    .filter((b) =>
      [b.id, b.guestName, b.guestEmail, b.guestPhone, b.listingTitle]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
    );
  const revenue = sum(scoped.filter(paid));
  const released = scoped.filter((b) => b.transactionStatus === 'released' && paid(b));
  const pending = scoped.filter((b) => b.status === 'pending');
  const arrivals = scoped.filter(upcoming).sort((a, b) => a.checkIn.localeCompare(b.checkIn));
  const guestMap = new Map<string, BookingRow[]>();
  for (const booking of filtered) {
    const rows = guestMap.get(booking.guestId) ?? [];
    rows.push(booking);
    guestMap.set(booking.guestId, rows);
  }
  const clear = () => {
    setQuery('');
    setListing('');
    setStatus('');
  };
  const noResults = query || listing || status;
  const empty = (
    <Empty
      icon={guests ? Users : CalendarDays}
      title={
        noResults
          ? 'No matches found'
          : guests
            ? 'No guests yet'
            : earnings
              ? copyText('dashboard.noPaymentsYet')
              : copyText('workflow.emptyReservations')
      }
      detail={
        noResults
          ? 'Try another search or clear the filters.'
          : listings.length
            ? 'Guest bookings will appear here as they come in.'
            : 'Add a short-let listing to start receiving reservations.'
      }
      action={
        noResults ? (
          <button className={s.btn} onClick={clear}>
            {copyText('common.clearFilters')}
          </button>
        ) : (
          <Link
            className={s.link}
            href={
              listings.length
                ? '/dashboard/landlord/properties'
                : '/dashboard/landlord/properties/new'
            }
          >
            {listings.length ? copyText('operations.manageProperties') : copyText('common.addProperty')} <ArrowRight size={15} />
          </Link>
        )
      }
    />
  );
  const [title, description] = pages[view];
  return (
    <main className={s.workspace + ' ' + ui.shortLet}>
      <PageHead
        title={title}
        description={description}
        actions={
          <>
            {view !== 'calendar' && (
              <button
                className={s.iconBtn}
                disabled={refreshing}
                aria-label="Refresh bookings"
                title="Refresh bookings"
                onClick={() => startRefresh(() => router.refresh())}
              >
                <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} />
              </button>
            )}
            {!guests && view !== 'calendar' && (
              <button
                className={s.btn}
                disabled={!filtered.length}
                onClick={() => exportRows(filtered)}
              >
                <Download size={16} /> {copyText('common.exportCsv')}
              </button>
            )}
            {(overview || view === 'reservations') && (
              <Link className={s.primary} href={root + '/calendar'}>
                <CalendarDays size={16} /> Manage dates
              </Link>
            )}
            {earnings && (
              <Link className={s.btn} href="/dashboard/landlord/financials/withdrawals">
                <Wallet size={16} /> {copyText('navigation.withdrawals')}
              </Link>
            )}
          </>
        }
      />
      {view === 'calendar' ? (
        <Availability bookings={bookings} listings={listings} slots={slots} today={today} />
      ) : (
        <>
          {overview && (
            <Stats
              items={[
                {
                  title: 'Reservations',
                  icon: CalendarCheck,
                  value: bookings.length,
                  note:
                    listings.length +
                    ' short-let ' +
                    (listings.length === 1 ? 'property' : 'properties'),
                  href: root + '/reservations',
                },
                {
                  title: 'Awaiting review',
                  icon: Clock3,
                  value: pending.length,
                  note: 'Booking requests',
                  href: root + '/reservations',
                },
                {
                  title: 'In stay',
                  icon: House,
                  value: scoped.filter(active).length,
                  note: 'Today',
                  href: root + '/calendar',
                },
                {
                  title: 'Paid bookings',
                  icon: Wallet,
                  value: <span className={s.statMoney}>{money(revenue)}</span>,
                  note: 'Gross payments',
                  href: earningsPath,
                },
              ]}
            />
          )}
          {earnings && (
            <Stats
              items={[
                {
                  title: 'Paid bookings',
                  icon: Wallet,
                  value: <span className={s.statMoney}>{money(revenue)}</span>,
                  note: 'Before deductions',
                },
                {
                  title: 'Released to you',
                  icon: Banknote,
                  value: (
                    <span className={s.statMoney}>
                      {released.some((b) => b.ownerAmount === null)
                        ? '—'
                        : money(released.reduce((n, b) => n + (b.ownerAmount ?? 0), 0))}
                    </span>
                  ),
                  note: 'Recorded payouts',
                },
                {
                  title: 'Pending',
                  icon: Clock3,
                  value: (
                    <span className={s.statMoney}>
                      {money(
                        sum(
                          scoped.filter(
                            (b) => b.paymentStatus === 'pending' && b.status !== 'cancelled',
                          ),
                        ),
                      )}
                    </span>
                  ),
                  note: 'Unpaid bookings',
                },
                {
                  title: 'Refunded',
                  icon: CircleDollarSign,
                  value: scoped.filter(
                    (b) => b.paymentStatus === 'refunded' || b.transactionStatus === 'refunded',
                  ).length,
                  note: 'Reservations',
                },
              ]}
            />
          )}
          {overview ? (
            <div className={ui.columns}>
              <Panel
                title="Booking requests"
                icon={Clock3}
                action={
                  <Link className={s.link} href={root + '/reservations'}>
                    All reservations <ArrowRight size={15} />
                  </Link>
                }
              >
                {pending.length ? (
                  pending.slice(0, 5).map((b) => <Booking key={b.id} row={b} />)
                ) : bookings.length ? (
                  <Empty title={copyText('operations.allCaughtUp')} detail="No guest requests need your review." />
                ) : (
                  empty
                )}
              </Panel>
              <Panel
                title="Next arrivals"
                icon={CalendarDays}
                action={
                  <Link className={s.link} href={root + '/calendar'}>
                    {copyText('navigation.calendar')} <ArrowRight size={15} />
                  </Link>
                }
              >
                {arrivals.length ? (
                  arrivals.slice(0, 5).map((b) => (
                    <div key={b.id} className={s.row}>
                      <div className={ui.date}>{date(b.checkIn).slice(0, -5)}</div>
                      <div className={s.grow}>
                        <strong>{b.guestName}</strong>
                        <small>{b.listingTitle}</small>
                      </div>
                      <small>
                        {b.nights} {b.nights === 1 ? 'night' : 'nights'}
                      </small>
                    </div>
                  ))
                ) : (
                  <Empty
                    icon={CalendarDays}
                    title="No upcoming arrivals"
                    detail="Confirmed check-ins will appear here in date order."
                  />
                )}
              </Panel>
            </div>
          ) : (
            <section className={s.panel}>
              <div className={ui.toolbar}>
                <SearchBox
                  query={query}
                  setQuery={setQuery}
                  placeholder={
                    guests ? 'Search guests' : earnings ? copyText('operations.searchPayments') : copyText('operations.searchReservations')
                  }
                />
                <label className={s.select}>
                  <select
                    aria-label={copyText('common.property')}
                    value={listing}
                    onChange={(e) => setListing(e.target.value)}
                  >
                    <option value="">{copyText('navigation.allProperties')}</option>
                    {listings.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.title}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={16} />
                </label>
                {!guests && (
                  <label className={s.select}>
                    <select
                      aria-label={earnings ? copyText('common.paymentStatus') : copyText('workflow.reservation')}
                      value={status}
                      onChange={(e) => setStatus(e.target.value)}
                    >
                      <option value="">{copyText('common.allStatuses')}</option>
                      {(earnings
                        ? ['pending', 'paid', 'failed', 'refunded']
                        : ['pending', 'confirmed', 'upcoming', 'active', 'completed', 'cancelled']
                      ).map((k) => (
                        <option key={k} value={k}>
                          {k[0].toUpperCase() + k.slice(1)}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={16} />
                  </label>
                )}
              </div>
              <div className={ui.result} aria-live="polite">
                {guests ? copyText('navigation.guests') : earnings ? copyText('navigation.paymentRecords') : copyText('navigation.reservations')} ·{' '}
                {guests ? guestMap.size : filtered.length}
              </div>
              {!filtered.length
                ? empty
                : guests
                  ? Array.from(guestMap, ([id, rows]) => {
                      const b = rows[0];
                      return (
                        <details className={ui.entry} key={id}>
                          <summary>
                            <span className={ui.initial}>{b.guestName.charAt(0)}</span>
                            <div className={s.grow}>
                              <strong>{b.guestName}</strong>
                              <small>{b.guestEmail || b.guestPhone || 'No contact details'}</small>
                            </div>
                            <div className={s.grow}>
                              {b.listingTitle}
                              <small>{date(b.checkIn)}</small>
                            </div>
                            <span>
                              {rows.length} {rows.length === 1 ? 'booking' : 'bookings'}
                            </span>
                            <ChevronDown size={16} />
                          </summary>
                          {rows.map((row) => (
                            <Booking key={row.id} row={row} />
                          ))}
                        </details>
                      );
                    })
                  : filtered.map((row) => <Booking key={row.id} row={row} earnings={earnings} />)}
            </section>
          )}
        </>
      )}
    </main>
  );
}

function Booking({ row: b, earnings = false }: { row: BookingRow; earnings?: boolean }) {
  const copyText = useTranslations();

  const router = useRouter();
  const [busy, startRefresh] = useTransition();
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState('');
  async function act(status: string) {
    setSaving(true);
    setError('');
    const message = status === 'message';
    try {
      const res = await fetch(
        '/api/bookings/' + encodeURIComponent(b.id) + (message ? '/conversation' : ''),
        message
          ? { method: 'POST' }
          : {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ status }),
            },
      );
      const json = await res.json();
      if (!res.ok || !(message ? json.data?.id : json.booking))
        throw new Error(json.error || 'Could not update this reservation.');
      if (message)
        router.push(
          '/dashboard/landlord/messages?conversationId=' + encodeURIComponent(json.data.id),
        );
      else {
        setConfirm(false);
        startRefresh(() => router.refresh());
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Try again.');
    } finally {
      setSaving(false);
    }
  }
  const state = earnings ? b.paymentStatus : b.status;
  const canCancel = ['pending', 'confirmed', 'checked_in'].includes(b.status);
  return (
    <details className={ui.entry}>
      <summary>
        <div className={s.grow}>
          <strong>{b.guestName}</strong>
          <small>{b.listingTitle}</small>
        </div>
        <div className={s.grow}>
          {date(b.checkIn)} – {date(b.checkOut)}
          <small>
            {b.nights} {b.nights === 1 ? 'night' : 'nights'}
          </small>
        </div>
        <div>
          <strong>{money(b.totalPrice)}</strong>
          <small>
            {earnings ? copyText('workflow.stay') : copyText('common.payment')} ·{' '}
            {earnings ? b.status.replaceAll('_', ' ') : b.paymentStatus}
          </small>
        </div>
        <Status
          value={['confirmed', 'paid', 'checked_in'].includes(state) ? 'active' : state}
          text={state.charAt(0).toUpperCase() + state.slice(1).replaceAll('_', ' ')}
        />
        <ChevronDown size={16} />
      </summary>
      <div className={ui.detail}>
        <div className={s.grow}>
          <strong>{b.listingAddress || b.listingTitle}</strong>
          <small>{b.id}</small>
          {earnings ? (
            <p>
              Owner amount · {b.ownerAmount == null ? copyText('common.unavailable') : money(b.ownerAmount)} ·{' '}
              {b.transactionStatus?.replaceAll('_', ' ') || 'No linked transaction'}
            </p>
          ) : (
            <>
              <p>{[b.guestEmail, b.guestPhone].filter(Boolean).join(' · ')}</p>
              {b.specialRequests && <p>{b.specialRequests}</p>}
            </>
          )}
        </div>
        {!earnings && (
          <fieldset disabled={busy || saving} className={s.actions}>
            <button className={s.btn} onClick={() => act('message')}>
              <MessageSquare size={15} /> {copyText('dashboard.message')}
            </button>
            {canCancel &&
              (confirm ? (
                <>
                  <button className={s.btn} onClick={() => setConfirm(false)}>
                    Keep booking
                  </button>
                  <button className={s.remove} onClick={() => act('cancelled')}>
                    {b.status === 'pending' ? 'Confirm decline' : 'Confirm cancellation'}
                  </button>
                </>
              ) : (
                <>
                  <button className={s.danger} onClick={() => setConfirm(true)}>
                    {b.status === 'pending' ? copyText('public.decline') : 'Cancel booking'}
                  </button>
                  {b.status === 'pending' ? (
                    <button className={s.primary} onClick={() => act('confirmed')}>
                      {copyText('common.approve')}
                    </button>
                  ) : (
                    <button className={s.btn} onClick={() => act('completed')}>
                      {copyText('operations.markCompleted')}
                    </button>
                  )}
                </>
              ))}
          </fieldset>
        )}
        {error && (
          <p role="alert" className="w-full text-destructive">
            {error}
          </p>
        )}
      </div>
    </details>
  );
}
