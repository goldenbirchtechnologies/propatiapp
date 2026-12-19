'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { format, isValid, parseISO } from 'date-fns';
import { DayPicker } from 'react-day-picker';
import { MapPin, Minus, Plus, Search, X } from 'lucide-react';
import 'react-day-picker/style.css';
import type { Filters } from './marketplace';
import styles from './stays.module.css';

type Panel = 'where' | 'when' | 'who';
type Props = {
  filters: Filters;
  onChange: (values: Filters) => void;
  onApply: (values: Filters) => void;
  locations: string[];
  error: string;
  children: ReactNode;
};

function day(value: string) {
  const date = parseISO(value);
  return isValid(date) ? date : undefined;
}

export default function StaySearch({ filters, onChange, onApply, locations, error, children }: Props) {
  const t = useTranslations('staySearch');
  const text = useTranslations();
  const locale = useLocale();
  const root = useRef<HTMLFormElement>(null);
  const [panel, setPanel] = useState<Panel>();
  const [wide, setWide] = useState(false);
  const { location, checkIn, checkOut, guests } = filters;
  const count = Number(guests) || 1;
  const from = day(checkIn);
  const to = day(checkOut);
  const today = parseISO(new Date().toISOString().slice(0, 10));
  const dateFormat = new Intl.DateTimeFormat(locale + '-NG', { month: 'short', day: 'numeric' });
  const dates = [from, to].map(value => value && dateFormat.format(value)).filter(Boolean).join(' – ');
  const suggestions = locations.filter(place => place.toLowerCase().includes(location.trim().toLowerCase())).slice(0, 6);

  useEffect(() => {
    const query = window.matchMedia('(min-width: 56rem)');
    const resize = () => setWide(query.matches);
    resize();
    query.addEventListener('change', resize);
    return () => query.removeEventListener('change', resize);
  }, []);

  useEffect(() => {
    if (!panel) return;
    function outside(event: Event) {
      if (!root.current?.contains(event.target as Node)) setPanel(undefined);
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
    };
  }, [panel]);

  function update(changes: Partial<Filters>) { onChange({ ...filters, ...changes }); }
  function toggle(next: Panel) { setPanel(panel === next ? undefined : next); }

  return (
    <section className={styles.searchBand} aria-labelledby="market-heading">
      <h1 className="sr-only" id="market-heading">{t('latest')}</h1>
      <div className={styles.searchRow}>
        {!panel && (
          <button type="button" className={styles.mobileSearch} onClick={() => {
            setPanel('where');
            requestAnimationFrame(() => root.current?.querySelector('input')?.focus());
          }}>
            <Search size={18} aria-hidden />
            <span>{[location, dates, count > 1 && count + ' ' + text('navigation.guests')].filter(Boolean).join(' · ') || t('destination')}</span>
          </button>
        )}
        <form ref={root} className={styles.search} data-open={!!panel} role="search" aria-label={text('discovery.propertySearch')}
          onKeyDown={event => {
            if (event.key === 'Escape') {
              root.current?.querySelector<HTMLElement>('[aria-expanded="true"]')?.focus();
              setPanel(undefined);
            }
          }}
          onSubmit={event => { event.preventDefault(); setPanel(undefined); onApply(filters); }}>
          <div className={styles.where}>
            <label>
              <strong>{t('where')}</strong>
              <input type="text" autoComplete="off" placeholder={t('destination')} value={location}
                onFocus={() => setPanel('where')} onClick={() => setPanel('where')}
                onChange={event => { update({ location: event.target.value }); setPanel('where'); }} />
            </label>
            {location && <button type="button" aria-label={text('common.clear')} onClick={() => {
              update({ location: '' });
              root.current?.querySelector('input')?.focus();
            }}><X size={15} /></button>}
          </div>
          {panel === 'where' && suggestions.length > 0 && (
            <div className={styles.popover} data-panel="where">
              <strong>{t('choose')}</strong>
              {suggestions.map(place => (
                <button key={place} type="button" onClick={() => {
                  update({ location: place });
                  setPanel('when');
                  root.current?.querySelector<HTMLButtonElement>('#stay-dates')?.focus();
                }}>
                  <MapPin size={19} aria-hidden />{place}
                </button>
              ))}
            </div>
          )}
          <button id="stay-dates" className={styles.part} type="button" onClick={() => toggle('when')} aria-expanded={panel === 'when'}>
            <strong>{t('when')}</strong><span>{dates || t('dates')}</span>
          </button>
          {panel === 'when' && (
            <div className={styles.popover} data-panel="when">
              <DayPicker mode="range" min={1} numberOfMonths={wide ? 2 : 1}
                selected={from ? { from, to } : undefined} defaultMonth={from || today}
                startMonth={today} disabled={{ before: today }} resetOnSelect
                onSelect={range => {
                  update({
                    checkIn: range?.from ? format(range.from, 'yyyy-MM-dd') : '',
                    checkOut: range?.to ? format(range.to, 'yyyy-MM-dd') : '',
                  });
                  if (range?.to) {
                    setPanel('who');
                    root.current?.querySelector<HTMLButtonElement>('#stay-guests')?.focus();
                  }
                }} />
              <div className={styles.dateFoot}>
                <strong>{text(from && !to ? 'common.checkOut' : 'common.checkIn')}</strong>
                <button type="button" onClick={() => update({ checkIn: '', checkOut: '' })}>{text('common.clear')}</button>
              </div>
            </div>
          )}
          <button id="stay-guests" className={styles.part} type="button" onClick={() => toggle('who')} aria-expanded={panel === 'who'}>
            <strong>{t('who')}</strong><span>{count > 1 ? count + ' ' + text('navigation.guests').toLocaleLowerCase() : t('guests')}</span>
          </button>
          {panel === 'who' && (
            <div className={styles.popover} data-panel="who">
              <strong>{text('navigation.guests')}</strong>
              <button type="button" aria-label={'− ' + text('navigation.guests')} disabled={count <= 1}
                onClick={() => update({ guests: String(count - 1) })}><Minus size={16} /></button>
              <output>{count}</output>
              <button type="button" aria-label={'+ ' + text('navigation.guests')} disabled={count >= 10}
                onClick={() => update({ guests: String(count + 1) })}><Plus size={16} /></button>
            </div>
          )}
          <button type="submit" aria-label={text('navigation.search')} className={styles.submit}><Search size={21} /></button>
        </form>
        <div className={styles.advanced}>{children}</div>
      </div>
      {error && <p className={styles.error} role="alert">{error}</p>}
    </section>
  );
}
