'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { CalendarDays, Check, ChevronDown, Video, MapPin, X } from 'lucide-react';
import { Empty, PageHead, SearchBox, s } from '../_portfolio/Workspace';
import ui from '../_workspace.module.css';
import { toast } from '@/hooks/use-toast';

export type LandlordInspection = {
  id: string;
  listingId: string;
  listingTitle: string;
  address: string;
  area: string;
  state: string;
  visitorName: string;
  visitorEmail: string;
  date: string;
  timeSlot: string;
  inspectionType: string;
  notes: string | null;
  status: string;
};

type Decision = 'confirm' | 'decline' | 'complete';

const STATUS_STYLE: Record<string, string> = {
  pending: 'bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-200',
  confirmed: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200',
  completed: 'bg-blue-50 text-blue-800 dark:bg-blue-500/10 dark:text-blue-200',
  declined: 'bg-rose-50 text-rose-800 dark:bg-rose-500/10 dark:text-rose-200',
  cancelled: 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300',
};

function formatDate(date: string) {
  const parsed = new Date(`${date}T12:00:00`);
  return Number.isNaN(parsed.getTime())
    ? date
    : parsed.toLocaleDateString('en-NG', { dateStyle: 'medium' });
}

function formatLabel(value: string) {
  return value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function LandlordInspectionsClient({
  initialInspections,
}: {
  initialInspections: LandlordInspection[];
}) {
  const copyText = useTranslations();

  const [inspections, setInspections] = useState(initialInspections);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [type, setType] = useState('');
  const groups = [
    ['all', 'All visits'],
    ['pending', 'Awaiting response'],
    ['confirmed', 'Confirmed'],
    ['completed', 'Completed'],
    ['closed', 'Declined or cancelled'],
  ];
  const matches = (status: string, key: string) =>
    key === 'all' ||
    status === key ||
    (key === 'closed' && ['declined', 'cancelled'].includes(status));
  const filtered = inspections.filter(
    (item) =>
      (!type || item.inspectionType === type) &&
      [item.listingTitle, item.address, item.area, item.state, item.visitorName, item.visitorEmail]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const priority = (item: LandlordInspection) =>
    item.status === 'pending' ? 0 : item.status === 'confirmed' ? 1 : 2;
  const visits = filtered
    .filter((item) => matches(item.status, filter))
    .sort(
      (a, b) =>
        priority(a) - priority(b) || (priority(a) === 2 ? -1 : 1) * a.date.localeCompare(b.date),
    );
  async function decide(inspection: LandlordInspection, decision: Decision) {
    setBusyId(inspection.id);
    try {
      const response = await fetch(`/api/dashboard/landlord/inspections/${inspection.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Could not update this inspection.');

      setInspections((current) =>
        current.map((item) =>
          item.id === inspection.id ? { ...item, status: payload.booking.status } : item,
        ),
      );
      toast({
        title:
          decision === 'confirm'
            ? 'Inspection confirmed'
            : decision === 'decline'
              ? 'Request declined'
              : 'Inspection completed',
      });
    } catch (error) {
      toast({
        title: error instanceof Error ? error.message : 'Could not update this inspection.',
        variant: 'destructive',
      });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main className={s.workspace}>
      <PageHead
        title={copyText('navigation.inspections')}
        description="Review visitor requests and manage viewings assigned directly to you."
        actions={
          <label className={s.select}>
            <select
              aria-label={copyText('workspace.inspectionType')}
              value={type}
              onChange={(e) => setType(e.target.value)}
            >
              <option value="">All visit types</option>
              {Array.from(new Set(inspections.map((i) => i.inspectionType)), (value) => (
                <option key={value} value={value}>
                  {formatLabel(value)}
                </option>
              ))}
            </select>
            <ChevronDown size={16} />
          </label>
        }
      />
      <section className={s.panel} aria-label="Inspection requests">
        <div className={ui.toolbar}>
          <SearchBox
            query={query}
            setQuery={setQuery}
            placeholder="Search inspections"
          />
        </div>
        <div className={ui.filters} role="group" aria-label="Inspection status">
          {groups.map(([key, label]) => (
            <button key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>
              {label} <b>{filtered.filter((i) => matches(i.status, key)).length}</b>
            </button>
          ))}
        </div>
        {!visits.length && (
          <Empty
            icon={CalendarDays}
            title={inspections.length ? 'No matching inspections' : 'No inspection requests yet'}
            detail={
              inspections.length
                ? 'Try another visit type or search term.'
                : 'Requests sent directly to you will appear here.'
            }
            action={
              inspections.length ? (
                <button
                  className={s.btn}
                  onClick={() => {
                    setFilter('all');
                    setType('');
                    setQuery('');
                  }}
                >
                  {copyText('common.clearFilters')}
                </button>
              ) : null
            }
          />
        )}
        {visits.map((i) => {
          const [day, month] = formatDate(i.date).split(' ');
          const Icon = i.inspectionType === 'virtual' ? Video : MapPin;
          return (
            <article key={i.id} className={ui.inspection}>
              <div className={ui.date} aria-hidden>
                <span>{month}</span>
                {day}
              </div>
              <div className={ui.visit}>
                <h2>{i.listingTitle}</h2>
                <small>{[i.address, i.area, i.state].filter(Boolean).join(', ')}</small>
                <p className={s.inline}>
                  <Icon size={14} /> {formatLabel(i.inspectionType)} · {formatDate(i.date)} ·{' '}
                  {formatLabel(i.timeSlot)}
                </p>
              </div>
              <div className={ui.visitor}>
                <strong>{i.visitorName}</strong>
                <small>
                  <a href={'mailto:' + i.visitorEmail}>{i.visitorEmail}</a>
                </small>
              </div>
              <span
                className={
                  'rounded-md px-2.5 py-1 text-xs font-semibold ' +
                  (STATUS_STYLE[i.status] ?? STATUS_STYLE.cancelled)
                }
              >
                {formatLabel(i.status)}
              </span>
              {['pending', 'confirmed'].includes(i.status) && (
                <fieldset
                  className={s.actions}
                  disabled={busyId !== null}
                  aria-busy={busyId === i.id}
                >
                  {i.status === 'pending' ? (
                    <>
                      <button className={s.btn} onClick={() => decide(i, 'decline')}>
                        <X size={15} />
                        {copyText('public.decline')}
                      </button>
                      <button className={s.primary} onClick={() => decide(i, 'confirm')}>
                        <Check size={15} />
                        Confirm inspection
                      </button>
                    </>
                  ) : (
                    <button className={s.btn} onClick={() => decide(i, 'complete')}>
                      <Check size={15} />
                      {copyText('operations.markCompleted')}
                    </button>
                  )}
                </fieldset>
              )}
              {i.notes && (
                <p className="w-full whitespace-pre-wrap rounded-lg bg-[var(--canvas)] p-3">
                  {i.notes}
                </p>
              )}
            </article>
          );
        })}
      </section>
    </main>
  );
}
