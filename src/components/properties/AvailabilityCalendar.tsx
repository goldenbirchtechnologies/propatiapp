'use client';

import { useTranslations, useLocale } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';

type Slot = { date: string; status: string };
const keyOf = (year: number, month: number, day: number) => `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

export function AvailabilityCalendar({ listingId, selectedIn, selectedOut, minimumStay, onSelect }: { listingId: string; selectedIn: string; selectedOut: string; minimumStay?: number | null; onSelect: (date: string) => void }) {
  const copyText = useTranslations();
  const regionTag = useLocale() + '-NG';

  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [slots, setSlots] = useState<Slot[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const today = keyOf(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());
  const monthStart = keyOf(month.getFullYear(), month.getMonth(), 1);
  const monthEnd = keyOf(month.getFullYear(), month.getMonth(), new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate());

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    fetch(`/api/listings/${encodeURIComponent(listingId)}/calendar?start=${monthStart}&end=${monthEnd}`, { signal: controller.signal })
      .then(async (response) => { if (!response.ok) throw new Error('Calendar unavailable'); return response.json(); })
      .then((result) => setSlots(result.slots || []))
      .catch((cause) => { if (cause.name !== 'AbortError') setError('Could not load availability for this month.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [listingId, monthStart, monthEnd, retry]);

  const blocked = useMemo(() => new Set(slots.filter((slot) => slot.status !== 'available').map((slot) => slot.date)), [slots]);
  const dayCount = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const offset = new Date(month.getFullYear(), month.getMonth(), 1).getDay();
  const atCurrentMonth = month.getFullYear() === new Date().getFullYear() && month.getMonth() === new Date().getMonth();

  return <div className="max-w-md rounded-xl border border-border bg-card p-4 sm:p-5" aria-label={copyText('operations.availabilityCalendar')}>
    <div className="flex items-center justify-between"><button type="button" aria-label={copyText('workspace.previousMonth')} disabled={atCurrentMonth} onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} className="grid h-10 w-10 place-items-center rounded-md hover:bg-muted disabled:opacity-30"><ChevronLeft className="h-5 w-5" /></button><p className="font-semibold text-foreground">{month.toLocaleString(regionTag, { month: 'long', year: 'numeric' })}</p><button type="button" aria-label={copyText('workspace.nextMonth')} onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} className="grid h-10 w-10 place-items-center rounded-md hover:bg-muted"><ChevronRight className="h-5 w-5" /></button></div>
    <div className="mt-4 grid grid-cols-7 gap-1 text-center text-xs"><>{['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((day) => <span key={day} className="py-2 font-medium text-muted-foreground">{day}</span>)}</>{Array.from({ length: offset }, (_, index) => <span key={`space-${index}`} />)}{Array.from({ length: dayCount }, (_, index) => { const date = keyOf(month.getFullYear(), month.getMonth(), index + 1); const unavailable = date < today || blocked.has(date); const selected = date === selectedIn || date === selectedOut; const within = selectedIn && selectedOut && date > selectedIn && date < selectedOut; return <button key={date} type="button" disabled={loading || !!error || unavailable} aria-label={`${date}${unavailable ? ', unavailable' : selected ? ', selected' : ', available'}`} aria-pressed={!!selected} onClick={() => onSelect(date)} className={`aspect-square rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${selected ? 'bg-[#064e3b] font-semibold text-white' : within ? 'bg-emerald-500/15 text-primary' : unavailable ? 'cursor-not-allowed text-muted-foreground/60 line-through' : 'text-foreground hover:bg-muted'}`}>{index + 1}</button>; })}</div>
    {loading && <p role="status" className="mt-3 text-sm text-muted-foreground">Checking availability…</p>}
    {error && <div role="alert" className="mt-3 flex items-center justify-between gap-3 text-sm text-red-700 dark:text-red-300"><span>{error}</span><button type="button" onClick={() => setRetry((value) => value + 1)} className="inline-flex items-center gap-1 font-semibold underline"><RotateCcw className="h-3.5 w-3.5" /> {copyText('common.retry')}</button></div>}
    <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 border-t border-border pt-4 text-xs text-muted-foreground"><span><i className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm bg-muted" />{copyText('common.available')}</span><span><i className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm bg-[#064e3b]" />Selected</span><span><i className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm bg-zinc-400/50" />{copyText('common.unavailable')}</span></div>
    {!!minimumStay && <p className="mt-3 text-xs text-muted-foreground">{copyText('discovery.minimumStay')} {minimumStay} {minimumStay === 1 ? 'night' : 'nights'}</p>}
  </div>;
}
