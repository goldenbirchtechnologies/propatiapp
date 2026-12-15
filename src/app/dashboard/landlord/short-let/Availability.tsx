'use client';

import { useTranslations, useLocale } from 'next-intl';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { Empty, Panel, s } from '../_portfolio/Workspace';
import ui from '../_workspace.module.css';
import type { BookingRow, Listing } from './ShortLetClient';

export type Slot = { listingId: string; date: string; status: string; reason: string | null };

export default function Availability({
  bookings,
  listings,
  slots,
  today,
}: {
  bookings: BookingRow[];
  listings: Listing[];
  slots: Slot[];
  today: string;
}) {
  const copyText = useTranslations();
  const regionTag = useLocale() + '-NG';

  const router = useRouter();
  const [listing, setListing] = useState(listings[0]?.id ?? '');
  const [selected, select] = useState(today);
  const [saving, setSaving] = useState(false);
  const [pending, startRefresh] = useTransition();
  const [notice, setNotice] = useState('');
  const busy = saving || pending;
  if (!listings.length)
    return (
      <section className={s.panel}>
        <Empty
          icon={CalendarDays}
          title="No short-lets yet"
          detail="Your calendar will appear once you have a short-let listing."
          action={
            <Link href="/dashboard/landlord/properties/new" className={s.btn}>
              {copyText('common.addProperty')}
            </Link>
          }
        />
      </section>
    );
  const [year, month] = selected.split('-').map(Number);
  const monthStart = (offset: number) => new Date(Date.UTC(year, month - 1 + offset, 1));
  const start = monthStart(0);
  const offset = (start.getUTCDay() + 6) % 7;
  const length = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const stays = bookings.filter((b) => b.listingId === listing && b.status !== 'cancelled');
  const overrides = new Map(
    slots.filter((slot) => slot.listingId === listing).map((slot) => [slot.date, slot]),
  );
  const stay = (day: string) => stays.find((b) => b.checkIn <= day && b.checkOut > day);
  const state = (day: string) =>
    stay(day) ? 'booked' : (overrides.get(day)?.status ?? 'available');
  const current = state(selected);
  const booking = stay(selected);
  const go = (day: string) => {
    select(day);
    setNotice('');
  };
  const shift = (n: number) => go(monthStart(n).toISOString().slice(0, 10));
  async function update() {
    setSaving(true);
    setNotice('');
    const block = current === 'available';
    try {
      const response = await fetch('/api/listings/' + encodeURIComponent(listing) + '/calendar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          startDate: selected,
          endDate: selected,
          status: block ? 'blocked' : 'available',
          reason: block ? 'Owner block' : '',
        }),
      });
      const json = await response.json();
      if (!response.ok || !json.slots?.length)
        throw new Error(json.error || 'Could not save this night.');
      setNotice(block ? 'Night blocked.' : 'Night reopened.');
      startRefresh(() => router.refresh());
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Could not update availability.');
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className={ui.calendarLayout}>
      <div className={s.panel}>
        <div className={s.panelHead}>
          <h2>
            {start.toLocaleDateString(regionTag, { month: 'long', year: 'numeric', timeZone: 'UTC' })}
          </h2>
          <div className={s.actions}>
            <button
              className={s.iconBtn}
              disabled={busy}
              aria-label={copyText('workspace.previousMonth')}
              onClick={() => shift(-1)}
            >
              <ChevronLeft size={17} />
            </button>
            <button className={s.btn} disabled={busy} onClick={() => go(today)}>
              {copyText('common.today')}
            </button>
            <button
              className={s.iconBtn}
              disabled={busy}
              aria-label={copyText('workspace.nextMonth')}
              onClick={() => shift(1)}
            >
              <ChevronRight size={17} />
            </button>
          </div>
        </div>
        <label className={s.select}>
          <select
            aria-label="Short-let property"
            disabled={busy}
            value={listing}
            onChange={(e) => {
              setListing(e.target.value);
              setNotice('');
            }}
          >
            {listings.map((l) => (
              <option key={l.id} value={l.id}>
                {l.title}
              </option>
            ))}
          </select>
          <ChevronDown size={16} />
        </label>
        <div className={ui.month}>
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
            <span key={d}>{d}</span>
          ))}
          {Array.from({ length }, (_, i) => {
            const day = selected.slice(0, 8) + String(i + 1).padStart(2, '0');
            return (
              <button
                key={day}
                disabled={busy}
                style={i === 0 ? { gridColumnStart: offset + 1 } : undefined}
                aria-label={day + ' ' + state(day)}
                aria-pressed={selected === day}
                aria-current={day === today ? 'date' : undefined}
                data-state={state(day)}
                onClick={() => go(day)}
              >
                {i + 1}
              </button>
            );
          })}
        </div>
        <div className={ui.legend}>
          {['Available', 'Booked', 'Blocked'].map((text) => (
            <span key={text}>
              <i data-state={text.toLowerCase()} />
              {text}
            </span>
          ))}
        </div>
      </div>
      <Panel
        title={new Date(selected + 'T12:00:00Z').toLocaleDateString(regionTag, {
          weekday: 'short',
          day: 'numeric',
          month: 'long',
          year: 'numeric',
          timeZone: 'UTC',
        })}
        icon={CalendarDays}
      >
        <strong className="capitalize">{current}</strong>
        {booking ? (
          <>
            <p className="mt-3">{booking.guestName}</p>
            <small>
              {booking.checkIn} – {booking.checkOut} · {booking.status}
            </small>
            <Link className={s.link + ' mt-4'} href="/dashboard/landlord/short-let/reservations">
              View reservations <ChevronRight size={15} />
            </Link>
          </>
        ) : (
          <>
            <small>
              {overrides.get(selected)?.reason ||
                (current === 'available'
                  ? 'No reservation or block for this night.'
                  : 'This night is unavailable.')}
            </small>
            {selected >= today && ['blocked', 'available'].includes(current) && (
              <button disabled={busy} onClick={update} className={s.primary + ' mt-5'}>
                {busy ? copyText('common.saving') : current === 'available' ? 'Block night' : 'Reopen night'}
              </button>
            )}
          </>
        )}
        <p className="mt-2 text-sm" role="status">
          {notice}
        </p>
      </Panel>
    </div>
  );
}
