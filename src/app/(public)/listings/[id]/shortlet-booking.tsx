'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { CalendarDays, ChevronDown, Minus, Plus } from 'lucide-react';
import { money } from '@/components/properties/marketplace';
import styles from './shortlet-detail.module.css';

export type StayQuote = { nights: number; totalPrice: number; basePrice: number };

export interface StaySelection {
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  capacity: number;
  onDates: (start: string, end: string) => void;
  onAdults: (count: number) => void;
  onChildren: (count: number) => void;
}

type BookingProps = {
  selection: StaySelection;
  price: number;
  quote: StayQuote | null;
  loading: boolean;
  error: string;
  onBook: () => void;
};

function Stepper({
  label,
  value,
  min,
  max,
  change,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  change: (value: number) => void;
}) {
  return (
    <div className={styles.stepper}>
      <span>{label}</span>
      <button
        type="button"
        aria-label={'− ' + label}
        disabled={value <= min}
        onClick={() => change(value - 1)}
      >
        <Minus size={16} />
      </button>
      <output aria-label={label}>{value}</output>
      <button
        type="button"
        aria-label={'+ ' + label}
        disabled={value >= max}
        onClick={() => change(value + 1)}
      >
        <Plus size={16} />
      </button>
    </div>
  );
}

export function GuestControls({ selection }: { selection: StaySelection }) {
  const t = useTranslations();
  const { adults, children, capacity, onAdults, onChildren } = selection;
  return (
    <div className={styles.counters}>
      <Stepper
        label={t('stayDetail.adults')}
        value={adults}
        min={1}
        max={capacity - children}
        change={onAdults}
      />
      <Stepper
        label={t('operations.children')}
        value={children}
        min={0}
        max={capacity - adults}
        change={onChildren}
      />
    </div>
  );
}

export function ShortletBooking({ selection, price, quote, loading, error, onBook }: BookingProps) {
  const t = useTranslations();
  const action = useRef<HTMLDivElement>(null);
  const [actionVisible, setActionVisible] = useState(false);
  useEffect(() => {
    // The fixed header and mobile bar occupy the edges of the viewport.
    const observer = new IntersectionObserver(([entry]) => setActionVisible(entry.isIntersecting), {
      rootMargin: '-72px 0px -88px',
      threshold: 0.5,
    });
    observer.observe(action.current!);
    return () => observer.disconnect();
  }, []);
  const { checkIn, checkOut, adults, children, onDates } = selection;
  const today = new Date().toISOString().slice(0, 10);
  const nights = quote ? t('common.nightsCount', { count: quote.nights }) : '';
  const guests = t('shortlet.guestCount', { count: adults + children });
  const canBook = !!quote && !loading && !error;
  const rate = (
    <span className={styles.rate}>
      <strong>{money(price)}</strong> {t('stayDetail.night')}
    </span>
  );
  const book = (
    <button type="button" className={styles.primary} onClick={onBook}>
      {t('discovery.continueToBooking')}
    </button>
  );

  return (
    <aside
      id="booking"
      className={styles.booking}
      aria-label={t('propertyTools.reservationRequest')}
    >
      <div className={styles.card}>
        {rate}
        <div className={styles.fields}>
          <div className={styles.dates}>
            <label>
              <span>{t('common.checkIn')}</span>
              <input
                type="date"
                min={today}
                value={checkIn}
                onChange={(event) => {
                  const start = event.target.value;
                  onDates(start, start && start < checkOut ? checkOut : '');
                }}
              />
            </label>
            <label>
              <span>{t('common.checkOut')}</span>
              <input
                type="date"
                min={checkIn || today}
                value={checkOut}
                onChange={(event) => onDates(checkIn, event.target.value)}
              />
            </label>
          </div>
          <details>
            <summary>
              <span>{t('navigation.guests')}</span>
              {guests}
              <ChevronDown size={19} aria-hidden />
            </summary>
            <GuestControls selection={selection} />
          </details>
        </div>
        <div ref={action}>
          {canBook ? (
            book
          ) : loading ? (
            <button disabled type="button" className={styles.primary}>
              {t('discovery.checking')}
            </button>
          ) : (
            <a className={styles.primary} href="#stay-calendar">
              <CalendarDays size={18} aria-hidden />
              {t('discovery.checkAvailability')}
            </a>
          )}
        </div>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <div role="status">
          {canBook && (
            <div className={styles.total}>
              <span>
                {t('discovery.estimatedTotal')} · {nights}
              </span>
              <strong>{money(quote.totalPrice)}</strong>
            </div>
          )}
        </div>
        <p className={styles.hint}>
          {t('propertyTools.yourRequestIsValidatedAgainstCurrentAvailabilityBeforeIt')}
        </p>
      </div>
      {!actionVisible && (
        <div className={styles.mobileBar}>
          <a href="#booking">
            {canBook ? (
              <>
                <strong>{money(quote.totalPrice)}</strong>
                <span>
                  {nights} · {guests}
                </span>
              </>
            ) : (
              rate
            )}
          </a>
          {canBook ? (
            book
          ) : (
            <a className={styles.primary} href="#booking">
              {t('discovery.checkAvailability')}
            </a>
          )}
        </div>
      )}
    </aside>
  );
}
