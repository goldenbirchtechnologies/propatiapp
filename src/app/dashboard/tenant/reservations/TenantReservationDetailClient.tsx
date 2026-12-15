'use client';

import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft, CalendarDays, Check, CheckCircle2, Clock3, MapPin,
  ReceiptText, WalletCards, XCircle,
} from 'lucide-react';
import CancellationDialog from './CancellationDialog';
import ContactReservationButton from './ContactReservationButton';
import ReceiptDownloadButton from './ReceiptDownloadButton';

type TimelineEvent = { id: string; title: string; detail?: string; at: string; tone: 'neutral' | 'success' | 'warning' | 'error' };

export type ReservationDetails = {
  id: string;
  status: string;
  paymentStatus: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  adults: number;
  children: number;
  totalPrice: number;
  specialRequests: string | null;
  createdAt: string;
  updatedAt: string;
  cancelledAt: string | null;
  cancellationReason: string | null;
  cancellationNote: string | null;
  transactionId: string | null;
  guest: { name: string | null; email: string | null; phone: string | null };
  listing: {
    id: string; title: string; address: string; area: string; city: string | null; state: string;
    images: { id: string; url: string; isCover: boolean }[];
    host: { id: string; name: string; avatarUrl: string | null; email: string | null; phone: string | null };
  };
  transaction: null | {
    id: string; reference: string | null; method: string; type: string; status: string;
    amount: number; currency: string; createdAt: string; updatedAt: string; paidAt: string | null;
  };
};

