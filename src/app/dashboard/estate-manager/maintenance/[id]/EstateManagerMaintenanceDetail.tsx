'use client';

import { useTranslations, useLocale } from 'next-intl';
import { useMemo, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle, ArrowLeft, Building2, CalendarClock, CheckCircle2, Clock3, Coins, FileText,
  Image, LoaderCircle, MessageSquareText, Plus, RefreshCw, Send, UserRound, Wrench,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import MaintenanceNavigation from '../MaintenanceNavigation';

type Status = 'open' | 'assigned' | 'in_progress' | 'resolved' | 'closed';
type Ticket = {
  id: string;
  reference: string | null;
  title: string;
  description: string | null;
  category: string;
  subcategory: string | null;
  priority: 'urgent' | 'high' | 'medium' | 'low';
  status: Status;
  resolutionNote: string | null;
  resolvedAt: string | null;
  closedAt: string | null;
  startedAt: string | null;
  ongoing: boolean | null;
  affectsOthers: boolean | null;
  visibleDamage: boolean | null;
  additionalInstructions: string | null;
  acknowledgementDueAt: string | null;
  assessmentDueAt: string | null;
  dispatchDueAt: string | null;
  arrivalDueAt: string | null;
  resolutionDueAt: string | null;
  preferredAppointmentAt: string | null;
  scheduledAppointmentAt: string | null;
  createdAt: string;
  updatedAt: string;
  photoUrls: string[];
  evidence: { id: string; fileName: string; mimeType: string; sizeBytes: number; createdAt: string }[];
  listing: { id: string; title: string; address: string | null; area: string | null; state: string | null } | null;
  space: { id: string; identifier: string | null; property: { id: string; name: string; address: string | null } } | null;
  unit: { id: string; unitNumber: string } | null;
  tenant: { id: string; fullName: string | null; email: string; avatarUrl: string | null } | null;
  raisedByUser: { id: string; fullName: string | null } | null;
  assignedTo: string | null;
  assignedToUser: { id: string; fullName: string | null; avatarUrl: string | null } | null;
  org: { id: string; name: string } | null;
  permissions: { assign: boolean; update: boolean; resolve: boolean };
};

type Activity = {
  id: string;
  kind: string;
  message: string | null;
  fromStatus: Status | null;
  toStatus: Status | null;
  createdAt: string;
  actorName: string | null;
};

type Assignee = { id: string; fullName: string | null };
type Contractor = { id: string; businessName: string; verifiedAt: string | null; serviceCategories: string[] };
type Quote = { id: string; contractorId: string | null; contractorName: string; amount: string | number; labourBreakdown: string | number | null; materialsBreakdown: string | number | null; additionalCosts: string | number | null; validUntil: string | null; status: string; decisionNote: string | null };
type WorkOrder = { id: string; reference: string; title: string; scopeOfWork: string; status: string; approvalStatus: string; scheduledAt: string | null; assignedStaffId: string | null; estimatedCost: string | number | null; approvedBudget: string | number | null; actualLabourCost: string | number | null; materialCost: string | number | null; additionalCosts: string | number | null; finalCost: string | number | null; invoiceReference: string | null; completionReport: string | null; contractor: { id: string; businessName: string; verifiedAt: string | null } | null; quotes: Quote[] };

const transitions: Record<Status, Status[]> = {
  open: ['assigned', 'in_progress'],
  assigned: ['in_progress', 'open'],
  in_progress: ['resolved', 'assigned'],
  resolved: ['in_progress'],
  closed: [],
};

const statusLabels: Record<Status, string> = {
  open: 'New', assigned: 'Assigned', in_progress: 'In progress', resolved: 'Awaiting verification', closed: 'Closed',
};

const statusStyle: Record<Status, string> = {
  open: 'bg-amber-50 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200',
  assigned: 'bg-sky-50 text-sky-900 dark:bg-sky-500/10 dark:text-sky-200',
  in_progress: 'bg-emerald-50 text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200',
  resolved: 'bg-teal-50 text-teal-900 dark:bg-teal-500/10 dark:text-teal-200',
  closed: 'bg-zinc-100 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200',
};

const priorityLabels = { urgent: 'Urgent', high: 'High', medium: 'Routine', low: 'Low' };
const priorityStyles = {
  urgent: 'bg-rose-50 text-rose-900 dark:bg-rose-500/10 dark:text-rose-200',
  high: 'bg-amber-50 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200',
  medium: 'bg-sky-50 text-sky-900 dark:bg-sky-500/10 dark:text-sky-200',
  low: 'bg-zinc-100 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200',
};

const controlClass = 'h-9 rounded-md border border-input bg-white px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring dark:bg-zinc-900';

function formatDate(value: string | null | undefined) {
  if (!value) return 'Not recorded';
  return new Date(value).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' });
}

function asDateTimeInput(value: string | null) {
  if (!value) return '';
  const date = new Date(value);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function titleize(value: string) {
  return value.replaceAll('_', ' ').replace(/\b\w/g, (character) => character.toUpperCase());
}

function Panel({ title, icon: Icon, children, action }: { title: string; icon: LucideIcon; children: ReactNode; action?: ReactNode }) {
  return <section className="rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"><div className="flex items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800"><h2 className="flex items-center gap-2 text-sm font-semibold text-foreground"><Icon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />{title}</h2>{action}</div><div className="p-4">{children}</div></section>;
}

export default function EstateManagerMaintenanceDetail() {
  const copyText = useTranslations();
  const regionTag = useLocale() + '-NG';

  const params = useParams<{ id: string }>();
  const ticketId = params.id;
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [operation, setOperation] = useState<'status' | 'assignment' | 'visit' | 'message' | 'work-order-create' | `work-order-${string}` | `quote-${string}` | null>(null);
  const [actionError, setActionError] = useState('');
  const [nextStatus, setNextStatus] = useState<Status | ''>('');
  const [statusReason, setStatusReason] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [visitAt, setVisitAt] = useState<string | null | undefined>(undefined);
  const [message, setMessage] = useState('');
  const [internalNote, setInternalNote] = useState(true);
  const [showWorkOrderForm, setShowWorkOrderForm] = useState(false);
  const [workOrderTitle, setWorkOrderTitle] = useState('');
  const [workOrderScope, setWorkOrderScope] = useState('');
  const [workOrderCost, setWorkOrderCost] = useState('');
  const [workOrderScheduledAt, setWorkOrderScheduledAt] = useState('');
  const [workOrderStaff, setWorkOrderStaff] = useState('');
  const [visitDrafts, setVisitDrafts] = useState<Record<string, string>>({});
  const [workOrderContractor, setWorkOrderContractor] = useState('');
  const [emergencyAuthorised, setEmergencyAuthorised] = useState(false);
  const [emergencyReason, setEmergencyReason] = useState('');
  const [quoteDraft, setQuoteDraft] = useState<Record<string, { contractorId: string; contractorName: string; amount: string }>>({});

  const ticketQuery = useQuery({
    queryKey: ['maintenance-detail', ticketId],
    queryFn: async () => {
      const response = await fetch(`/api/maintenance/${ticketId}`, { cache: 'no-store' });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || 'This request could not be loaded');
      return json.data as Ticket;
    },
    enabled: !!ticketId,
  });

  const activitiesQuery = useQuery({
    queryKey: ['maintenance-activities', ticketId],
    queryFn: async () => {
      const response = await fetch(`/api/maintenance/${ticketId}/activities`, { cache: 'no-store' });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || 'Activity history could not be loaded');
      return json.activities as Activity[];
    },
    enabled: !!ticketId,
  });

  const assigneesQuery = useQuery({
    queryKey: ['maintenance-assignees', ticketId],
    queryFn: async () => {
      const response = await fetch(`/api/maintenance/options?ticketId=${encodeURIComponent(ticketId)}`, { cache: 'no-store' });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || 'Team members could not be loaded');
      return json.data.assignees as Assignee[];
    },
    enabled: !!ticketId,
  });

  const workOrdersQuery = useQuery({
    queryKey: ['maintenance-work-orders', ticketId],
    queryFn: async () => {
      const response = await fetch(`/api/maintenance/${ticketId}/work-orders`, { cache: 'no-store' });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || 'Repair work orders could not be loaded');
      return json.data as WorkOrder[];
    },
    enabled: !!ticketId,
  });

  const ticket = ticketQuery.data;
  const activityItems = activitiesQuery.data ?? [];
  const contractorsQuery = useQuery({
    queryKey: ['maintenance-contractors', ticket?.category],
    queryFn: async () => {
      const response = await fetch(`/api/maintenance/contractors?category=${encodeURIComponent(ticket?.category ?? '')}`, { cache: 'no-store' });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || 'Contractors could not be loaded');
      return json.data as Contractor[];
    },
    enabled: !!ticket && ticket.permissions.update,
  });

  const availableTransitions = useMemo(() => ticket ? transitions[ticket.status].filter((status) => status === 'resolved' ? ticket.permissions.resolve : ticket.permissions.update) : [], [ticket]);
  const unitName = ticket?.space?.identifier ?? ticket?.unit?.unitNumber ?? null;
  const propertyName = ticket?.space?.property.name ?? ticket?.listing?.title ?? 'Property not recorded';

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['maintenance-detail', ticketId] }),
      queryClient.invalidateQueries({ queryKey: ['maintenance-activities', ticketId] }),
      queryClient.invalidateQueries({ queryKey: ['maintenance-work-orders', ticketId] }),
      queryClient.invalidateQueries({ queryKey: ['estate-manager-maintenance'] }),
    ]);
  };

  const createWorkOrder = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await runAction('work-order-create', async () => {
      const response = await fetch(`/api/maintenance/${ticketId}/work-orders`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        title: workOrderTitle.trim(), scopeOfWork: workOrderScope.trim(), estimatedCost: workOrderCost ? Number(workOrderCost) : null,
        contractorId: workOrderContractor || null,
        scheduledAt: workOrderScheduledAt ? new Date(workOrderScheduledAt).toISOString() : null,
        assignedStaffId: workOrderStaff || null,
        emergencyAuthorised, ...(emergencyAuthorised ? { emergencyAuthorisationReason: emergencyReason.trim() } : {}),
      }) });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || 'Work order could not be created');
      setWorkOrderTitle(''); setWorkOrderScope(''); setWorkOrderCost(''); setWorkOrderContractor(''); setWorkOrderScheduledAt(''); setWorkOrderStaff(''); setEmergencyAuthorised(false); setEmergencyReason(''); setShowWorkOrderForm(false);
      toast({ title: 'Work order created', description: `${json.data.reference} is linked to this request.` });
    });
  };

  const updateWorkOrder = async (workOrderId: string, body: Record<string, unknown>) => runAction(`work-order-${workOrderId}`, async () => {
    const response = await fetch(`/api/maintenance/work-orders/${workOrderId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const json = await response.json();
    if (!response.ok) throw new Error(json.error || 'Work order could not be updated');
    toast({ title: 'Work order updated' });
  });

  const addQuote = async (workOrderId: string) => {
    const draft = quoteDraft[workOrderId];
    if (!draft?.amount) return;
    await runAction(`quote-${workOrderId}`, async () => {
      const response = await fetch(`/api/maintenance/work-orders/${workOrderId}/quotes`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contractorId: draft.contractorId || null, ...(draft.contractorId ? {} : { contractorName: draft.contractorName.trim() }), amount: Number(draft.amount) }) });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || 'Quote could not be recorded');
      setQuoteDraft((current) => ({ ...current, [workOrderId]: { contractorId: '', contractorName: '', amount: '' } }));
      toast({ title: 'Quote recorded' });
    });
  };

  const decideQuote = async (workOrderId: string, quoteId: string) => runAction(`quote-${workOrderId}`, async () => {
    const response = await fetch(`/api/maintenance/work-orders/${workOrderId}/quotes/${quoteId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ decision: 'accepted' }) });
    const json = await response.json();
    if (!response.ok) throw new Error(json.error || 'Quote could not be selected');
    toast({ title: json.data.status === 'accepted' ? 'Quote selected' : 'Quote decision saved' });
  });

  const saveWorkOrderCosts = async (event: FormEvent<HTMLFormElement>, workOrderId: string) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const amount = (key: string) => String(form.get(key) ?? '').trim() === '' ? null : Number(form.get(key));
    await updateWorkOrder(workOrderId, {
      actualLabourCost: amount('labour'), materialCost: amount('materials'), additionalCosts: amount('additional'),
      finalCost: amount('final'), invoiceReference: String(form.get('invoice') ?? '').trim() || null,
    });
  };

  const patchTicket = async (body: Record<string, unknown>) => {
    const response = await fetch(`/api/maintenance/${ticketId}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    const json = await response.json();
    if (!response.ok) throw new Error(json.error || 'This update could not be saved');
  };

  const runAction = async (kind: NonNullable<typeof operation>, action: () => Promise<void>) => {
    setOperation(kind); setActionError('');
    try { await action(); await refresh(); }
    catch (error) { setActionError(error instanceof Error ? error.message : 'The update could not be saved. Please try again.'); }
    finally { setOperation(null); }
  };

  const updateStatus = async () => {
    if (!ticket || !nextStatus) return;
    if (nextStatus === 'resolved' && !window.confirm('Mark the repair as complete and ask the tenant to verify it?')) return;
    await runAction('status', async () => {
      const response = await fetch(`/api/maintenance/${ticketId}/status`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus, ...(statusReason.trim() ? { reason: statusReason.trim() } : {}) }),
      });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || 'Status could not be updated');
      setNextStatus(''); setStatusReason('');
      toast({ title: 'Status updated', description: `Request moved to ${statusLabels[nextStatus]}.` });
    });
  };

  const scheduleVisit = async () => runAction('visit', async () => {
    await patchTicket({ scheduledAppointmentAt: visitAt ? new Date(visitAt).toISOString() : null });
    toast({ title: 'Visit schedule updated', description: 'The tenant was notified about the appointment change.' });
    setVisitAt(undefined);
  });

  const selectedAssigneeId = assigneeId === 'unassign' ? null : assigneeId || ticket?.assignedTo || null;
  const saveAssignment = async () => runAction('assignment', async () => {
    await patchTicket({ assignedTo: selectedAssigneeId });
    setAssigneeId('');
    toast({ title: 'Assignment updated', description: 'The change was recorded in the request history.' });
  });

  const addActivity = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!message.trim()) return;
    await runAction('message', async () => {
      const response = await fetch(`/api/maintenance/${ticketId}/activities`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: internalNote ? 'internal_note' : 'comment', message: message.trim() }),
      });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || 'Your update could not be posted');
      setMessage('');
      toast({ title: internalNote ? 'Internal note added' : 'Tenant update sent', description: 'The request history has been updated.' });
    });
  };

  if (ticketQuery.isLoading) return <main className="mx-auto w-full max-w-[1400px] space-y-5 px-4 py-5 sm:px-6 lg:px-8"><Skeleton className="h-20 w-full" /><div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(300px,0.8fr)]"><Skeleton className="h-[480px]" /><Skeleton className="h-[480px]" /></div></main>;
  if (ticketQuery.isError || !ticket) return <main className="mx-auto w-full max-w-[1400px] space-y-4 px-4 py-5 sm:px-6 lg:px-8"><Link href="/dashboard/estate-manager/maintenance" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" aria-hidden="true" />{copyText('navigation.maintenanceRequests')}</Link><div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-5 dark:border-rose-900 dark:bg-rose-950/30"><h1 className="font-semibold text-rose-900 dark:text-rose-200">Request unavailable</h1><p className="mt-1 text-sm text-rose-800 dark:text-rose-300">{ticketQuery.error?.message ?? 'This maintenance request could not be found.'}</p><Button variant="outline" className="mt-3" onClick={() => ticketQuery.refetch()}><RefreshCw className="h-4 w-4" aria-hidden="true" />{copyText('common.tryAgain')}</Button></div></main>;

  return (
    <main className="mx-auto w-full max-w-[1400px] space-y-5 px-4 py-5 sm:px-6 lg:px-8">
      <PageHeader
        title={ticket.title}
        description={`${ticket.reference ?? ticket.id} · ${propertyName}${unitName ? ` · ${unitName}` : ''}`}
        actions={<><Link href="/dashboard/estate-manager/maintenance" className="inline-flex h-9 items-center gap-2 rounded-md border border-zinc-300 bg-white px-3 text-sm font-medium text-foreground hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:hover:bg-zinc-800"><ArrowLeft className="h-4 w-4" aria-hidden="true" />{copyText('navigation.requests')}</Link><Link href="/dashboard/estate-manager/messages" className="inline-flex h-9 items-center gap-2 rounded-md border border-zinc-300 bg-white px-3 text-sm font-medium text-foreground hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:hover:bg-zinc-800"><MessageSquareText className="h-4 w-4" aria-hidden="true" />Open inbox</Link></>}
      />
      <MaintenanceNavigation />

      {ticket.priority === 'urgent' && <div role="status" className="flex gap-3 rounded-lg border border-rose-300 bg-rose-50 px-4 py-3 text-rose-950 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-100"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /><div><p className="text-sm font-semibold">Urgent priority request</p><p className="mt-0.5 text-xs">Keep response and incident updates recorded in the request history.</p></div></div>}
      {actionError && <div role="alert" className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200">{actionError}</div>}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(300px,0.8fr)]">
        <div className="space-y-4">
          <section className="rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex flex-wrap items-center gap-2 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
              <span className={cn('rounded-full px-2.5 py-1 text-xs font-semibold', statusStyle[ticket.status])}>{statusLabels[ticket.status]}</span>
              <span className={cn('rounded-full px-2.5 py-1 text-xs font-semibold', priorityStyles[ticket.priority])}>{ticket.priority === 'urgent' && <AlertTriangle className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />}{priorityLabels[ticket.priority]} priority</span>
              <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">{titleize(ticket.subcategory ?? ticket.category)}</span>
              <span className="ml-auto text-xs text-muted-foreground">Reported {formatDate(ticket.createdAt)}</span>
            </div>
            <div className="space-y-4 p-4">
              <div><h2 className="text-sm font-semibold text-foreground">Reported issue</h2><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">{ticket.description || 'No description was provided.'}</p></div>
              {ticket.additionalInstructions && <div className="rounded-md bg-zinc-50 p-3 dark:bg-zinc-950/50"><h3 className="text-xs font-semibold text-foreground">Access instructions</h3><p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{ticket.additionalInstructions}</p></div>}
              <div className="grid gap-3 border-t border-zinc-200 pt-4 sm:grid-cols-2 dark:border-zinc-800">
                <Fact label={copyText('common.property')} value={propertyName} icon={Building2} />
                <Fact label="Unit / space" value={unitName ?? 'Property level'} icon={Wrench} />
                <Fact label="Reported by" value={ticket.tenant?.fullName ?? ticket.raisedByUser?.fullName ?? 'Not recorded'} icon={UserRound} />
                <Fact label="Reporter type" value={ticket.tenant ? 'Tenant' : 'Estate management'} icon={UserRound} />
                <Fact label="First reported" value={formatDate(ticket.startedAt)} icon={Clock3} />
                <Fact label={copyText('common.lastUpdated')} value={formatDate(ticket.updatedAt)} icon={RefreshCw} />
                <Fact label="Response target" value={formatDate(ticket.resolutionDueAt)} icon={CalendarClock} />
                <Fact label="Tenant preferred visit" value={formatDate(ticket.preferredAppointmentAt)} icon={CalendarClock} />
                <Fact label="Scheduled visit" value={formatDate(ticket.scheduledAppointmentAt)} icon={CalendarClock} />
              </div>
              {(ticket.affectsOthers !== null || ticket.visibleDamage !== null || ticket.ongoing !== null) && <div className="flex flex-wrap gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">{ticket.ongoing !== null && <Signal label={ticket.ongoing ? 'Issue is ongoing' : 'Issue is intermittent'} />}{ticket.affectsOthers !== null && <Signal label={ticket.affectsOthers ? 'Affects other occupants' : 'No other occupants affected'} />}{ticket.visibleDamage !== null && <Signal label={ticket.visibleDamage ? 'Visible damage reported' : 'No visible damage reported'} />}</div>}
            </div>
          </section>

          <Panel title="Reported evidence" icon={Image}>
            {ticket.photoUrls.length === 0 && ticket.evidence.length === 0 ? <p className="text-sm text-muted-foreground">No evidence was attached to this request.</p> : <div className="grid gap-3 sm:grid-cols-2">
              {ticket.photoUrls.map((url, index) => <a key={url} href={url} target="_blank" rel="noreferrer" className="group overflow-hidden rounded-md border border-zinc-200 dark:border-zinc-800"><img src={url} alt={`Reported maintenance evidence ${index + 1}`} className="aspect-video w-full object-cover transition-transform group-hover:scale-[1.02]" /><span className="block px-3 py-2 text-xs text-muted-foreground">Submitted photo {index + 1}</span></a>)}
              {ticket.evidence.map((item) => <div key={item.id} className="flex items-center gap-3 rounded-md border border-zinc-200 px-3 py-2.5 dark:border-zinc-800"><FileText className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" /><div className="min-w-0"><p className="truncate text-sm font-medium text-foreground">{item.fileName}</p><p className="text-xs text-muted-foreground">{item.mimeType} · {(item.sizeBytes / 1024).toFixed(0)} KB</p></div></div>)}
            </div>}
          </Panel>

          <Panel title="Request history" icon={Clock3} action={activitiesQuery.isFetching ? <LoaderCircle className="h-4 w-4 animate-spin text-muted-foreground" aria-label="Refreshing activity" /> : undefined}>
            {activitiesQuery.isError ? <div role="alert" className="text-sm text-rose-700 dark:text-rose-300">{activitiesQuery.error.message}<Button variant="ghost" size="sm" className="ml-2" onClick={() => activitiesQuery.refetch()}>{copyText('common.retry')}</Button></div> : activitiesQuery.isLoading ? <div className="space-y-3"><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-4/5" /></div> : activityItems.length === 0 ? <p className="text-sm text-muted-foreground">No activity has been recorded yet.</p> : <ol className="space-y-4">{activityItems.map((item) => <li key={item.id} className="relative flex gap-3"><span className="mt-1 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"><ActivityIcon kind={item.kind} /></span><div className="min-w-0 flex-1"><div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1"><p className="text-sm font-medium text-foreground">{activityTitle(item)}</p><time className="text-[11px] text-muted-foreground">{formatDate(item.createdAt)}</time></div>{item.message && <p className={cn('mt-1 whitespace-pre-wrap text-sm', item.kind === 'internal_note' ? 'rounded-md bg-amber-50 p-2 text-amber-950 dark:bg-amber-500/10 dark:text-amber-100' : 'text-muted-foreground')}>{item.message}{item.kind === 'internal_note' && <span className="ml-2 text-[10px] font-semibold uppercase">Internal</span>}</p>}<p className="mt-1 text-[11px] text-muted-foreground">{item.actorName ?? copyText('navigation.system')}</p></div></li>)}</ol>}
          </Panel>

          <Panel title="Repair work orders" icon={Wrench} action={ticket.permissions.update ? <Button size="sm" variant="outline" onClick={() => setShowWorkOrderForm((value) => !value)}><Plus className="h-4 w-4" aria-hidden="true" />Create</Button> : undefined}>
            {showWorkOrderForm && <form onSubmit={createWorkOrder} className="mb-4 space-y-3 rounded-md border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-950/40">
              <p className="text-xs text-muted-foreground">A work order authorises a repair and remains separate from the reported request.</p>
              <div><label htmlFor="work-order-title" className="mb-1 block text-xs font-medium">Work order title</label><Input id="work-order-title" required minLength={3} maxLength={200} value={workOrderTitle} onChange={(event) => setWorkOrderTitle(event.target.value)} placeholder="Repair leaking kitchen tap" /></div>
              <div><label htmlFor="work-order-scope" className="mb-1 block text-xs font-medium">Scope of work</label><textarea id="work-order-scope" required minLength={10} maxLength={5000} rows={3} value={workOrderScope} onChange={(event) => setWorkOrderScope(event.target.value)} className="w-full rounded-md border border-input bg-white px-3 py-2 text-sm dark:bg-zinc-900" placeholder="Describe the authorised repair" /></div>
              <div className="grid gap-3 sm:grid-cols-2"><div><label htmlFor="work-order-contractor" className="mb-1 block text-xs font-medium">Verified contractor</label><select id="work-order-contractor" className={cn(controlClass, 'w-full')} value={workOrderContractor} onChange={(event) => setWorkOrderContractor(event.target.value)}><option value="">No contractor assigned</option>{(contractorsQuery.data ?? []).filter((item) => item.verifiedAt).map((item) => <option key={item.id} value={item.id}>{item.businessName}</option>)}</select>{contractorsQuery.isError && <p className="mt-1 text-xs text-rose-700">{contractorsQuery.error.message}</p>}</div><div><label htmlFor="work-order-staff" className="mb-1 block text-xs font-medium">Internal technician</label><select id="work-order-staff" className={cn(controlClass, 'w-full')} value={workOrderStaff} onChange={(event) => setWorkOrderStaff(event.target.value)}><option value="">No technician assigned</option>{(assigneesQuery.data ?? []).map((person) => <option key={person.id} value={person.id}>{person.fullName ?? copyText('workspace.teamMember')}</option>)}</select></div><div><label htmlFor="work-order-estimate" className="mb-1 block text-xs font-medium">Estimated cost (₦)</label><Input id="work-order-estimate" type="number" min="0" step="0.01" value={workOrderCost} onChange={(event) => setWorkOrderCost(event.target.value)} placeholder={copyText('common.optional')} /></div><div><label htmlFor="work-order-scheduled-at" className="mb-1 block text-xs font-medium">Contractor visit</label><Input id="work-order-scheduled-at" type="datetime-local" value={workOrderScheduledAt} onChange={(event) => setWorkOrderScheduledAt(event.target.value)} /></div></div>
              {ticket.priority === 'urgent' && <div className="rounded-md border border-rose-200 bg-rose-50 p-3 dark:border-rose-900 dark:bg-rose-950/30"><label className="inline-flex items-start gap-2 text-xs font-medium text-rose-950 dark:text-rose-100"><input type="checkbox" checked={emergencyAuthorised} onChange={(event) => setEmergencyAuthorised(event.target.checked)} className="mt-0.5 h-4 w-4" />Record emergency authorisation to proceed outside the standard approval queue.</label>{emergencyAuthorised && <label htmlFor="emergency-reason" className="mt-2 block text-xs font-medium text-rose-950 dark:text-rose-100">Authorisation reason<Input id="emergency-reason" required minLength={5} maxLength={1000} value={emergencyReason} onChange={(event) => setEmergencyReason(event.target.value)} className="mt-1" placeholder="Explain the immediate risk and why normal approval cannot wait" /></label>}</div>}
              {actionError && operation === 'work-order-create' && <p role="alert" className="text-xs text-rose-700">{actionError}</p>}
              <div className="flex justify-end gap-2"><Button type="button" size="sm" variant="ghost" onClick={() => setShowWorkOrderForm(false)}>{copyText('common.cancel')}</Button><Button type="submit" size="sm" disabled={operation === 'work-order-create'}>{operation === 'work-order-create' ? copyText('common.creating') : 'Create work order'}</Button></div>
            </form>}
            {workOrdersQuery.isError ? <div role="alert" className="text-sm text-rose-700 dark:text-rose-300">{workOrdersQuery.error.message}<Button variant="ghost" size="sm" className="ml-2" onClick={() => workOrdersQuery.refetch()}>{copyText('common.retry')}</Button></div> : workOrdersQuery.isLoading ? <div className="space-y-2"><Skeleton className="h-20 w-full" /><Skeleton className="h-20 w-full" /></div> : workOrdersQuery.data?.length ? <div className="space-y-3">{workOrdersQuery.data.map((workOrder) => <article key={workOrder.id} className="rounded-md border border-zinc-200 p-3 dark:border-zinc-800">
              <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="font-mono text-[10px] text-muted-foreground">{workOrder.reference}</p><h3 className="mt-0.5 text-sm font-semibold">{workOrder.title}</h3></div><span className="rounded-full bg-zinc-100 px-2 py-1 text-[10px] font-semibold dark:bg-zinc-800">{titleize(workOrder.status)}{workOrder.approvalStatus === 'pending' ? ' · Approval pending' : ''}</span></div>
              <p className="mt-2 whitespace-pre-wrap text-xs text-muted-foreground">{workOrder.scopeOfWork}</p>
              <div className="mt-3 grid gap-x-4 gap-y-2 text-xs sm:grid-cols-2"><p><span className="text-muted-foreground">Contractor</span><br /><span className="font-medium">{workOrder.contractor?.businessName ?? copyText('common.notAssigned')}</span></p><p><span className="text-muted-foreground">{copyText('common.scheduled')}</span><br /><span className="font-medium">{formatDate(workOrder.scheduledAt)}</span></p><p><span className="text-muted-foreground">Estimate / approved</span><br /><span className="font-medium">{workOrder.estimatedCost == null ? copyText('common.notRecorded') : `₦${Number(workOrder.estimatedCost).toLocaleString(regionTag)}`}{workOrder.approvedBudget != null ? ` / ₦${Number(workOrder.approvedBudget).toLocaleString(regionTag)}` : ''}</span></p><p><span className="text-muted-foreground">Final cost</span><br /><span className="font-medium">{workOrder.finalCost == null ? copyText('common.notRecorded') : `₦${Number(workOrder.finalCost).toLocaleString(regionTag)}`}{workOrder.invoiceReference ? ` · ${workOrder.invoiceReference}` : ''}</span></p></div>
              {workOrder.completionReport && <p className="mt-3 rounded bg-emerald-50 p-2 text-xs text-emerald-950 dark:bg-emerald-500/10 dark:text-emerald-100">{workOrder.completionReport}</p>}
              {workOrder.quotes.length > 0 && <div className="mt-3 border-t border-zinc-100 pt-3 dark:border-zinc-800"><p className="mb-2 text-xs font-semibold">Quotes</p><div className="space-y-2">{workOrder.quotes.map((quote) => <div key={quote.id} className="flex flex-wrap items-center justify-between gap-2 text-xs"><span>{quote.contractorName} · ₦{Number(quote.amount).toLocaleString(regionTag)} <span className="text-muted-foreground">({titleize(quote.status)})</span></span>{ticket.permissions.update && quote.status === 'pending' && <Button size="sm" variant="outline" onClick={() => void decideQuote(workOrder.id, quote.id)} disabled={operation === `quote-${workOrder.id}`}>Select quote</Button>}</div>)}</div></div>}
              {ticket.permissions.update && ['draft', 'awaiting_approval', 'approved', 'assigned'].includes(workOrder.status) && <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800"><select className={cn(controlClass, 'h-8 text-xs')} aria-label={`Contractor for ${workOrder.reference}`} value={workOrder.contractor?.id ?? ''} onChange={(event) => void updateWorkOrder(workOrder.id, { contractorId: event.target.value || null })}><option value="">Assign a verified contractor</option>{(contractorsQuery.data ?? []).filter((item) => item.verifiedAt).map((item) => <option key={item.id} value={item.id}>{item.businessName}</option>)}</select><select className={cn(controlClass, 'h-8 text-xs')} aria-label={`Technician for ${workOrder.reference}`} value={workOrder.assignedStaffId ?? ''} onChange={(event) => void updateWorkOrder(workOrder.id, { assignedStaffId: event.target.value || null })}><option value="">Assign a technician</option>{(assigneesQuery.data ?? []).map((person) => <option key={person.id} value={person.id}>{person.fullName ?? copyText('workspace.teamMember')}</option>)}</select>{workOrder.status === 'awaiting_approval' ? <span className="text-[11px] text-amber-700 dark:text-amber-300">Awaiting the authorised landlord approval.</span> : <Button size="sm" variant="outline" disabled={operation === `work-order-${workOrder.id}`} onClick={() => void updateWorkOrder(workOrder.id, { status: workOrder.contractor || workOrder.assignedStaffId ? 'assigned' : 'draft' })}>Save assignment</Button>}</div>}
              {ticket.permissions.update && workOrder.status === 'assigned' && <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800"><label className="min-w-56 flex-1 text-[10px] font-medium text-muted-foreground">Schedule contractor visit<Input type="datetime-local" className="mt-1 h-8" value={visitDrafts[workOrder.id] ?? asDateTimeInput(workOrder.scheduledAt)} onChange={(event) => setVisitDrafts((current) => ({ ...current, [workOrder.id]: event.target.value }))} /></label><Button size="sm" variant="outline" disabled={!visitDrafts[workOrder.id] && !workOrder.scheduledAt || operation === `work-order-${workOrder.id}`} onClick={() => { const value = visitDrafts[workOrder.id] || asDateTimeInput(workOrder.scheduledAt); if (value) void updateWorkOrder(workOrder.id, { scheduledAt: new Date(value).toISOString(), status: 'scheduled' }); }}>Schedule visit</Button><Button size="sm" variant="ghost" disabled={operation === `work-order-${workOrder.id}`} onClick={() => void updateWorkOrder(workOrder.id, { status: 'in_progress' })}>Start now</Button></div>}
              {ticket.permissions.update && workOrder.status === 'approved' && <div className="mt-3 flex justify-end border-t border-zinc-100 pt-3 dark:border-zinc-800"><Button size="sm" variant="outline" disabled={(!workOrder.contractor && !workOrder.assignedStaffId) || operation === `work-order-${workOrder.id}`} onClick={() => void updateWorkOrder(workOrder.id, { status: 'assigned' })}>Confirm assignment</Button></div>}
              {ticket.permissions.update && workOrder.status === 'scheduled' && <div className="mt-3 flex justify-end border-t border-zinc-100 pt-3 dark:border-zinc-800"><Button size="sm" onClick={() => void updateWorkOrder(workOrder.id, { status: 'in_progress' })}>Start work</Button></div>}
              {ticket.permissions.update && workOrder.status === 'on_hold' && <div className="mt-3 flex justify-end border-t border-zinc-100 pt-3 dark:border-zinc-800"><Button size="sm" variant="outline" onClick={() => void updateWorkOrder(workOrder.id, { status: 'in_progress' })}>Resume work</Button></div>}
              {ticket.permissions.update && ['draft', 'approved', 'assigned', 'scheduled', 'in_progress', 'on_hold'].includes(workOrder.status) && <div className="mt-2 flex justify-end"><Button size="sm" variant="ghost" className="text-rose-700" onClick={() => { if (window.confirm(`Cancel ${workOrder.reference}?`)) void updateWorkOrder(workOrder.id, { status: 'cancelled' }); }}>Cancel work order</Button></div>}
              {ticket.permissions.update && ['draft', 'awaiting_approval'].includes(workOrder.status) && <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                <div className="min-w-[220px] flex-1"><label htmlFor={`quote-contractor-${workOrder.id}`} className="mb-1 block text-[10px] font-medium text-muted-foreground">Compare a contractor quote</label><select id={`quote-contractor-${workOrder.id}`} className={cn(controlClass, 'h-8 w-full text-xs')} value={quoteDraft[workOrder.id]?.contractorId ?? ''} onChange={(event) => setQuoteDraft((current) => ({ ...current, [workOrder.id]: { contractorId: event.target.value, contractorName: current[workOrder.id]?.contractorName ?? '', amount: current[workOrder.id]?.amount ?? '' } }))}><option value="">External contractor</option>{(contractorsQuery.data ?? []).map((item) => <option key={item.id} value={item.id}>{item.businessName}</option>)}</select>{!quoteDraft[workOrder.id]?.contractorId && <Input aria-label={`External contractor name for ${workOrder.reference}`} className="mt-1 h-8 text-xs" maxLength={180} placeholder="Contractor name" value={quoteDraft[workOrder.id]?.contractorName ?? ''} onChange={(event) => setQuoteDraft((current) => ({ ...current, [workOrder.id]: { contractorId: '', contractorName: event.target.value, amount: current[workOrder.id]?.amount ?? '' } }))} />}</div>
                <div><label htmlFor={`quote-amount-${workOrder.id}`} className="mb-1 block text-[10px] font-medium text-muted-foreground">Quote (₦)</label><Input id={`quote-amount-${workOrder.id}`} className="h-8 w-28 text-xs" type="number" min="0" step="0.01" value={quoteDraft[workOrder.id]?.amount ?? ''} onChange={(event) => setQuoteDraft((current) => ({ ...current, [workOrder.id]: { contractorId: current[workOrder.id]?.contractorId ?? '', contractorName: current[workOrder.id]?.contractorName ?? '', amount: event.target.value } }))} /></div>
                <Button size="sm" variant="outline" disabled={!quoteDraft[workOrder.id]?.amount || (!quoteDraft[workOrder.id]?.contractorId && !quoteDraft[workOrder.id]?.contractorName?.trim()) || operation === `quote-${workOrder.id}`} onClick={() => void addQuote(workOrder.id)}>Add quote</Button>
              </div>}
              {ticket.permissions.update && !['completed', 'cancelled'].includes(workOrder.status) && <form onSubmit={(event) => void saveWorkOrderCosts(event, workOrder.id)} className="mt-3 grid gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800 sm:grid-cols-5"><label className="text-[10px] font-medium text-muted-foreground">Labour (₦)<Input name="labour" type="number" min="0" step="0.01" defaultValue={workOrder.actualLabourCost ?? ''} className="mt-1 h-8" /></label><label className="text-[10px] font-medium text-muted-foreground">Materials (₦)<Input name="materials" type="number" min="0" step="0.01" defaultValue={workOrder.materialCost ?? ''} className="mt-1 h-8" /></label><label className="text-[10px] font-medium text-muted-foreground">Additional (₦)<Input name="additional" type="number" min="0" step="0.01" defaultValue={workOrder.additionalCosts ?? ''} className="mt-1 h-8" /></label><label className="text-[10px] font-medium text-muted-foreground">Final (₦)<Input name="final" type="number" min="0" step="0.01" defaultValue={workOrder.finalCost ?? ''} className="mt-1 h-8" /></label><label className="text-[10px] font-medium text-muted-foreground">Invoice reference<Input name="invoice" maxLength={200} defaultValue={workOrder.invoiceReference ?? ''} className="mt-1 h-8" /></label><div className="sm:col-span-5"><Button size="sm" variant="outline" type="submit" disabled={operation === `work-order-${workOrder.id}`}>Save cost record</Button></div></form>}
              {ticket.permissions.update && ['in_progress', 'on_hold'].includes(workOrder.status) && <div className="mt-3 flex justify-end border-t border-zinc-100 pt-3 dark:border-zinc-800"><Button size="sm" onClick={() => { const report = window.prompt('Add a completion report (at least 10 characters)', workOrder.completionReport ?? ''); if (report?.trim()) void updateWorkOrder(workOrder.id, { completionReport: report.trim(), status: 'completed' }); }}>Complete work</Button></div>}
              {workOrder.status === 'completed' && <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-3 text-xs text-muted-foreground dark:border-zinc-800"><Coins className="h-4 w-4" aria-hidden="true" />Final cost and invoice reference are recorded here. Work order completion leaves the linked request open for tenant verification.</div>}
            </article>)}</div> : <div className="rounded-md border border-dashed border-zinc-300 p-4 text-center text-sm text-muted-foreground dark:border-zinc-700">No repair work orders are linked to this request yet.</div>}
          </Panel>

          {ticket.permissions.update && <Panel title="Add an update" icon={MessageSquareText}>
            <form onSubmit={addActivity} className="space-y-3">
              <label htmlFor="maintenance-update" className="sr-only">Maintenance update</label>
              <textarea id="maintenance-update" maxLength={3000} rows={3} value={message} onChange={(event) => setMessage(event.target.value)} placeholder={internalNote ? 'Write a private note for the property team' : 'Write an update visible to the tenant'} className="w-full resize-y rounded-md border border-input bg-white px-3 py-2 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring dark:bg-zinc-900" />
              <div className="flex flex-wrap items-center justify-between gap-3"><label className="inline-flex items-center gap-2 text-xs text-muted-foreground"><input type="checkbox" checked={internalNote} onChange={(event) => setInternalNote(event.target.checked)} className="h-4 w-4 rounded border-zinc-300 text-primary focus:ring-primary" />Internal note, visible only to maintenance staff</label><Button type="submit" disabled={!message.trim() || operation === 'message'}><Send className="h-4 w-4" aria-hidden="true" />{internalNote ? 'Add note' : 'Send tenant update'}</Button></div>
            </form>
          </Panel>}
        </div>

        <aside className="space-y-4">
          <Panel title="Workflow" icon={Wrench}>
            <div className="space-y-3">
              <label htmlFor="next-maintenance-status" className="block text-xs font-medium text-foreground">Move request</label>
              {ticket.permissions.update || ticket.permissions.resolve ? <div className="flex gap-2"><select id="next-maintenance-status" className={cn(controlClass, 'min-w-0 flex-1')} value={nextStatus} onChange={(event) => setNextStatus(event.target.value as Status | '')}><option value="">Select next status</option>{availableTransitions.map((value) => <option key={value} value={value}>{statusLabels[value]}</option>)}</select><Button size="sm" disabled={!nextStatus || operation === 'status' || (ticket.status === 'resolved' && nextStatus === 'in_progress' && statusReason.trim().length < 5)} onClick={updateStatus}>{operation === 'status' ? copyText('common.saving') : 'Update'}</Button></div> : <p className="text-xs text-muted-foreground">You can view this request but do not have permission to update its workflow.</p>}
              {ticket.status === 'resolved' && nextStatus === 'in_progress' && <div><label htmlFor="reopen-reason" className="mb-1 block text-xs font-medium text-foreground">Why is this being reopened?</label><Input id="reopen-reason" required minLength={5} value={statusReason} onChange={(event) => setStatusReason(event.target.value)} placeholder="Describe what remains unresolved" /></div>}
              {ticket.status === 'resolved' && <p className="text-xs text-muted-foreground">The tenant confirms completion in their maintenance workspace. A manager cannot close a request on their behalf.</p>}
            </div>
          </Panel>

          {ticket.permissions.assign && <Panel title="Assigned team member" icon={UserRound}>
            {ticket.assignedToUser && <p className="mb-3 text-sm text-muted-foreground">Currently assigned to <span className="font-medium text-foreground">{ticket.assignedToUser.fullName ?? copyText('workspace.teamMember')}</span></p>}
            {assigneesQuery.isError ? <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{assigneesQuery.error.message}</p> : <div className="space-y-2"><label htmlFor="maintenance-assignee" className="sr-only">Assign a maintenance team member</label><select id="maintenance-assignee" className={cn(controlClass, 'w-full')} value={assigneeId || ticket.assignedTo || ''} onChange={(event) => setAssigneeId(event.target.value)} disabled={assigneesQuery.isLoading}><option value="">{assigneesQuery.isLoading ? 'Loading team…' : 'Select a team member'}</option><option value="unassign">Remove assignment</option>{(assigneesQuery.data ?? []).map((person) => <option key={person.id} value={person.id}>{person.fullName ?? copyText('workspace.teamMember')}</option>)}</select><Button variant="outline" className="w-full" disabled={assigneesQuery.isLoading || operation === 'assignment' || selectedAssigneeId === (ticket.assignedTo || null)} onClick={() => void saveAssignment()}>{operation === 'assignment' ? copyText('common.saving') : 'Save assignment'}</Button></div>}
          </Panel>}

          {ticket.permissions.update && <Panel title="Visit coordination" icon={CalendarClock}>
            <p className="mb-3 text-xs text-muted-foreground">Schedule a visit and notify the tenant through the maintenance notification flow.</p>
            <div className="space-y-2"><label htmlFor="maintenance-visit" className="block text-xs font-medium text-foreground">Scheduled visit</label><Input id="maintenance-visit" type="datetime-local" value={visitAt === undefined ? asDateTimeInput(ticket.scheduledAppointmentAt) : visitAt ?? ''} onChange={(event) => setVisitAt(event.target.value)} /><Button variant="outline" className="w-full" disabled={operation === 'visit' || visitAt === undefined || ((visitAt === '' || visitAt === null) && !ticket.scheduledAppointmentAt)} onClick={() => void scheduleVisit()}>{operation === 'visit' ? copyText('common.saving') : visitAt === null || visitAt === '' ? 'Remove visit time' : 'Save visit time'}</Button></div>
          </Panel>}

          <Panel title="Reporter" icon={UserRound}>
            <p className="text-sm font-medium text-foreground">{ticket.tenant?.fullName ?? ticket.raisedByUser?.fullName ?? 'Reporter not recorded'}</p>
            {ticket.tenant?.email && <a href={`mailto:${ticket.tenant.email}`} className="mt-1 block truncate text-xs text-primary hover:underline">{ticket.tenant.email}</a>}
            <p className="mt-2 text-xs text-muted-foreground">{ticket.tenant ? copyText('navigation.tenant') : 'Reported by estate management'}{ticket.org?.name ? ` · ${ticket.org.name}` : ''}</p>
          </Panel>
        </aside>
      </div>
    </main>
  );
}

function Fact({ label, value, icon: Icon }: { label: string; value: string; icon: LucideIcon }) {
  return <div className="flex min-w-0 gap-2.5"><Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" /><div className="min-w-0"><p className="text-[11px] text-muted-foreground">{label}</p><p className="mt-0.5 truncate text-sm font-medium text-foreground">{value}</p></div></div>;
}

function Signal({ label }: { label: string }) {
  return <span className="rounded-md bg-zinc-100 px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">{label}</span>;
}

function ActivityIcon({ kind }: { kind: string }) {
  if (kind === 'status_changed' || kind === 'completion_confirmation') return <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />;
  if (kind === 'visit_scheduled') return <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />;
  if (kind === 'assignment_changed') return <UserRound className="h-3.5 w-3.5" aria-hidden="true" />;
  if (kind === 'internal_note') return <FileText className="h-3.5 w-3.5" aria-hidden="true" />;
  return <MessageSquareText className="h-3.5 w-3.5" aria-hidden="true" />;
}

function activityTitle(item: Activity) {
  if (item.kind === 'status_changed') return `Status changed${item.toStatus ? ` to ${statusLabels[item.toStatus]}` : ''}`;
  if (item.kind === 'submitted') return 'Request submitted';
  if (item.kind === 'assignment_changed') return 'Assignment updated';
  if (item.kind === 'visit_scheduled') return 'Visit schedule updated';
  if (item.kind === 'internal_note') return 'Internal note';
  if (item.kind === 'comment') return 'Tenant-visible update';
  if (item.kind === 'completion_confirmation') return 'Repair confirmed by tenant';
  if (item.kind === 'unresolved_report') return 'Repair reported as unresolved';
  if (item.kind === 'update_request') return 'Additional information requested';
  return titleize(item.kind);
}
