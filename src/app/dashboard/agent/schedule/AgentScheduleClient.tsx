'use client';

import { useTranslations } from 'next-intl';
import biz from '@/components/agent/workspace/business.module.css';
import { AgentPageHeader, AgentStatCard, AgentSummary, PrimaryAction } from '../_lib/agent-ui';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  Clock3,
  MapPin,
  Plus,
  Search,
  Video,
  X,
} from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

type PropertyOption = { id: string; title: string; address: string };
type LeadOption = { id: string; name: string; listingId: string | null };
type Item = {
  id: string;
  title: string;
  listing: string;
  address: string;
  date: string;
  time: string;
  startAt: string;
  endAt: string;
  type: string;
  status: string;
  client?: string | null;
  meetingType?: string;
  meetingLocation?: string | null;
  meetingUrl?: string | null;
  notes?: string | null;
};
type Form = {
  listingId: string;
  leadId: string;
  title: string;
  appointmentType: string;
  startAt: string;
  endAt: string;
  meetingType: string;
  meetingLocation: string;
  meetingUrl: string;
  reminderMinutes: string;
  notes: string;
};

const TYPES = [
  { value: 'tenant_viewing', label: 'Tenant viewing', color: '#2563eb' },
  { value: 'buyer_viewing', label: 'Buyer viewing', color: '#7c3aed' },
  { value: 'inspection', label: 'Property inspection', color: '#008b63' },
  { value: 'landlord_meeting', label: 'Landlord meeting', color: '#d97706' },
  { value: 'follow_up', label: 'Follow-up', color: '#64748b' },
  { value: 'virtual_viewing', label: 'Virtual viewing', color: '#0891b2' },
];
const STATUS: Record<string, { label: string; className: string }> = {
  draft: { label: 'Draft', className: 'bg-slate-100 text-slate-600' },
  pending_confirmation: { label: 'Pending', className: 'bg-amber-50 text-amber-700' },
  scheduled: { label: 'Scheduled', className: 'bg-blue-50 text-blue-700' },
  confirmed: { label: 'Confirmed', className: 'bg-emerald-50 text-emerald-700' },
  rescheduled: { label: 'Rescheduled', className: 'bg-violet-50 text-violet-700' },
  completed: { label: 'Completed', className: 'bg-emerald-100 text-emerald-800' },
  cancelled: { label: 'Cancelled', className: 'bg-red-50 text-red-700' },
  declined: { label: 'Declined', className: 'bg-red-50 text-red-700' },
  no_show: { label: 'No show', className: 'bg-slate-100 text-slate-600' },
};
const inputClass =
  'h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm outline-none transition focus:border-[#008b63] focus:ring-2 focus:ring-[#008b63]/10 dark:border-white/10 dark:bg-zinc-950';
function dateInput(date: Date) {
  return format(date, "yyyy-MM-dd'T'HH:mm");
}
function typeMeta(type: string) {
  return TYPES.find((item) => item.value === type) || TYPES[0];
}
function StatusBadge({ status }: { status: string }) {
  const item = STATUS[status] || STATUS.scheduled;
  return (
    <span className={cn('rounded-full px-2.5 py-1 text-[11px] font-semibold', item.className)}>
      {item.label}
    </span>
  );
}
function Field({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={cn('block text-sm font-medium text-zinc-700 dark:text-zinc-200', className)}>
      {label}
      <span className="mt-1.5 block">{children}</span>
    </label>
  );
}