const money = (value: number, currency = 'NGN') => new Intl.NumberFormat('en-NG', { style: 'currency', currency, maximumFractionDigits: 0 }).format(value);
const dateLabel = (value: string) => new Date(`${value.slice(0, 10)}T12:00:00`).toLocaleDateString('en-NG', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Lagos' });
const dateTimeLabel = (value: string) => new Date(value).toLocaleString('en-NG', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Lagos' });
const statusName = (value: string) => value === 'checked_in' || value === 'ongoing' ? 'Ongoing' : value.charAt(0).toUpperCase() + value.slice(1).replaceAll('_', ' ');
const isPaid = (status: string) => ['in_escrow', 'commission_held', 'released'].includes(status);
const canSelfCancel = (reservation: ReservationDetails) => reservation.status === 'pending' && reservation.paymentStatus === 'pending' && !reservation.transactionId;

function statusTone(value: string) {
  if (['confirmed', 'checked_in', 'ongoing', 'completed'].includes(value)) return 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300';
  if (value === 'pending') return 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300';
  if (value === 'cancelled') return 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300';
  return 'border-zinc-200 bg-zinc-100 text-zinc-700 dark:border-white/[0.08] dark:bg-zinc-800 dark:text-zinc-300';
}

function paymentTone(value: string) {
  if (value === 'paid' || (value === 'refunded')) return 'text-emerald-800 dark:text-emerald-300';
  if (value === 'failed') return 'text-rose-700 dark:text-rose-300';
  return 'text-amber-800 dark:text-amber-300';
}

function buildTimeline(reservation: ReservationDetails): TimelineEvent[] {
  const events: TimelineEvent[] = [{ id: 'requested', title: 'Booking requested', detail: 'Your reservation request was created.', at: reservation.createdAt, tone: 'neutral' }];
  const payment = reservation.transaction;
  if (payment) {
    events.push({ id: 'payment-created', title: 'Payment record created', detail: payment.reference ? `Reference ${payment.reference}` : 'Transaction reference was not recorded.', at: payment.createdAt, tone: 'neutral' });
    if (payment.paidAt && isPaid(payment.status)) events.push({ id: 'payment-received', title: 'Payment received', detail: `${money(payment.amount, payment.currency)} · ${payment.method}`, at: payment.paidAt, tone: 'success' });
    if (payment.status === 'failed') events.push({ id: 'payment-failed', title: 'Payment failed', detail: 'The linked transaction is marked failed.', at: payment.updatedAt, tone: 'error' });
    if (payment.status === 'refunded') events.push({ id: 'payment-refunded', title: 'Refund recorded', detail: 'The linked transaction is marked refunded.', at: payment.updatedAt, tone: 'success' });
  }
  if (reservation.updatedAt > reservation.createdAt && reservation.updatedAt !== reservation.cancelledAt) events.push({ id: 'updated', title: 'Reservation updated', detail: 'The booking record was updated.', at: reservation.updatedAt, tone: 'neutral' });
  if (reservation.cancelledAt) events.push({ id: 'cancelled', title: 'Reservation cancelled', detail: [reservation.cancellationReason ? `Reason: ${reservation.cancellationReason.replaceAll('_', ' ')}` : null, reservation.cancellationNote].filter(Boolean).join(' · ') || undefined, at: reservation.cancelledAt, tone: 'error' });
  events.sort((a, b) => a.at.localeCompare(b.at));
  return events;
}

export default function TenantReservationDetailClient({ reservation }: { reservation: ReservationDetails }) {
  const copyText = useTranslations();

  const router = useRouter();
  const [notice, setNotice] = useState<string | null>(null);
  const paidAmount = reservation.transaction && isPaid(reservation.transaction.status) ? reservation.transaction.amount : 0;
  const balance = reservation.paymentStatus === 'refunded' ? 0 : Math.max(0, reservation.totalPrice - paidAmount);
  const address = [reservation.listing.address, reservation.listing.area, reservation.listing.city, reservation.listing.state].filter(Boolean).join(', ');
  const guestInformationPresent = Boolean(reservation.guest.name || reservation.guest.email || reservation.guest.phone);
  const confirmed = ['confirmed', 'checked_in', 'completed'].includes(reservation.status);
  const paid = reservation.paymentStatus === 'paid' || Boolean(reservation.transaction && isPaid(reservation.transaction.status));
  const events = buildTimeline(reservation);

  function cancellationSucceeded() {
    setNotice('Reservation cancelled.');
    router.refresh();
  }

  return <main className="mx-auto w-full max-w-[1320px]">
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <Link href="/dashboard/tenant/reservations" className="inline-flex items-center gap-2 text-sm font-medium text-zinc-600 hover:text-zinc-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:text-zinc-400 dark:hover:text-white"><ArrowLeft className="h-4 w-4" />Back to reservations</Link>
      <span className={`inline-flex items-center rounded-md border px-2.5 py-1 text-xs font-semibold ${statusTone(reservation.status)}`}>{statusName(reservation.status)}</span>
    </div>
    {notice && <div role="status" className="mb-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-200"><Check className="h-4 w-4" />{notice}</div>}

    <section className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0 space-y-5">
        <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-white/[0.08] dark:bg-zinc-900">
          <div className="grid gap-0 md:grid-cols-[minmax(0,1.2fr)_minmax(16rem,0.8fr)]">
            <div className="grid min-h-56 grid-cols-2 grid-rows-2 gap-1 bg-zinc-100 dark:bg-zinc-800">
              {reservation.listing.images.length ? reservation.listing.images.slice(0, 4).map((image, index) => <div key={image.id} className={`relative min-h-28 overflow-hidden ${index === 0 ? 'row-span-2' : ''}`}><img src={image.url} alt={`${reservation.listing.title} property view ${index + 1}`} loading={index === 0 ? 'eager' : 'lazy'} className="h-full w-full object-cover" /></div>) : <div className="col-span-2 row-span-2 grid place-items-center text-zinc-400"><CalendarDays className="h-10 w-10" /><span className="sr-only">No property photos available</span></div>}
            </div>
            <div className="flex flex-col justify-between p-5 sm:p-6">
              <div><p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">Reservation overview</p><h1 className="mt-1 text-xl font-semibold tracking-tight text-zinc-950 dark:text-white">{reservation.listing.title}</h1><p className="mt-2 flex items-start gap-1.5 text-sm leading-5 text-zinc-600 dark:text-zinc-400"><MapPin className="mt-0.5 h-4 w-4 shrink-0" />{address}</p><p className="mt-4 break-all text-xs text-zinc-500 dark:text-zinc-500">Booking reference · {reservation.id}</p></div>
              <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-zinc-100 pt-4 text-sm dark:border-white/[0.06]"><div><dt className="text-xs text-zinc-500">Booked</dt><dd className="mt-1 font-medium text-zinc-900 dark:text-zinc-100">{dateLabel(reservation.createdAt)}</dd></div><div><dt className="text-xs text-zinc-500">{copyText('common.lastUpdated')}</dt><dd className="mt-1 font-medium text-zinc-900 dark:text-zinc-100">{dateLabel(reservation.updatedAt)}</dd></div></dl>
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-white/[0.08] dark:bg-zinc-900 sm:p-6">
          <div className="flex items-center gap-2"><CalendarDays className="h-4 w-4 text-emerald-700 dark:text-emerald-400" /><h2 className="font-semibold text-zinc-950 dark:text-white">Stay details</h2></div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div><p className="text-xs text-zinc-500 dark:text-zinc-400">{copyText('common.checkIn')}</p><p className="mt-1 text-sm font-semibold text-zinc-900 dark:text-white">{dateLabel(reservation.checkIn)}</p><p className="mt-1 text-xs text-zinc-500">Time not recorded</p></div>
            <div><p className="text-xs text-zinc-500 dark:text-zinc-400">{copyText('common.checkOut')}</p><p className="mt-1 text-sm font-semibold text-zinc-900 dark:text-white">{dateLabel(reservation.checkOut)}</p><p className="mt-1 text-xs text-zinc-500">Time not recorded</p></div>
            <div><p className="text-xs text-zinc-500 dark:text-zinc-400">Length of stay</p><p className="mt-1 text-sm font-semibold text-zinc-900 dark:text-white">{reservation.nights} night{reservation.nights === 1 ? '' : 's'}</p></div>
            <div><p className="text-xs text-zinc-500 dark:text-zinc-400">{copyText('navigation.guests')}</p><p className="mt-1 text-sm font-semibold text-zinc-900 dark:text-white">{reservation.adults + reservation.children} guest{reservation.adults + reservation.children === 1 ? '' : 's'}</p><p className="mt-1 text-xs text-zinc-500">{reservation.adults} adult{reservation.adults === 1 ? '' : 's'}{reservation.children ? ` · ${reservation.children} child${reservation.children === 1 ? '' : 'ren'}` : ''}</p></div>
          </div>
          <div className="mt-5 grid gap-5 border-t border-zinc-100 pt-4 dark:border-white/[0.06] sm:grid-cols-2">
            <div><h3 className="text-sm font-medium text-zinc-900 dark:text-zinc-100">Guest information</h3><div className="mt-2 space-y-1 text-sm text-zinc-600 dark:text-zinc-400"><p>{reservation.guest.name || 'Name not recorded'}</p>{reservation.guest.email && <p className="break-all">{reservation.guest.email}</p>}{reservation.guest.phone && <p>{reservation.guest.phone}</p>}</div></div>
            <div><h3 className="text-sm font-medium text-zinc-900 dark:text-zinc-100">{copyText('operations.specialRequests')}</h3><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-zinc-600 dark:text-zinc-400">{reservation.specialRequests || 'No special requests were added to this booking.'}</p></div>
          </div>
        </section>

        <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-white/[0.08] dark:bg-zinc-900 sm:p-6">
          <div className="flex items-center gap-2"><WalletCards className="h-4 w-4 text-emerald-700 dark:text-emerald-400" /><h2 className="font-semibold text-zinc-950 dark:text-white">Payment breakdown</h2></div>
          <dl className="mt-4 divide-y divide-zinc-100 text-sm dark:divide-white/[0.06]">
            <div className="flex justify-between gap-4 py-3"><dt className="text-zinc-600 dark:text-zinc-400">Accommodation charges</dt><dd className="font-medium tabular-nums text-zinc-900 dark:text-white">{money(reservation.totalPrice)}</dd></div>
            <div className="flex justify-between gap-4 py-3"><dt className="text-zinc-600 dark:text-zinc-400">Total booking amount</dt><dd className="font-semibold tabular-nums text-zinc-950 dark:text-white">{money(reservation.totalPrice)}</dd></div>
            <div className="flex justify-between gap-4 py-3"><dt className="text-zinc-600 dark:text-zinc-400">Amount paid</dt><dd className="font-medium tabular-nums text-zinc-900 dark:text-white">{money(paidAmount)}</dd></div>
            {balance > 0 && !['cancelled', 'refunded'].includes(reservation.status) && <div className="flex justify-between gap-4 py-3"><dt className="text-zinc-600 dark:text-zinc-400">Outstanding balance</dt><dd className="font-semibold tabular-nums text-amber-800 dark:text-amber-300">{money(balance)}</dd></div>}
            <div className="flex justify-between gap-4 py-3"><dt className="text-zinc-600 dark:text-zinc-400">{copyText('common.paymentStatus')}</dt><dd className={`font-semibold ${paymentTone(reservation.paymentStatus)}`}>{statusName(reservation.paymentStatus)}</dd></div>
          </dl>
          <p className="mt-2 text-xs leading-5 text-zinc-500 dark:text-zinc-500">This booking stores the accommodation total. Separate service fees, discounts or taxes were not itemised in its record.</p>
        </section>

        <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-white/[0.08] dark:bg-zinc-900 sm:p-6">
          <div className="flex items-center justify-between gap-3"><div className="flex items-center gap-2"><ReceiptText className="h-4 w-4 text-emerald-700 dark:text-emerald-400" /><h2 className="font-semibold text-zinc-950 dark:text-white">{copyText('workspace.paymentHistory')}</h2></div>{reservation.paymentStatus === 'failed' && <Link href="/dashboard/tenant/payments" className="text-xs font-semibold text-emerald-800 hover:underline dark:text-emerald-300">View payments</Link>}</div>
          {reservation.transaction ? <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[580px] text-left text-sm"><thead><tr className="border-b border-zinc-100 text-xs text-zinc-500 dark:border-white/[0.06]"><th className="pb-2 pr-4 font-medium">{copyText('common.transaction')}</th><th className="pb-2 pr-4 font-medium">{copyText('workflow.method')}</th><th className="pb-2 pr-4 font-medium">{copyText('common.date')}</th><th className="pb-2 pr-4 font-medium">{copyText('common.amount')}</th><th className="pb-2 font-medium">{copyText('common.status')}</th></tr></thead><tbody><tr className="align-top"><td className="py-3 pr-4"><p className="break-all font-medium text-zinc-900 dark:text-white">{reservation.transaction.reference || 'Reference not recorded'}</p><p className="mt-1 text-xs text-zinc-500">{reservation.transaction.type.replaceAll('_', ' ')}</p></td><td className="py-3 pr-4 text-zinc-700 dark:text-zinc-300">{reservation.transaction.method}</td><td className="py-3 pr-4 text-zinc-700 dark:text-zinc-300">{dateTimeLabel(reservation.transaction.paidAt || reservation.transaction.createdAt)}</td><td className="py-3 pr-4 font-semibold tabular-nums text-zinc-900 dark:text-white">{money(reservation.transaction.amount, reservation.transaction.currency)}</td><td className="py-3"><span className={`inline-flex rounded-md px-2 py-1 text-xs font-semibold ${isPaid(reservation.transaction.status) ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300' : reservation.transaction.status === 'failed' ? 'bg-rose-50 text-rose-800 dark:bg-rose-500/10 dark:text-rose-300' : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'}`}>{statusName(reservation.transaction.status)}</span></td></tr></tbody></table>
            {isPaid(reservation.transaction.status) && <ReceiptDownloadButton transactionId={reservation.transaction.id} />}
          </div> : <p className="mt-4 rounded-lg bg-zinc-50 px-4 py-3 text-sm text-zinc-600 dark:bg-white/[0.03] dark:text-zinc-400">No payment transaction is linked to this reservation.</p>}
        </section>

        {reservation.status !== 'cancelled' && <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-white/[0.08] dark:bg-zinc-900 sm:p-6">
          <h2 className="font-semibold text-zinc-950 dark:text-white">Stay preparation</h2>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">Requirements recorded for this booking.</p>
          <ul className="mt-4 space-y-3">
            {[
              { label: 'Reservation confirmed', done: confirmed },
              { label: 'Payment completed', done: paid },
              { label: 'Guest information on file', done: guestInformationPresent },
            ].map((step) => <li key={step.label} className="flex items-center gap-3 text-sm"><span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${step.done ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'}`}>{step.done ? <CheckCircle2 className="h-4 w-4" /> : <Clock3 className="h-4 w-4" />}</span><span className={step.done ? 'text-zinc-800 dark:text-zinc-200' : 'text-zinc-600 dark:text-zinc-400'}>{step.label}</span><span className={`ml-auto text-xs font-medium ${step.done ? 'text-emerald-800 dark:text-emerald-300' : 'text-amber-800 dark:text-amber-300'}`}>{step.done ? copyText('common.complete') : copyText('workspace.outstanding')}</span></li>)}
          </ul>
          <p className="mt-4 text-xs text-zinc-500 dark:text-zinc-500">Check-in instructions are not stored on this reservation yet. Contact the host for arrival details.</p>
        </section>}

        <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-white/[0.08] dark:bg-zinc-900 sm:p-6">
          <div className="flex items-center gap-2"><Clock3 className="h-4 w-4 text-emerald-700 dark:text-emerald-400" /><h2 className="font-semibold text-zinc-950 dark:text-white">Reservation activity</h2></div>
          <ol className="mt-4 space-y-0">{events.map((event, index) => <li key={event.id} className="relative flex gap-3 pb-5 last:pb-0"><span className={`relative z-10 grid h-7 w-7 shrink-0 place-items-center rounded-full ${event.tone === 'success' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300' : event.tone === 'error' ? 'bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300' : event.tone === 'warning' ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300' : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300'}`}>{event.tone === 'success' ? <CheckCircle2 className="h-4 w-4" /> : event.tone === 'error' ? <XCircle className="h-4 w-4" /> : <Clock3 className="h-4 w-4" />}</span>{index < events.length - 1 && <span className="absolute bottom-0 left-3.5 top-7 w-px bg-zinc-200 dark:bg-zinc-700" />}<div className="min-w-0 flex-1"><div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1"><p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">{event.title}</p><time className="text-xs text-zinc-500 dark:text-zinc-500">{dateTimeLabel(event.at)}</time></div>{event.detail && <p className="mt-1 text-xs leading-5 text-zinc-600 dark:text-zinc-400">{event.detail}</p>}</div></li>)}</ol>
          <p className="mt-4 border-t border-zinc-100 pt-3 text-xs text-zinc-500 dark:border-white/[0.06] dark:text-zinc-500">A confirmation timestamp is not stored separately for this booking, so it is not shown as a timeline event.</p>
        </section>
      </div>

      <aside className="space-y-4">
        <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-white/[0.08] dark:bg-zinc-900">
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Total booking amount</p><p className="mt-1 text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">{money(reservation.totalPrice)}</p><p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{reservation.nights} night{reservation.nights === 1 ? '' : 's'} · {reservation.adults + reservation.children} guest{reservation.adults + reservation.children === 1 ? '' : 's'}</p>
          <div className="mt-4 border-t border-zinc-100 pt-4 dark:border-white/[0.06]"><p className="text-xs text-zinc-500 dark:text-zinc-400">{copyText('common.paymentStatus')}</p><p className={`mt-1 text-sm font-semibold ${paymentTone(reservation.paymentStatus)}`}>{statusName(reservation.paymentStatus)}</p>{balance > 0 && reservation.status !== 'cancelled' && <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">Balance due · <span className="font-semibold text-zinc-900 dark:text-white">{money(balance)}</span></p>}</div>
          <div className="mt-4 flex flex-col gap-2"><ContactReservationButton bookingId={reservation.id} listingTitle={reservation.listing.title} />{canSelfCancel(reservation) ? <CancellationDialog reservation={{ id: reservation.id, title: reservation.listing.title, checkIn: reservation.checkIn, checkOut: reservation.checkOut }} onCancelled={cancellationSucceeded} /> : reservation.status !== 'cancelled' && <p className="text-center text-xs leading-5 text-zinc-500 dark:text-zinc-400">Self-service cancellation is unavailable for this reservation. Contact the host for help.</p>}</div>
          {reservation.status === 'cancelled' && <div className="mt-4 rounded-md bg-zinc-50 px-3 py-2 text-xs text-zinc-600 dark:bg-white/[0.03] dark:text-zinc-400">This reservation was cancelled{reservation.cancelledAt ? ` on ${dateLabel(reservation.cancelledAt)}` : ''}. Payment status remains {statusName(reservation.paymentStatus).toLowerCase()} until the payment record changes.</div>}
        </section>

          <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-white/[0.08] dark:bg-zinc-900">
          <h2 className="text-sm font-semibold text-zinc-950 dark:text-white">Your host</h2><div className="mt-3 flex items-center gap-3">{reservation.listing.host.avatarUrl ? <img src={reservation.listing.host.avatarUrl} alt={reservation.listing.host.name} className="h-11 w-11 rounded-lg object-cover" /> : <div className="grid h-11 w-11 place-items-center rounded-lg bg-emerald-50 text-sm font-semibold text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">{reservation.listing.host.name.slice(0, 1).toUpperCase()}</div>}<div className="min-w-0"><p className="truncate text-sm font-medium text-zinc-900 dark:text-white">{reservation.listing.host.name}</p><p className="text-xs text-zinc-500 dark:text-zinc-400">Property host</p></div></div><div className="mt-3 space-y-1.5 text-sm">{reservation.listing.host.email && <a href={`mailto:${reservation.listing.host.email}`} className="block break-all text-emerald-800 hover:underline dark:text-emerald-300">{reservation.listing.host.email}</a>}{reservation.listing.host.phone && <a href={`tel:${reservation.listing.host.phone}`} className="block text-emerald-800 hover:underline dark:text-emerald-300">{reservation.listing.host.phone}</a>}</div><p className="mt-3 text-xs leading-5 text-zinc-500 dark:text-zinc-400">Host contact details appear here when provided on the host profile.</p>
        </section>
      </aside>
    </section>
  </main>;
}
