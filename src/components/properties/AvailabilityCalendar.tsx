'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { addMonths, endOfMonth, format, parseISO, startOfMonth } from 'date-fns';
import { DayPicker } from 'react-day-picker';
import 'react-day-picker/style.css';
import styles from './availability-calendar.module.css';

type Slot = { date: string; status: string };
const key = (date: Date) => format(date, 'yyyy-MM-dd');

interface Props {
  listingId: string;
  selectedIn: string;
  selectedOut: string;
  minimumStay?: number | null;
  onSelect: (date: string) => void;
  onClear: () => void;
}

export function AvailabilityCalendar({
  listingId,
  selectedIn,
  selectedOut,
  minimumStay,
  onSelect,
  onClear,
}: Props) {
  const t = useTranslations();
  const locale = useLocale() + '-NG';
  const root = useRef<HTMLDivElement>(null);
  const today = parseISO(new Date().toISOString().slice(0, 10));
  const [month, setMonth] = useState(() => startOfMonth(selectedIn ? parseISO(selectedIn) : today));
  const [months, setMonths] = useState(1);
  const [retry, setRetry] = useState(0);
  const [availability, setAvailability] = useState<{ url: string; blocked?: Date[] }>();
  const start = key(month);
  const end = key(endOfMonth(addMonths(month, months - 1)));
  const url = `/api/listings/${encodeURIComponent(listingId)}/calendar?start=${start}&end=${end}`;
  const loading = availability?.url !== url;
  const error = !loading && !availability?.blocked;

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      setMonths(entry.contentRect.width >= 560 ? 2 : 1)
    );
    observer.observe(root.current!);
    return () => observer.disconnect();
  }, []);

  // Follow dates entered in the booking panel without moving a visible month under the pointer.
  useEffect(() => {
    const date = selectedOut || selectedIn;
    if (!date) return;
    setMonth((current) =>
      date >= key(current) && date < key(addMonths(current, months))
        ? current
        : startOfMonth(parseISO(date))
    );
  }, [selectedIn, selectedOut, months]);

  useEffect(() => {
    const controller = new AbortController();
    fetch(url, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const { slots }: { slots: Slot[] } = await response.json();
        const blocked = slots
          .filter((slot) => slot.status !== 'available')
          .map((slot) => parseISO(slot.date));
        if (!controller.signal.aborted) setAvailability({ url, blocked });
      })
      .catch(() => {
        if (!controller.signal.aborted) setAvailability({ url });
      });
    return () => controller.abort();
  }, [url, retry]);

  return (
    <div className={styles.calendar} ref={root} aria-busy={loading}>
      <DayPicker
        aria-label={t('operations.availabilityCalendar')}
        mode="range"
        month={month}
        onMonthChange={setMonth}
        startMonth={today}
        numberOfMonths={months}
        selected={
          selectedIn
            ? { from: parseISO(selectedIn), to: selectedOut ? parseISO(selectedOut) : undefined }
            : undefined
        }
        onSelect={(_, day) => onSelect(key(day))}
        disabled={loading || error ? true : [{ before: today }, ...(availability?.blocked ?? [])]}
        labels={{
          labelNext: () => t('workspace.nextMonth'),
          labelPrevious: () => t('workspace.previousMonth'),
          labelDayButton: (day, modifiers) =>
            key(day) +
            ', ' +
            t(
              modifiers.disabled
                ? 'common.unavailable'
                : modifiers.selected
                  ? 'stayDetail.selected'
                  : 'common.available'
            ),
        }}
        formatters={{
          formatCaption: (date) =>
            date.toLocaleDateString(locale, { month: 'long', year: 'numeric' }),
          formatWeekdayName: (date) => date.toLocaleDateString(locale, { weekday: 'short' }),
        }}
      />
      {error && (
        <p
          role="alert"
          className="flex flex-wrap justify-between gap-2 text-sm text-red-700 dark:text-red-300"
        >
          {t('stayDetail.calendarError')}
          <button
            type="button"
            className="font-semibold underline"
            onClick={() => {
              setAvailability(undefined);
              setRetry((value) => value + 1);
            }}
          >
            {t('common.retry')}
          </button>
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
        <span role="status" className="text-muted-foreground">
          {loading
            ? t('discovery.checking')
            : !!minimumStay && (
                <>
                  {t('discovery.minimumStay')} {t('common.nightsCount', { count: minimumStay })}
                </>
              )}
        </span>
        <button
          type="button"
          onClick={onClear}
          disabled={!selectedIn && !selectedOut}
          className="min-h-11 font-semibold underline underline-offset-4 disabled:opacity-50"
        >
          {t('stayDetail.clear')}
        </button>
      </div>
    </div>
  );
}
