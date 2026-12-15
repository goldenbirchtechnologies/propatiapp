'use client';

import { supportFailure } from '@/i18n/support';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useState } from 'react';
import { ArrowLeft, Paperclip, Send, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SUPPORT_DEPARTMENTS } from '@/lib/support';

export default function SupportTicketForm({ initialDepartment, initialContext = {} }: { initialDepartment?: string; initialContext?: Record<string, string | undefined> }) {
  const copyText = useTranslations();

  const [subject, setSubject] = useState('');
  const [department, setDepartment] = useState(initialDepartment ?? '');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState('normal');
  const [contact, setContact] = useState('in_app');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setError(''); setMessage('');
    if (!department) { setError(copyText('support.chooseTheSupportDepartmentThatBestMatchesYourRequest')); return; }
    setBusy(true);
    try {
      const response = await fetch('/api/support/tickets', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ subject, department, category, description, priority, preferredContactMethod: contact, ...initialContext }) });
      const result = await response.json();
      if (!response.ok) { setError(supportFailure(copyText, result.error, copyText('support.theTicketCouldNotBeCreatedCheckTheRequired'))); return; }
      if (file) {
        const formData = new FormData(); formData.append('file', file);
        const upload = await fetch(`/api/support/tickets/${result.data.id}/attachments`, { method: 'POST', body: formData });
        if (!upload.ok) {
          const failure = await upload.json().catch(() => null);
          setMessage(supportFailure(copyText, failure?.error, copyText('support.ticketCreatedTheAttachmentWasNotAddedBecauseSecure')));
        }
      }
      window.location.assign(`/support/tickets/${result.data.id}`);
    } catch { setError(copyText('support.connectionFailedPleaseTryAgain')); } finally { setBusy(false); }
  };
  return <main className="mx-auto w-full max-w-[950px] space-y-6 px-4 py-6 sm:px-6 lg:px-8" id="main-content"><header><Link href="/support/tickets" className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="mr-2 h-4 w-4" />{copyText('support.backToRequests')}</Link><p className="mt-5 text-xs font-semibold uppercase tracking-[0.16em] text-primary">{copyText('support.supportRequest')}</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">{copyText('support.tellUsWhatHappened')}</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">{copyText('support.giveTheTeamEnoughContextToRouteTheRequest')}</p></header><form onSubmit={submit} className="rounded-xl border border-border bg-card p-5 sm:p-7"><div className="grid gap-5 sm:grid-cols-2"><label className="sm:col-span-2"><span className="text-sm font-medium">{copyText('dashboard.subject')} <span className="text-destructive">*</span></span><Input required value={subject} onChange={(event) => setSubject(event.target.value)} className="mt-2" placeholder={copyText('support.aShortDescriptionOfTheIssue')} /></label><label><span className="text-sm font-medium">{copyText('support.supportDepartment')} <span className="text-destructive">*</span></span><select required value={department} onChange={(event) => setDepartment(event.target.value)} className="mt-2 h-10 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="">{copyText('support.chooseADepartment')}</option>{SUPPORT_DEPARTMENTS.map((item) => <option key={item.key} value={item.key}>{copyText(`helpTopics.${item.key}`)}</option>)}</select></label><label><span className="text-sm font-medium">{copyText('support.issueCategory')} <span className="text-destructive">*</span></span><Input required value={category} onChange={(event) => setCategory(event.target.value)} className="mt-2" placeholder={copyText('support.forExampleFailedPayment')} /></label><label><span className="text-sm font-medium">{copyText('common.priority')}</span><select value={priority} onChange={(event) => setPriority(event.target.value)} className="mt-2 h-10 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="low">{copyText('events.low')}</option><option value="normal">{copyText('support.normal')}</option><option value="high">{copyText('events.high')}</option><option value="urgent">{copyText('events.urgent')}</option></select></label><label><span className="text-sm font-medium">{copyText('support.preferredContact')}</span><select value={contact} onChange={(event) => setContact(event.target.value)} className="mt-2 h-10 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="in_app">{copyText('support.inAppReplies')}</option><option value="email">{copyText('support.emailIfConfigured')}</option></select></label><label className="sm:col-span-2"><span className="text-sm font-medium">{copyText('support.whatDoYouNeedHelpWith')} <span className="text-destructive">*</span></span><textarea required minLength={10} value={description} onChange={(event) => setDescription(event.target.value)} rows={8} className="mt-2 w-full rounded-md border border-input bg-background px-3 py-2 text-sm leading-6 outline-none placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20" placeholder={copyText('support.includeWhatYouExpectedWhatHappenedAndAnyReference')} /></label><label className="sm:col-span-2"><span className="text-sm font-medium">{copyText('support.attachment')}</span><div className="mt-2 flex items-center gap-3 rounded-lg border border-dashed border-border px-3 py-3"><Paperclip className="h-4 w-4 text-muted-foreground" /><input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(event) => setFile(event.target.files?.[0] ?? null)} className="min-w-0 flex-1 text-sm" /><span className="text-xs text-muted-foreground">{copyText('support.8MBMax')}</span></div><p className="mt-1 text-xs text-muted-foreground">{copyText('support.onlyAttachRelevantScreenshotsPhotosOrDocumentsNeverAttach')}</p></label></div>{(error || message) && <p role={error ? 'alert' : 'status'} className={`mt-5 rounded-lg px-3 py-2 text-sm ${error ? 'bg-destructive/10 text-destructive' : 'bg-primary/10 text-primary'}`}>{error || message}</p>}<div className="mt-6 flex flex-col-reverse gap-3 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between"><div className="flex items-start gap-2 text-xs leading-5 text-muted-foreground"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />{copyText('support.yourRequestIsVisibleOnlyToAuthorisedSupportStaff')}</div><Button type="submit" disabled={busy} className="shrink-0"><Send className="mr-2 h-4 w-4" />{busy ? copyText('common.creating') : copyText('support.createTicket')}</Button></div></form></main>;
}
