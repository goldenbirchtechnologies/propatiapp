'use client';

import { supportStatuses, departmentLabel, supportPriority, supportFailure } from '@/i18n/support';
import { useTranslations, useLocale } from 'next-intl';
import Link from 'next/link';
import { useMemo, useState, type ReactNode } from 'react';
import { AlertTriangle, ArrowRight, Clock3, LifeBuoy, Search, ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/utils';

type SupportTicket = {
  id: string;
  reference: string;
  subject: string;
  department: string;
  priority: 'low' | 'normal' | 'high' | 'urgent';
  status: string;
  requester: { fullName: string | null; email?: string | null; role: string };
  assignedTo: string | null;
  updatedAt: string;
  messageCount: number;
};

const STATUSES = ['open', 'awaiting_support', 'awaiting_user', 'in_progress', 'escalated', 'resolved', 'closed'];
const STATUS_TONES: Record<string, string> = {
  open: 'bg-sky-500/10 text-sky-700 dark:text-sky-300',
  awaiting_support: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
  awaiting_user: 'bg-violet-500/10 text-violet-700 dark:text-violet-300',
  in_progress: 'bg-primary/10 text-primary',
  escalated: 'bg-rose-500/10 text-rose-700 dark:text-rose-300',
  resolved: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  closed: 'bg-muted text-muted-foreground',
};
const PRIORITY_TONES: Record<string, string> = {
  low: 'text-muted-foreground',
  normal: 'text-foreground/70',
  high: 'text-amber-700 dark:text-amber-300',
  urgent: 'text-rose-700 dark:text-rose-300',
};

export default function SupportOperationsClient({ initialTickets }: { initialTickets: SupportTicket[] }) {
  const copyText = useTranslations();
  const STATUS_LABELS = supportStatuses(copyText, true);
  const regionTag = useLocale() + '-NG';

  const [tickets, setTickets] = useState(initialTickets);
  const [statusFilter, setStatusFilter] = useState('all');
  const [departmentFilter, setDepartmentFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const counts = useMemo(() => ({
    open: tickets.filter((ticket) => ['open', 'awaiting_support', 'in_progress'].includes(ticket.status)).length,
    awaiting: tickets.filter((ticket) => ticket.status === 'awaiting_support').length,
    escalated: tickets.filter((ticket) => ticket.status === 'escalated').length,
    urgent: tickets.filter((ticket) => ['high', 'urgent'].includes(ticket.priority) && !['resolved', 'closed'].includes(ticket.status)).length,
  }), [tickets]);

  const departments = useMemo(() => Array.from(new Set(tickets.map((ticket) => ticket.department))), [tickets]);
  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase();
    return tickets.filter((ticket) => {
      if (statusFilter !== 'all' && ticket.status !== statusFilter) return false;
      if (departmentFilter !== 'all' && ticket.department !== departmentFilter) return false;
      if (!search) return true;
      return [ticket.reference, ticket.subject, ticket.requester.fullName, ticket.requester.email, ticket.requester.role, ticket.department].filter(Boolean).join(' ').toLowerCase().includes(search);
    });
  }, [departmentFilter, query, statusFilter, tickets]);

  async function updateStatus(id: string, status: string) {
    setUpdatingId(id);
    setError(null);
    try {
      const response = await fetch(`/api/support/tickets/${id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(supportFailure(copyText, payload?.error, copyText('support.theSupportRequestCouldNotBeUpdated')));
      setTickets((current) => current.map((ticket) => ticket.id === id ? { ...ticket, status } : ticket));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : copyText('support.theSupportRequestCouldNotBeUpdated'));
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <main className="mx-auto w-full max-w-[1500px] space-y-6 px-4 py-6 sm:px-6 lg:px-8" id="main-content">

      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-[0.12em] text-primary">{copyText('support.adminSupport')}</p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{copyText('support.supportInbox')}</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">{copyText('support.triageCustomerRequestsReviewTheirAuthorisedRecordsAndKeep')}</p>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs text-muted-foreground"><ShieldCheck className="h-4 w-4 text-primary" /> {copyText('support.supportAccessIsLimitedToSupportTickets')}</div>
      </header>

      <section aria-label={copyText('support.supportQueueOverview')} className="grid grid-cols-2 overflow-hidden rounded-xl border border-border bg-card lg:grid-cols-4">
        <Metric label={copyText('support.openCases')} value={counts.open} icon={<LifeBuoy className="h-4 w-4" />} />
        <Metric label={copyText('support.awaitingSupport')} value={counts.awaiting} icon={<Clock3 className="h-4 w-4" />} />
        <Metric label={copyText('support.escalated')} value={counts.escalated} icon={<AlertTriangle className="h-4 w-4" />} />
        <Metric label={copyText('support.highPriority')} value={counts.urgent} icon={<ShieldCheck className="h-4 w-4" />} />
      </section>

      <section className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex flex-col gap-3 border-b border-border p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-sm"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={copyText('support.searchTicketPersonOrReference')} className="h-10 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10" /></div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <label className="sr-only" htmlFor="support-status-filter">{copyText('workspace.filterByStatus')}</label>
            <select id="support-status-filter" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none focus:border-primary"><option value="all">{copyText('common.allStatuses')}</option>{STATUSES.map((status) => <option key={status} value={status}>{STATUS_LABELS[status]}</option>)}</select>
            <label className="sr-only" htmlFor="support-department-filter">{copyText('support.filterByCategory')}</label>
            <select id="support-department-filter" value={departmentFilter} onChange={(event) => setDepartmentFilter(event.target.value)} className="h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none focus:border-primary"><option value="all">{copyText('common.allCategories')}</option>{departments.map((department) => <option key={department} value={department}>{departmentLabel(copyText, department)}</option>)}</select>
          </div>
        </div>

        {error && <div role="alert" className="border-b border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive">{error}</div>}

        <div className="hidden overflow-x-auto lg:block">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/35 text-xs text-muted-foreground"><tr><th className="px-5 py-3 font-medium">{copyText('support.request')}</th><th className="px-5 py-3 font-medium">{copyText('support.requester')}</th><th className="px-5 py-3 font-medium">{copyText('common.category')}</th><th className="px-5 py-3 font-medium">{copyText('common.priority')}</th><th className="px-5 py-3 font-medium">{copyText('common.status')}</th><th className="px-5 py-3 font-medium">{copyText('common.updated')}</th><th className="px-4 py-3" /></tr></thead>
            <tbody className="divide-y divide-border">
              {filtered.map((ticket) => <tr key={ticket.id} className="transition-colors hover:bg-muted/20">
                <td className="max-w-[360px] px-5 py-4"><Link href={`/support/tickets/${ticket.id}`} className="block truncate font-semibold hover:text-primary">{ticket.subject}</Link><p className="mt-1 text-xs text-muted-foreground">{ticket.reference} <span className="mx-1">·</span> {copyText('support.messageCount', { count: ticket.messageCount })}</p></td>
                <td className="px-5 py-4"><p className="font-medium">{ticket.requester.fullName || copyText('support.requester')}</p><p className="text-xs capitalize text-muted-foreground">{ticket.requester.role}{ticket.assignedTo ? copyText('support.assignedToValue', { value: ticket.assignedTo }) : ''}</p></td>
                <td className="px-5 py-4 text-muted-foreground">{departmentLabel(copyText, ticket.department)}</td>
                <td className="px-5 py-4"><span className={cn('text-xs font-semibold capitalize', PRIORITY_TONES[ticket.priority])}>{supportPriority(copyText, ticket.priority)}</span></td>
                <td className="px-5 py-4"><StatusSelect ticket={ticket} disabled={updatingId === ticket.id} onChange={(status) => void updateStatus(ticket.id, status)} /></td>
                <td className="px-5 py-4 text-xs tabular-nums text-muted-foreground">{new Date(ticket.updatedAt).toLocaleDateString(regionTag, { day: 'numeric', month: 'short' })}</td>
                <td className="px-4 py-4 text-right"><Link href={`/support/tickets/${ticket.id}`} aria-label={copyText('support.openValue', { value: ticket.reference })}><ArrowRight className="ml-auto h-4 w-4 text-muted-foreground" /></Link></td>
              </tr>)}
            </tbody>
          </table>
        </div>

        <div className="divide-y divide-border lg:hidden">
          {filtered.map((ticket) => <article key={ticket.id} className="space-y-3 p-4">
            <div className="flex items-start justify-between gap-3"><div className="min-w-0"><Link href={`/support/tickets/${ticket.id}`} className="line-clamp-2 text-sm font-semibold hover:text-primary">{ticket.subject}</Link><p className="mt-1 truncate text-xs text-muted-foreground">{ticket.reference} · {ticket.requester.fullName || copyText('support.requester')}</p></div><span className={cn('shrink-0 rounded-md px-2 py-1 text-[10px] font-medium', STATUS_TONES[ticket.status] ?? STATUS_TONES.closed)}>{STATUS_LABELS[ticket.status] ?? ticket.status}</span></div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground"><span>{departmentLabel(copyText, ticket.department)}</span><span className={cn('font-semibold capitalize', PRIORITY_TONES[ticket.priority])}>{copyText('common.priority')} · {supportPriority(copyText, ticket.priority)}</span><span>{copyText('support.messageCount', { count: ticket.messageCount })}</span></div>
            <StatusSelect ticket={ticket} disabled={updatingId === ticket.id} onChange={(status) => void updateStatus(ticket.id, status)} fullWidth />
          </article>)}
        </div>

        {!filtered.length && <div className="px-6 py-16 text-center"><LifeBuoy className="mx-auto h-6 w-6 text-muted-foreground/60" /><p className="mt-3 text-sm font-medium">{copyText('support.noSupportCasesMatchTheseFilters')}</p><p className="mt-1 text-xs text-muted-foreground">{copyText('support.tryADifferentStatusCategoryOrSearchPhrase')}</p></div>}
      </section>
    </main>
  );
}

function Metric({ label, value, icon }: { label: string; value: number; icon: ReactNode }) {
  return <div className="flex items-center gap-3 border-b border-border px-4 py-3 last:border-b-0 sm:px-5 lg:border-b-0 lg:border-r lg:last:border-r-0"><span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-muted text-muted-foreground">{icon}</span><div><p className="text-lg font-semibold tabular-nums">{value}</p><p className="text-xs text-muted-foreground">{label}</p></div></div>;
}

function StatusSelect({ ticket, disabled, onChange, fullWidth }: { ticket: SupportTicket; disabled: boolean; onChange: (status: string) => void; fullWidth?: boolean }) {
  const copyText = useTranslations();
  const STATUS_LABELS = supportStatuses(copyText, true);

  return <select aria-label={copyText('support.updateStatusForValue', { value: ticket.reference })} disabled={disabled} value={ticket.status} onChange={(event) => onChange(event.target.value)} className={cn('rounded-md border-0 px-2.5 py-1.5 text-xs font-medium outline-none ring-1 ring-inset ring-border disabled:opacity-60', STATUS_TONES[ticket.status] ?? STATUS_TONES.closed, fullWidth && 'h-10 w-full border border-input bg-background px-3 text-sm')}>
    {STATUSES.map((status) => <option key={status} value={status}>{STATUS_LABELS[status]}</option>)}
  </select>;
}
