'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Check, Download, FileText, MessageSquare, RefreshCw, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

type Evidence = { id: string; name: string; mimeType: string; sizeBytes: number };
type Activity = { id: string; kind: string; message?: string | null; fromStatus?: string | null; toStatus?: string | null; createdAt: string; actorName?: string | null; actor?: { fullName?: string | null } | null };
export type MaintenanceDetailTicket = {
  id: string; reference: string | null; title: string; description: string; category: string; subcategory: string | null; priority: string; status: string;
  createdAt: string; updatedAt: string; resolvedAt: string | null; closedAt: string | null; startedAt: string | null;
  ongoing: boolean | null; affectsOthers: boolean | null; visibleDamage: boolean | null; preferredAppointmentAt: string | null;
  additionalInstructions: string | null; acknowledgementDueAt: string | null; assessmentDueAt: string | null; dispatchDueAt: string | null; arrivalDueAt: string | null; resolutionDueAt: string | null;
  resolutionNote: string | null; property: string | null; address: string | null; unit: string | null; assignedTo: string | null; organisation: string | null; evidence: Evidence[];
};
const CATEGORY_LABELS: Record<string, string> = { plumbing: 'Plumbing', electrical: 'Electrical', hvac: 'HVAC / Air Conditioning', structural: 'Structural Damage', roofing: 'Roofing and Ceiling', doors_windows: 'Doors and Windows', appliances: 'Appliances', water_supply: 'Water Supply', drainage: 'Drainage', pest_control: 'Pest Control', security: 'Security and Access', common_area: 'Common Area', cleaning: 'Cleaning', other: 'Other' };
const PRIORITY_LABELS: Record<string, string> = { urgent: 'P1 · Critical', high: 'P2 · High', medium: 'P3 · Routine', low: 'P4 · Low' };
const STATUS_LABELS: Record<string, string> = { open: 'Submitted', assigned: 'Assigned', in_progress: 'In progress', resolved: 'Awaiting confirmation', closed: 'Closed' };
const ACTIVITY_LABELS: Record<string, string> = { submitted: 'Request submitted', status_change: 'Status changed', comment: 'Comment added', update_request: 'Update requested', completion_confirmation: 'Work confirmed', unresolved_report: 'Issue reported as unresolved', evidence_added: 'Evidence added', acknowledged: 'Request acknowledged', assigned: 'Person assigned', in_progress: 'Work started', resolved: 'Work resolved', closed: 'Ticket closed' };