export default function AgentScheduleClient({
  properties,
  leads,
  initialLeadId,
  newInspection = false,
}: {
  initialLeadId?: string;
  newInspection?: boolean;
  properties: PropertyOption[];
  leads: LeadOption[];
}) {
  const copyText = useTranslations();

  const linkedLead = leads.find((lead) => lead.id === initialLeadId);
  const property = properties.find((p) => p.id === linkedLead?.listingId) ?? properties[0];
  const canLink = !!linkedLead && (!linkedLead.listingId || property?.id === linkedLead.listingId);
  const [items, setItems] = useState<Item[]>([]);
  const [stats, setStats] = useState({ today: 0, week: 0, pending: 0, completed: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cursor, setCursor] = useState(new Date());
  const [view, setView] = useState<'month' | 'week' | 'day'>('month');
  const [selected, setSelected] = useState<Item | null>(null);
  const [showForm, setShowForm] = useState((newInspection || canLink) && properties.length > 0);
  const [history, setHistory] = useState(false);
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<Form>({
    listingId: property?.id || '',
    leadId: canLink ? linkedLead.id : '',
    title: '',
    appointmentType: newInspection ? 'inspection' : 'tenant_viewing',
    startAt: dateInput(new Date(Date.now() + 86400000)),
    endAt: dateInput(new Date(Date.now() + 90000000)),
    meetingType: 'physical',
    meetingLocation: property?.address || '',
    meetingUrl: '',
    reminderMinutes: '120',
    notes: '',
  });
  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/dashboard/agent/schedule', { cache: 'no-store' });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || copyText('operations.unableToLoadSchedule'));
      setItems(json.data || []);
      setStats(json.stats || { today: 0, week: 0, pending: 0, completed: 0 });
    } catch (e) {
      setError(e instanceof Error ? e.message : copyText('operations.unableToLoadSchedule'));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const visible = useMemo(
    () =>
      items.filter((item) => {
        const matchHistory = history
          ? ['completed', 'cancelled', 'declined', 'no_show', 'rescheduled'].includes(item.status)
          : !['cancelled', 'declined'].includes(item.status);
        const haystack = `${item.title} ${item.listing} ${item.address} ${item.client || ''}`.toLowerCase();
        return (
          matchHistory &&
          (typeFilter === 'all' || item.type === typeFilter) &&
          (statusFilter === 'all' || item.status === statusFilter) &&
          haystack.includes(query.toLowerCase())
        );
      }),
    [items, history, typeFilter, statusFilter, query]
  );
  const upcoming = visible
    .filter((item) => new Date(item.startAt) >= new Date())
    .sort((a, b) => a.startAt.localeCompare(b.startAt))
    .slice(0, 5);
  const monthDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(cursor), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(cursor), { weekStartsOn: 1 });
    const result: Date[] = [];
    for (let day = start; day <= end; day = addDays(day, 1)) result.push(day);
    return result;
  }, [cursor]);
  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, index) => addDays(startOfWeek(cursor, { weekStartsOn: 1 }), index)),
    [cursor]
  );
  function openNew(type = 'tenant_viewing') {
    setForm((current) => ({
      ...current,
      appointmentType: type,
      meetingType: type === 'virtual_viewing' ? 'virtual' : 'physical',
      title: '',
    }));
    setShowForm(true);
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      const response = await fetch('/api/dashboard/agent/viewings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          leadId: form.leadId || null,
          reminderMinutes: Number(form.reminderMinutes),
        }),
      });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || 'Unable to schedule appointment');
      toast({ title: 'Appointment scheduled', description: 'The appointment is now on your calendar.' });
      setShowForm(false);
      await load();
    } catch (e) {
      toast({
        title: 'Could not schedule appointment',
        description: e instanceof Error ? e.message : 'Try again.',
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  }
  async function update(action: string, status?: string) {
    if (!selected || !selected.id.startsWith('viewing-')) return;
    const response = await fetch(`/api/dashboard/agent/viewings/${selected.id.replace('viewing-', '')}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, status }),
    });
    const json = await response.json();
    if (!response.ok) {
      toast({ title: 'Update failed', description: json.error, variant: 'destructive' });
      return;
    }
    toast({ title: 'Appointment updated' });
    setSelected(null);
    await load();
  }
  if (error)
    return (
      <div className="rounded-xl border border-border bg-white p-10 text-center">
        <AlertTriangle className="mx-auto mb-3 text-red-500" />
        <p className="font-semibold">{copyText('operations.unableToLoadSchedule')}</p>
        <p className="mt-1 text-sm text-zinc-500">{error}</p>
        <button className="btn btn-secondary mt-4" onClick={() => void load()}>
          {copyText('common.retry')}
        </button>
      </div>
    );
  return (
    <div className="space-y-5">
      <AgentPageHeader
        title="Schedule & viewings"
        description="Plan viewings, inspections and client meetings."
        actions={
          properties.length ? (
            <PrimaryAction icon={<Plus size={16} />} onClick={() => openNew()}>
              {copyText('operations.newAppointment')}
            </PrimaryAction>
          ) : (
            <Link className="btn btn-secondary" href="/dashboard/agent/properties">
              {copyText('workspace.viewAssignments')}
            </Link>
          )
        }
      />
      {!properties.length && !newInspection && (
        <p className="rounded-lg bg-[var(--tint)] p-4 text-sm" role="status">
          To schedule an appointment, you need a listing with viewing permission.
        </p>
      )}
      {initialLeadId && properties.length > 0 && !canLink && (
        <p role="status">This lead is unavailable for the properties you can schedule.</p>
      )}
      <AgentSummary>
        <AgentStatCard label={copyText('common.today')} value={loading ? '—' : stats.today} icon={<CalendarDays />} />
        <AgentStatCard label="This week" value={loading ? '—' : stats.week} icon={<Clock3 />} />
        <AgentStatCard
          label="Pending confirmation"
          value={loading ? '—' : stats.pending}
          accent="amber"
          icon={<AlertTriangle />}
        />
        <AgentStatCard
          label="Completed this month"
          value={loading ? '—' : stats.completed}
          icon={<Check />}
        />
      </AgentSummary>
      <div className={`${biz.toolbar} rounded-xl border border-border bg-white p-3`}>
        <div className="relative min-w-0 flex-1">
          <Search className="absolute left-3 top-3 h-4 w-4 text-zinc-400" />
          <input
            className={cn(inputClass, 'pl-9')}
            aria-label="Search schedule"
            placeholder="Search property or client"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <select
          className={cn(inputClass, 'w-full md:w-44')}
          aria-label="Appointment type"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
        >
          <option value="all">{copyText('common.allTypes')}</option>
          {TYPES.map((type) => (
            <option key={type.value} value={type.value}>
              {type.label}
            </option>
          ))}
        </select>
        <select
          className={cn(inputClass, 'w-full md:w-44')}
          aria-label="Appointment status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="all">{copyText('common.allStatuses')}</option>
          {Object.entries(STATUS).map(([value, item]) => (
            <option key={value} value={value}>
              {item.label}
            </option>
          ))}
        </select>
        <button
          className="h-10 rounded-lg border border-zinc-200 px-3 text-sm font-semibold text-zinc-600 hover:bg-zinc-50 dark:border-white/10 dark:text-zinc-300"
          onClick={() => {
            setQuery('');
            setTypeFilter('all');
            setStatusFilter('all');
          }}
        >
          {copyText('common.clear')}
        </button>
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_16rem] xl:grid-cols-[minmax(0,1fr)_19rem]">
        <section className="rounded-xl border border-border bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                aria-label="Previous period"
                className="rounded-lg border border-zinc-200 p-2 hover:bg-zinc-50 dark:border-white/10"
                onClick={() =>
                  setCursor((date) =>
                    view === 'month' ? subMonths(date, 1) : addDays(date, view === 'week' ? -7 : -1)
                  )
                }
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <button
                className="rounded-lg border border-zinc-200 px-3 py-2 text-sm font-semibold hover:bg-zinc-50 dark:border-white/10"
                onClick={() => setCursor(new Date())}
              >
                {copyText('common.today')}
              </button>
              <button
                aria-label="Next period"
                className="rounded-lg border border-zinc-200 p-2 hover:bg-zinc-50 dark:border-white/10"
                onClick={() =>
                  setCursor((date) =>
                    view === 'month' ? addMonths(date, 1) : addDays(date, view === 'week' ? 7 : 1)
                  )
                }
              >
                <ArrowRight className="h-4 w-4" />
              </button>
              <h2 className="order-first w-full text-base font-semibold sm:order-last sm:ml-1 sm:w-auto text-zinc-900 dark:text-white">
                {view === 'month'
                  ? format(cursor, 'MMMM yyyy')
                  : view === 'week'
                    ? `${format(weekDays[0], 'd MMM')} – ${format(weekDays[6], 'd MMM yyyy')}`
                    : format(cursor, 'EEEE, d MMMM yyyy')}
              </h2>
            </div>
            <div className="flex rounded-lg bg-zinc-100 p-1 dark:bg-white/5">
              {(['month', 'week', 'day'] as const).map((item) => (
                <button
                  key={item}
                  aria-pressed={view === item}
                  className={cn(
                    'rounded-md px-3 py-1.5 text-xs font-semibold capitalize',
                    view === item
                      ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-white'
                      : 'text-zinc-500'
                  )}
                  onClick={() => setView(item)}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>
          {loading ? (
            <div role="status" className="grid grid-cols-7 gap-px bg-muted motion-safe:animate-pulse">
              <span className="sr-only">Loading calendar</span>
              {Array.from({ length: 35 }, (_, i) => (
                <div key={i} className="h-20 bg-white/60 dark:bg-white/5" />
              ))}
            </div>
          ) : view === 'month' ? (
            <div className="p-3">
              <div className="grid grid-cols-7 border-b border-zinc-200 pb-2 text-center text-[11px] font-semibold text-zinc-400 dark:border-white/10">
                {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => (
                  <span key={day}>{day}</span>
                ))}
              </div>
              <div className="grid grid-cols-7">
                {monthDays.map((day) => {
                  const dayItems = visible.filter((item) => isSameDay(new Date(item.startAt), day));
                  return (
                    <button
                      key={day.toISOString()}
                      aria-label={`${format(day, 'd MMMM yyyy')}, ${dayItems.length} appointments`}
                      onClick={() => {
                        setCursor(day);
                        setView('day');
                      }}
                      className={cn(
                        'flex min-h-14 min-w-0 flex-col items-center border-b border-r border-zinc-100 p-1 text-left sm:min-h-20 sm:items-start sm:p-2 transition hover:bg-zinc-50 dark:border-white/5 dark:hover:bg-white/[0.03]',
                        !isSameMonth(day, cursor) && 'bg-zinc-50/70 text-zinc-400 dark:bg-white/[0.015]',
                        isSameDay(day, new Date()) && 'bg-[#008b63]/[0.04]'
                      )}
                    >
                      <span
                        className={cn(
                          'mb-1 inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold',
                          isSameDay(day, new Date()) && 'bg-emerald-700 text-white'
                        )}
                      >
                        {format(day, 'd')}
                      </span>
                      <div className="flex w-full justify-center gap-0.5 sm:hidden">
                        {dayItems.slice(0, 3).map((item) => (
                          <span
                            key={item.id}
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ background: typeMeta(item.type).color }}
                          />
                        ))}
                      </div>
                      <div className="hidden w-full space-y-1 sm:block">
                        {dayItems.slice(0, 3).map((item) => (
                          <span
                            key={item.id}
                            className="block truncate rounded-md border-l-2 bg-zinc-50 px-1.5 py-1 text-[10px] font-semibold text-zinc-700 dark:bg-white/5 dark:text-zinc-300"
                            style={{ borderLeftColor: typeMeta(item.type).color }}
                          >
                            {item.time} · {item.title}
                          </span>
                        ))}
                        {dayItems.length > 3 && (
                          <span className="text-[10px] text-zinc-400">+{dayItems.length - 3} more</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="divide-y divide-zinc-100 p-4 dark:divide-white/5">
              {(view === 'week' ? weekDays : [cursor]).map((day) => (
                <div key={day.toISOString()} className="flex min-h-[92px] gap-4 py-3">
                  <div className="w-8 shrink-0 text-right sm:w-14">
                    <p className="text-xs font-semibold text-zinc-400">{format(day, 'EEE')}</p>
                    <p className={cn('text-2xl font-bold', isSameDay(day, new Date()) && 'text-[#008b63]')}>
                      {format(day, 'd')}
                    </p>
                  </div>
                  <div className="min-w-0 flex-1 space-y-2">
                    {visible
                      .filter((item) => isSameDay(new Date(item.startAt), day))
                      .map((item) => (
                        <button
                          key={item.id}
                          onClick={() => setSelected(item)}
                          className="flex w-full items-center gap-3 rounded-lg border border-zinc-200 p-3 text-left hover:border-[#008b63]/40 dark:border-white/10"
                        >
                          <span
                            className="h-9 w-1 rounded-full"
                            style={{ background: typeMeta(item.type).color }}
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold">{item.title}</span>
                            <span className="block truncate text-xs text-zinc-500">
                              {item.time} · {item.listing}
                            </span>
                          </span>
                          <StatusBadge status={item.status} />
                        </button>
                      ))}
                    {!visible.some((item) => isSameDay(new Date(item.startAt), day)) && (
                      <p className="py-3 text-sm text-zinc-400">No appointments</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
        <aside className="space-y-6">
          <section className="rounded-xl border border-border bg-white p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-bold">{history ? 'Appointment history' : copyText('discovery.upcoming')}</h2>
              <button
                className="text-xs font-semibold text-[#008b63] hover:underline"
                onClick={() => setHistory((value) => !value)}
              >
                {history ? copyText('discovery.upcoming') : 'View history'}
              </button>
            </div>
            {(history ? visible.slice(0, 5) : upcoming).map((item) => (
              <button
                key={item.id}
                onClick={() => setSelected(item)}
                className="flex w-full gap-3 border-t border-zinc-100 py-3 text-left dark:border-white/5"
              >
                <div className="w-10 shrink-0 text-center">
                  <span className="block text-[10px] font-semibold text-zinc-400">
                    {format(new Date(item.startAt), 'MMM')}
                  </span>
                  <span className="block text-lg font-bold text-zinc-900 dark:text-white">
                    {format(new Date(item.startAt), 'd')}
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{item.title}</p>
                  <p className="truncate text-xs text-zinc-500">
                    {item.time} · {item.listing}
                  </p>
                  <div className="mt-1">
                    <StatusBadge status={item.status} />
                  </div>
                </div>
              </button>
            ))}
            {(history ? visible : upcoming).length === 0 && (
              <p className="py-6 text-center text-sm text-zinc-500">
                {loading ? copyText('common.loading') : history ? 'No appointment history' : 'No upcoming appointments'}
              </p>
            )}
          </section>
          {properties.length > 0 && (
            <section className="rounded-xl border border-border bg-white p-4">
              <h2 className="mb-3 font-semibold">{copyText('dashboard.quickActions')}</h2>
              <div className="grid gap-2">
                {[
                  ['inspection', 'Schedule inspection'],
                  ['landlord_meeting', 'Schedule meeting'],
                  ['virtual_viewing', 'Virtual viewing'],
                ].map(([type, label]) => (
                  <button
                    key={type}
                    onClick={() => openNew(type)}
                    className="flex items-center gap-2 rounded-lg border border-zinc-200 p-3 text-left text-xs font-semibold text-zinc-700 transition hover:border-[#008b63]/40 hover:bg-[#008b63]/[0.04] dark:border-white/10 dark:text-zinc-300"
                  >
                    <Plus className="h-4 w-4 text-primary" />
                    {label}
                  </button>
                ))}
              </div>
            </section>
          )}
        </aside>
      </div>
      {showForm && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-zinc-950/40 p-4"
          role="dialog"
          aria-label={copyText('operations.newAppointment')}
          aria-modal="true"
        >
          <form
            onSubmit={submit}
            className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-4 sm:p-6 shadow-2xl dark:bg-zinc-900"
          >
            <div className="mb-5 flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold text-[#008b63]">{copyText('operations.newAppointment')}</p>
                <h2 className="mt-1 text-xl font-bold">Add to your schedule</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                aria-label={copyText('common.close')}
                className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Appointment title" className="md:col-span-2">
                <input
                  className={inputClass}
                  placeholder="e.g. Viewing with Amaka"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                />
              </Field>
              <Field label="Appointment type">
                <select
                  className={inputClass}
                  value={form.appointmentType}
                  onChange={(e) => setForm({ ...form, appointmentType: e.target.value })}
                >
                  {TYPES.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={copyText('common.property')}>
                <select
                  required
                  className={inputClass}
                  value={form.listingId}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      listingId: e.target.value,
                      leadId: '',
                      meetingLocation: properties.find((p) => p.id === e.target.value)?.address || '',
                    })
                  }
                >
                  {properties.map((property) => (
                    <option key={property.id} value={property.id}>
                      {property.title}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={copyText('common.start')}>
                <input
                  required
                  type="datetime-local"
                  className={inputClass}
                  value={form.startAt}
                  onChange={(e) => setForm({ ...form, startAt: e.target.value })}
                />
              </Field>
              <Field label="End">
                <input
                  required
                  type="datetime-local"
                  className={inputClass}
                  value={form.endAt}
                  onChange={(e) => setForm({ ...form, endAt: e.target.value })}
                />
              </Field>
              <Field label="Client / lead">
                <select
                  className={inputClass}
                  value={form.leadId}
                  onChange={(e) => setForm({ ...form, leadId: e.target.value })}
                >
                  <option value="">No linked lead</option>
                  {leads
                    .filter((lead) => !lead.listingId || lead.listingId === form.listingId)
                    .map((lead) => (
                      <option key={lead.id} value={lead.id}>
                        {lead.name}
                      </option>
                    ))}
                </select>
              </Field>
              <Field label="Meeting type">
                <select
                  className={inputClass}
                  value={form.meetingType}
                  onChange={(e) => setForm({ ...form, meetingType: e.target.value })}
                >
                  <option value="physical">Physical</option>
                  <option value="virtual">{copyText('operations.virtual')}</option>
                </select>
              </Field>
              {form.meetingType === 'virtual' ? (
                <Field label="Meeting URL">
                  <input
                    required
                    type="url"
                    className={inputClass}
                    placeholder="https://meet.google.com/..."
                    value={form.meetingUrl}
                    onChange={(e) => setForm({ ...form, meetingUrl: e.target.value })}
                  />
                </Field>
              ) : (
                <Field label="Meeting location">
                  <input
                    required
                    className={inputClass}
                    value={form.meetingLocation}
                    onChange={(e) => setForm({ ...form, meetingLocation: e.target.value })}
                  />
                </Field>
              )}
              <Field label="Reminder">
                <select
                  className={inputClass}
                  value={form.reminderMinutes}
                  onChange={(e) => setForm({ ...form, reminderMinutes: e.target.value })}
                >
                  <option value="30">30 minutes before</option>
                  <option value="120">2 hours before</option>
                  <option value="1440">24 hours before</option>
                </select>
              </Field>
              <Field label={copyText('workspace.notes')} className="md:col-span-2">
                <textarea
                  className="min-h-24 w-full rounded-lg border border-zinc-200 bg-white p-3 text-sm dark:border-white/10 dark:bg-zinc-950"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                />
              </Field>
            </div>
            <div className="mt-6 flex flex-wrap justify-end gap-3 border-t border-zinc-100 pt-4">
              <button type="button" className="btn btn-secondary" onClick={() => setShowForm(false)}>
                {copyText('common.cancel')}
              </button>
              <button disabled={saving} className="btn btn-primary min-w-36">
                {saving ? 'Scheduling…' : 'Schedule appointment'}
              </button>
            </div>
          </form>
        </div>
      )}
      {selected && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-zinc-950/40 p-4"
          role="dialog"
          aria-label="Appointment details"
          aria-modal="true"
        >
          <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl dark:bg-zinc-900">
            <div className="flex items-start justify-between">
              <div>
                <div className="mb-2 flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ background: typeMeta(selected.type).color }}
                  />
                  <span className="text-xs font-semibold text-zinc-500">
                    {typeMeta(selected.type).label}
                  </span>
                </div>
                <h2 className="text-xl font-bold">{selected.title}</h2>
              </div>
              <button
                onClick={() => setSelected(null)}
                aria-label={copyText('common.close')}
                className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-5 space-y-4 text-sm">
              <div className="flex gap-3">
                <CalendarDays className="h-5 w-5 text-[#008b63]" />
                <div>
                  <p className="font-semibold">{format(new Date(selected.startAt), 'EEEE, d MMMM yyyy')}</p>
                  <p className="text-zinc-500">
                    {selected.time} – {format(new Date(selected.endAt), 'p')}
                  </p>
                </div>
              </div>
              <div className="flex gap-3">
                <MapPin className="h-5 w-5 text-zinc-400" />
                <div>
                  <p className="font-semibold">{selected.listing}</p>
                  <p className="text-zinc-500">{selected.address || 'Property address not available'}</p>
                </div>
              </div>
              {selected.client && (
                <div className="flex gap-3">
                  <Check className="h-5 w-5 text-zinc-400" />
                  <div>
                    <p className="font-semibold">{selected.client}</p>
                    <p className="text-zinc-500">Linked lead</p>
                  </div>
                </div>
              )}
              <div className="flex items-center justify-between rounded-lg bg-zinc-50 p-3">
                <span className="text-zinc-500">{copyText('common.status')}</span>
                <StatusBadge status={selected.status} />
              </div>
              {selected.meetingType === 'virtual' && selected.meetingUrl && (
                <a
                  className="flex items-center gap-2 font-semibold text-[#008b63] hover:underline"
                  href={selected.meetingUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Video className="h-4 w-4" /> Open meeting link
                </a>
              )}
              {selected.notes && (
                <p className="rounded-lg border border-zinc-200 p-3 text-zinc-600">{selected.notes}</p>
              )}
            </div>
            <div className="mt-6 flex flex-wrap justify-end gap-2 border-t border-zinc-100 pt-4">
              {['pending_confirmation', 'scheduled'].includes(selected.status) && (
                <button className="btn btn-secondary" onClick={() => void update('status', 'confirmed')}>
                  {copyText('workspace.confirm')}
                </button>
              )}
              {['pending_confirmation', 'scheduled', 'confirmed', 'rescheduled'].includes(
                selected.status
              ) && (
                <button
                  className="btn btn-secondary text-red-600"
                  onClick={() => void update('status', 'cancelled')}
                >
                  {copyText('common.cancel')}
                </button>
              )}
              {selected.status !== 'completed' && selected.status !== 'cancelled' && (
                <button className="btn btn-primary" onClick={() => void update('status', 'completed')}>
                  {copyText('operations.markCompleted')}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
