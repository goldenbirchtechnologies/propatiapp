'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ArrowLeft, ChevronRight, Paperclip, Send, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SUPPORT_DEPARTMENTS } from '@/lib/support';

export default function SupportTicketForm({ initialDepartment, initialContext = {} }: { initialDepartment?: string; initialContext?: Record<string, string | undefined> }) {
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
    if (!department) { setError('Choose the support department that best matches your request.'); return; }
    setBusy(true);
    try {
      const response = await fetch('/api/support/tickets', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ subject, department, category, description, priority, preferredContactMethod: contact, ...initialContext }) });
      const result = await response.json();
      if (!response.ok) { setError(typeof result.error === 'string' ? result.error : 'The ticket could not be created. Check the required fields.'); return; }
      if (file) {
        const formData = new FormData(); formData.append('file', file);
        const upload = await fetch(`/api/support/tickets/${result.data.id}/attachments`, { method: 'POST', body: formData });
        if (!upload.ok) setMessage('Ticket created. The attachment was not added because secure file storage is unavailable.');
      }
      window.location.assign(`/support/tickets/${result.data.id}`);
    } catch { setError('Connection failed. Please try again.'); } finally { setBusy(false); }
  };
  return <main className="mx-auto w-full max-w-[950px] space-y-6 px-4 py-6 sm:px-6 lg:px-8" id="main-content"><nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-muted-foreground"><Link href="/support" className="hover:text-foreground">Support</Link><ChevronRight className="h-3.5 w-3.5" /><Link href="/support/tickets" className="hover:text-foreground">Requests</Link><ChevronRight className="h-3.5 w-3.5" /><span>New ticket</span></nav><header><Link href="/support/tickets" className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="mr-2 h-4 w-4" />Back to requests</Link><p className="mt-5 text-xs font-semibold uppercase tracking-[0.16em] text-primary">Support request</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Tell us what happened</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Give the team enough context to route the request correctly. References for related records can be attached from those workflows.</p></header><form onSubmit={submit} className="rounded-xl border border-border bg-card p-5 sm:p-7"><div className="grid gap-5 sm:grid-cols-2"><label className="sm:col-span-2"><span className="text-sm font-medium">Subject <span className="text-destructive">*</span></span><Input required value={subject} onChange={(event) => setSubject(event.target.value)} className="mt-2" placeholder="A short description of the issue" /></label><label><span className="text-sm font-medium">Support department <span className="text-destructive">*</span></span><select required value={department} onChange={(event) => setDepartment(event.target.value)} className="mt-2 h-10 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="">Choose a department</option>{SUPPORT_DEPARTMENTS.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}</select></label><label><span className="text-sm font-medium">Issue category <span className="text-destructive">*</span></span><Input required value={category} onChange={(event) => setCategory(event.target.value)} className="mt-2" placeholder="For example, failed payment" /></label><label><span className="text-sm font-medium">Priority</span><select value={priority} onChange={(event) => setPriority(event.target.value)} className="mt-2 h-10 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option></select></label><label><span className="text-sm font-medium">Preferred contact</span><select value={contact} onChange={(event) => setContact(event.target.value)} className="mt-2 h-10 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="in_app">In-app replies</option><option value="email">Email, if configured</option></select></label><label className="sm:col-span-2"><span className="text-sm font-medium">What do you need help with? <span className="text-destructive">*</span></span><textarea required minLength={10} value={description} onChange={(event) => setDescription(event.target.value)} rows={8} className="mt-2 w-full rounded-md border border-input bg-background px-3 py-2 text-sm leading-6 outline-none placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20" placeholder="Include what you expected, what happened and any reference you already have." /></label><label className="sm:col-span-2"><span className="text-sm font-medium">Attachment</span><div className="mt-2 flex items-center gap-3 rounded-lg border border-dashed border-border px-3 py-3"><Paperclip className="h-4 w-4 text-muted-foreground" /><input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(event) => setFile(event.target.files?.[0] ?? null)} className="min-w-0 flex-1 text-sm" /><span className="text-xs text-muted-foreground">8 MB max</span></div><p className="mt-1 text-xs text-muted-foreground">Only attach relevant screenshots, photos or documents. Never attach passwords or one-time codes.</p></label></div>{(error || message) && <p role={error ? 'alert' : 'status'} className={`mt-5 rounded-lg px-3 py-2 text-sm ${error ? 'bg-destructive/10 text-destructive' : 'bg-primary/10 text-primary'}`}>{error || message}</p>}<div className="mt-6 flex flex-col-reverse gap-3 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between"><div className="flex items-start gap-2 text-xs leading-5 text-muted-foreground"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />Your request is visible only to authorised support staff and participants in related records.</div><Button type="submit" disabled={busy} className="shrink-0"><Send className="mr-2 h-4 w-4" />{busy ? 'Creating…' : 'Create ticket'}</Button></div></form></main>;
}