function label(map: Record<string, string>, key: string) { return map[key] ?? key.replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase()); }
function dateLabel(value: string) { return new Intl.DateTimeFormat('en-NG', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Lagos' }).format(new Date(value)); }
function shortDate(value: string) { return new Intl.DateTimeFormat('en-NG', { dateStyle: 'medium', timeZone: 'Africa/Lagos' }).format(new Date(value)); }
function yesNo(value: boolean | null) { return value === null ? 'Not provided' : value ? 'Yes' : 'No'; }
function statusClass(status: string) { if (status === 'closed') return 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300'; if (status === 'resolved') return 'bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300'; if (status === 'in_progress' || status === 'assigned') return 'bg-blue-50 text-blue-800 dark:bg-blue-500/10 dark:text-blue-300'; return 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200'; }

export default function TenantMaintenanceTrackingClient({ ticket, backHref }: { ticket: MaintenanceDetailTicket; backHref: string }) {
  const copyText = useTranslations();

  const router = useRouter();
  const [activities, setActivities] = useState<Activity[]>([]);
  const [activityLoading, setActivityLoading] = useState(true);
  const [activityError, setActivityError] = useState('');
  const [message, setMessage] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [action, setAction] = useState<'comment' | 'update_request' | 'completion_confirmation' | 'unresolved_report' | null>(null);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [sendSuccess, setSendSuccess] = useState('');
  const communicationRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (action === 'completion_confirmation') {
      communicationRef.current?.scrollIntoView({ block: 'center' });
      communicationRef.current?.focus();
    }
  }, [action]);

  const loadActivities = useCallback(async () => {
    setActivityLoading(true); setActivityError('');
    try {
      const response = await fetch('/api/maintenance/' + encodeURIComponent(ticket.id) + '/activities', { cache: 'no-store' });
      const json = await response.json();
      if (!response.ok) throw new Error(typeof json.error === 'string' ? json.error : 'Activity could not be loaded.');
      const events = Array.isArray(json.activities) ? json.activities : Array.isArray(json.data) ? json.data : [];
      setActivities([...events].sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt))));
    } catch (cause) { setActivityError(cause instanceof Error ? cause.message : 'Activity could not be loaded.'); }
    finally { setActivityLoading(false); }
  }, [ticket.id]);

  useEffect(() => { void loadActivities(); }, [loadActivities]);

  async function sendAction(kind: NonNullable<typeof action>) {
    if (sending) return;
    if (kind === 'comment' && !message.trim() && !file) { setSendError('Write a comment or attach a file.'); return; }
    if (kind === 'unresolved_report' && message.trim().length < 10) { setSendError('Describe what remains unresolved in at least 10 characters.'); return; }
    if (file && (!['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(file.type) || file.size > 10 * 1024 * 1024)) { setSendError('Use a JPEG, PNG, WebP or PDF file of 10 MB or less.'); return; }
    setSending(true); setSendError(''); setSendSuccess('');
    let uploadedId: string | null = null;
    try {
      if (file) {
        const form = new FormData(); form.append('file', file); form.append('kind', 'maintenance');
        const uploadResponse = await fetch('/api/facility/evidence', { method: 'POST', body: form });
        const uploadJson = await uploadResponse.json();
        if (!uploadResponse.ok || !uploadJson.evidence?.id) throw new Error(typeof uploadJson.error === 'string' ? uploadJson.error : 'The file could not be uploaded.');
        uploadedId = uploadJson.evidence.id;
      }
      const response = await fetch('/api/maintenance/' + encodeURIComponent(ticket.id) + '/activities', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind, message: kind === 'update_request' && !message.trim() ? 'Please provide an update on this request.' : message.trim() || undefined, evidenceIds: uploadedId ? [uploadedId] : [] }) });
      const json = await response.json();
      if (!response.ok || json.success === false) throw new Error(typeof json.error === 'string' ? json.error : 'Your action could not be saved.');
      setMessage(''); setFile(null); setAction(null);
      setSendSuccess(kind === 'completion_confirmation' ? 'Work confirmation saved.' : kind === 'unresolved_report' ? 'Unresolved issue reported.' : kind === 'update_request' ? 'Update request saved.' : 'Comment saved.');
      await loadActivities();
      if (kind === 'completion_confirmation' || kind === 'unresolved_report' || uploadedId) router.refresh();
    } catch (cause) {
      if (uploadedId) { try { await fetch('/api/facility/evidence/' + encodeURIComponent(uploadedId), { method: 'DELETE' }); } catch { /* Deletion is best effort. */ } }
      setSendError(cause instanceof Error ? cause.message : 'Your action could not be saved.');
    } finally { setSending(false); }
  }

  const reference = ticket.reference ?? 'MNT-' + ticket.id.toUpperCase();
  const targets = [
    ['Acknowledgement', ticket.acknowledgementDueAt], ['Assessment', ticket.assessmentDueAt],
    ['Dispatch', ticket.dispatchDueAt], ['Arrival', ticket.arrivalDueAt], ['Resolution', ticket.resolutionDueAt],
  ].filter((item): item is [string, string] => Boolean(item[1]));
  const showCompletionActions = ticket.status === 'resolved';

  return <div className="min-w-0 space-y-6 pb-8">

    <header className="flex flex-col gap-4 border-b border-zinc-200 pb-5 dark:border-zinc-800 lg:flex-row lg:items-end lg:justify-between"><div className="min-w-0"><p className="break-all text-xs font-medium text-emerald-800 dark:text-emerald-300">{reference}</p><h1 className="mt-1 text-[30px] font-semibold leading-tight tracking-tight text-zinc-950 dark:text-white">{ticket.title}</h1><p className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">{copyText('common.submitted')} {dateLabel(ticket.createdAt)}</p></div><div className="flex flex-wrap gap-2"><span className={'inline-flex items-center rounded-full px-3 py-1 text-xs font-medium ' + statusClass(ticket.status)}>{label(STATUS_LABELS, ticket.status)}</span><Button variant="outline" onClick={() => window.print()}><Download aria-hidden="true" className="mr-1 h-4 w-4" />Print ticket</Button></div></header>
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(280px,1fr)]">
      <div className="min-w-0 space-y-5">
        <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900 sm:p-6"><h2 className="text-lg font-semibold text-zinc-950 dark:text-white">Issue details</h2><p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-zinc-800 dark:text-zinc-200">{ticket.description || 'No description recorded.'}</p><dl className="mt-5 grid gap-4 border-t border-zinc-200 pt-5 text-sm sm:grid-cols-2 dark:border-zinc-800"><Detail label={copyText('common.property')} value={ticket.property ?? 'Not recorded'} /><Detail label={copyText('common.address')} value={ticket.address ?? 'Not recorded'} /><Detail label={copyText('common.unit')} value={ticket.unit ?? 'Not recorded'} /><Detail label={copyText('common.category')} value={label(CATEGORY_LABELS, ticket.subcategory ?? ticket.category)} /><Detail label={copyText('common.priority')} value={label(PRIORITY_LABELS, ticket.priority)} /><Detail label={copyText('workflow.started')} value={ticket.startedAt ? shortDate(ticket.startedAt) : 'Not provided'} /><Detail label="Ongoing" value={yesNo(ticket.ongoing)} /><Detail label="Other occupants affected" value={yesNo(ticket.affectsOthers)} /><Detail label="Visible damage" value={yesNo(ticket.visibleDamage)} /><Detail label="Preferred appointment" value={ticket.preferredAppointmentAt ? dateLabel(ticket.preferredAppointmentAt) + ' (not confirmed)' : 'Not provided'} /></dl>{ticket.additionalInstructions && <div className="mt-5 border-t border-zinc-200 pt-5 dark:border-zinc-800"><p className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Additional access instructions</p><p className="mt-1 whitespace-pre-wrap text-sm text-zinc-900 dark:text-white">{ticket.additionalInstructions}</p></div>}</section>
        <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900 sm:p-6"><div className="flex items-center justify-between gap-3"><h2 className="text-lg font-semibold text-zinc-950 dark:text-white">{copyText('workspace.activity')}</h2><Button variant="ghost" size="sm" onClick={() => void loadActivities()} disabled={activityLoading}><RefreshCw aria-hidden="true" className="mr-1 h-4 w-4" />{copyText('common.refresh')}</Button></div><p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">Only recorded events appear here.</p>{activityLoading ? <div aria-label="Loading activity" className="mt-5 space-y-3"><div className="h-14 animate-pulse rounded-md bg-zinc-100 motion-reduce:animate-none dark:bg-zinc-800" /><div className="h-14 animate-pulse rounded-md bg-zinc-100 motion-reduce:animate-none dark:bg-zinc-800" /></div> : activityError ? <div role="alert" className="mt-5 rounded-lg border border-red-200 p-4 text-sm text-red-800 dark:border-red-900 dark:text-red-200">{activityError}</div> : activities.length === 0 ? <p className="mt-5 rounded-lg bg-zinc-50 p-4 text-sm text-zinc-600 dark:bg-zinc-950 dark:text-zinc-300">No activity has been recorded for this ticket yet.</p> : <ol className="mt-5 space-y-0">{activities.map((event) => <li key={event.id} className="flex gap-3 pb-5 last:pb-0"><span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-600" aria-hidden="true" /><div className="min-w-0 flex-1 border-b border-zinc-100 pb-5 last:border-0 dark:border-zinc-800"><p className="text-sm font-semibold text-zinc-900 dark:text-white">{label(ACTIVITY_LABELS, event.kind)}</p>{event.message && <p className="mt-1 whitespace-pre-wrap text-sm leading-5 text-zinc-700 dark:text-zinc-200">{event.message}</p>}{event.fromStatus && event.toStatus && <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-300">{label(STATUS_LABELS, event.fromStatus)} → {label(STATUS_LABELS, event.toStatus)}</p>}<p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">{dateLabel(event.createdAt)}{event.actorName || event.actor?.fullName ? ' · ' + (event.actorName ?? event.actor?.fullName) : ''}</p></div></li>)}</ol>}</section>
        {ticket.status !== 'closed' && <section ref={communicationRef} tabIndex={-1} className="rounded-xl border border-zinc-200 bg-white p-5 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 sm:p-6"><h2 className="text-lg font-semibold text-zinc-950 dark:text-white">Message the property team</h2><p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">Your message will be added to the ticket activity.</p>{sendError && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800 dark:bg-red-500/10 dark:text-red-200">{sendError}</p>}{sendSuccess && <p role="status" className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200">{sendSuccess}</p>}{action === 'completion_confirmation' ? <div className="mt-4 rounded-lg border border-emerald-200 p-4 dark:border-emerald-800"><p className="text-sm font-medium text-zinc-900 dark:text-white">Confirm that the work is complete?</p><p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">This will record your confirmation on the ticket.</p><div className="mt-3 flex flex-wrap gap-2"><Button onClick={() => void sendAction('completion_confirmation')} disabled={sending}>{sending ? copyText('common.saving') : 'Confirm completed work'}</Button><Button variant="outline" onClick={() => setAction(null)} disabled={sending}>{copyText('common.cancel')}</Button></div></div> : <><Textarea value={message} onChange={(event) => setMessage(event.target.value)} rows={4} maxLength={2000} className="mt-4" placeholder={action === 'unresolved_report' ? 'Describe what is still unresolved…' : 'Write a comment or update request…'} aria-label="Message about this request" /><label className="mt-3 block text-sm font-medium text-zinc-700 dark:text-zinc-200">Attach additional evidence (optional)<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(event) => setFile(event.target.files?.[0] ?? null)} className="mt-2 block w-full text-sm text-zinc-600 file:mr-3 file:rounded-md file:border file:border-zinc-300 file:bg-white file:px-3 file:py-2 file:text-zinc-900 dark:text-zinc-300 dark:file:border-zinc-700 dark:file:bg-zinc-950 dark:file:text-white" /></label><p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">JPEG, PNG, WebP or PDF, up to 10 MB.</p><div className="mt-4 flex flex-wrap gap-2"><Button onClick={() => void sendAction(action === 'unresolved_report' ? 'unresolved_report' : 'comment')} disabled={sending}><Send aria-hidden="true" className="mr-1 h-4 w-4" />{sending ? copyText('common.saving') : action === 'unresolved_report' ? 'Report unresolved issue' : 'Add comment'}</Button>{ticket.status !== 'resolved' && <Button variant="outline" onClick={() => void sendAction('update_request')} disabled={sending}><MessageSquare aria-hidden="true" className="mr-1 h-4 w-4" />Request update</Button>}{showCompletionActions && action !== 'unresolved_report' && <Button variant="outline" onClick={() => { setSendError(''); setAction('unresolved_report'); }}>Issue unresolved</Button>}{action === 'unresolved_report' && <Button variant="ghost" onClick={() => setAction(null)}>{copyText('common.cancel')}</Button>}</div></>}</section>}
      </div>
      <aside className="min-w-0 space-y-5"><section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"><h2 className="text-base font-semibold text-zinc-950 dark:text-white">Request information</h2><dl className="mt-4 space-y-4 text-sm"><Detail label="Current status" value={label(STATUS_LABELS, ticket.status)} /><Detail label="Assigned person" value={ticket.assignedTo ?? 'Not assigned'} /><Detail label="Managing organisation" value={ticket.organisation ?? 'Not recorded'} /><Detail label={copyText('common.lastUpdated')} value={dateLabel(ticket.updatedAt)} />{ticket.resolvedAt && <Detail label={copyText('common.resolved')} value={dateLabel(ticket.resolvedAt)} />}{ticket.closedAt && <Detail label={copyText('common.closed')} value={dateLabel(ticket.closedAt)} />}</dl>{showCompletionActions && <Button className="mt-5 w-full" onClick={() => { setSendError(''); setAction('completion_confirmation'); }}><Check aria-hidden="true" className="mr-1 h-4 w-4" />Confirm completed work</Button>}</section><section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"><h2 className="text-base font-semibold text-zinc-950 dark:text-white">Service targets</h2>{targets.length === 0 ? <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">No service targets are recorded for this ticket.</p> : <><p className="mt-2 text-xs leading-5 text-zinc-600 dark:text-zinc-400">These are separate targets for each stage, not a confirmed visit or repair completion.</p><dl className="mt-4 space-y-3 text-sm">{targets.map(([name, date]) => <Detail key={name} label={name} value={dateLabel(date)} />)}</dl></>}</section><section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"><h2 className="text-base font-semibold text-zinc-950 dark:text-white">Evidence and documents</h2>{ticket.evidence.length === 0 ? <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">No files attached to this ticket.</p> : <ul className="mt-3 space-y-2">{ticket.evidence.map((item) => <li key={item.id}><a href={'/api/facility/evidence/' + encodeURIComponent(item.id)} className="flex items-center gap-2 rounded-lg border border-zinc-200 p-3 text-sm text-emerald-800 hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-zinc-700 dark:text-emerald-300 dark:hover:bg-zinc-800"><FileText aria-hidden="true" className="h-4 w-4 shrink-0" /><span className="min-w-0 flex-1 break-all">{item.name}</span><Download aria-hidden="true" className="h-4 w-4 shrink-0" /></a></li>)}</ul>}{ticket.resolutionNote && <div className="mt-4 border-t border-zinc-200 pt-4 dark:border-zinc-800"><p className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Resolution note</p><p className="mt-1 whitespace-pre-wrap text-sm text-zinc-900 dark:text-white">{ticket.resolutionNote}</p></div>}<div className="mt-4 border-t border-zinc-200 pt-4 text-xs leading-5 text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">No quotation, warranty or completion report is recorded unless it appears on this ticket.</div></section><section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"><h2 className="text-base font-semibold text-zinc-950 dark:text-white">Need help?</h2><p className="mt-2 text-sm leading-5 text-zinc-600 dark:text-zinc-300">For immediate danger, contact public emergency services first.</p><Button asChild variant="outline" className="mt-4 w-full"><Link href={`/support/tickets/new?department=maintenance_facilities&relatedMaintenanceTicketId=${encodeURIComponent(ticket.id)}`}>Contact support about this request</Link></Button><Button asChild variant="outline" className="mt-2 w-full"><Link href="/dashboard/tenant/maintenance/emergency">Emergency contacts</Link></Button></section></aside>
    </div>
    <Button asChild variant="ghost"><Link href={backHref}><ArrowLeft aria-hidden="true" className="mr-1 h-4 w-4" />{copyText('support.backToRequests')}</Link></Button>
  </div>;
}

function Detail({ label: heading, value }: { label: string; value: string }) { return <div className="min-w-0"><dt className="text-xs font-medium text-zinc-600 dark:text-zinc-400">{heading}</dt><dd className="mt-1 break-words text-sm font-medium text-zinc-900 dark:text-white">{value}</dd></div>; }
