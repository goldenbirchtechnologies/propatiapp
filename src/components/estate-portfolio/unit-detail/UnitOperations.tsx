'use client';

import { useTranslations } from 'next-intl';
import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Download, FileText, Plus, Wrench } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { UnitDetail } from './types';
import { actionClass, date, humanize, inputClass, mutedClass, panelClass, StateBadge } from './shared';

const categories = ['ownership', 'specification', 'floor_plan', 'agreement', 'inspection', 'maintenance', 'financial', 'inventory', 'compliance', 'other'];
type Listing = UnitDetail['listings'][number];

async function jsonRequest(url: string, method: string, body: unknown) {
  const response = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Could not save this record.');
  return result;
}

function Empty({ title, description }: { title: string; description: string }) {
  return <div className="py-7"><h3 className="text-sm font-semibold">{title}</h3><p className={`mt-1 max-w-lg text-sm ${mutedClass}`}>{description}</p></div>;
}

export function UnitListingMedia({ listing, orgId, canManage, onChange }: { listing: Listing; orgId: string; canManage: boolean; onChange: () => Promise<unknown> }) {
  const copyText = useTranslations();

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const endpoint = `/api/orgs/${orgId}/inventory-listings/${listing.id}/images`;
  async function upload(files: FileList | null) {
    if (!files?.length || busy) return;
    const selected = Array.from(files);
    if (listing.images.length + selected.length > 20 || selected.some((file) => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || !file.size || file.size > 25 * 1024 * 1024)) { setError('Choose up to 20 JPEG, PNG or WebP images, each no larger than 25 MB.'); return; }
    setBusy(true); setError(''); setMessage('');
    try {
      for (const file of selected) {
        const payload = new FormData(); payload.set('file', file); payload.set('resourceType', 'image');
        const response = await fetch(`/api/orgs/${orgId}/buildings/uploads`, { method: 'POST', body: payload });
        const uploaded = await response.json();
        if (!response.ok) throw new Error(uploaded.error || `Could not upload ${file.name}.`);
        await jsonRequest(endpoint, 'POST', { url: uploaded.data.url, publicId: uploaded.data.publicId || undefined });
      }
      await onChange(); setMessage(`${selected.length} listing ${selected.length === 1 ? 'photo' : 'photos'} added.`);
    } catch (reason) { await onChange(); setError(reason instanceof Error ? reason.message : 'Could not add listing photos.'); }
    finally { setBusy(false); }
  }
  async function change(method: 'PATCH' | 'DELETE', imageId: string) {
    setBusy(true); setError(''); setMessage('');
    try {
      if (method === 'PATCH') await jsonRequest(endpoint, method, { imageId });
      else {
        const response = await fetch(`${endpoint}?imageId=${encodeURIComponent(imageId)}`, { method });
        const result = await response.json(); if (!response.ok) throw new Error(result.error || 'Could not remove image.');
      }
      await onChange(); setMessage(method === 'PATCH' ? 'Listing cover updated.' : 'Listing image removed.');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not update listing image.'); }
    finally { setBusy(false); }
  }
  return <section className={`${panelClass} p-5 sm:p-6`}><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-base font-semibold">Listing photographs</h2><p className={`mt-1 text-sm ${mutedClass}`}>These are the images attached to this marketplace listing. Unit gallery changes do not alter existing listings.</p></div>{canManage && <label className={`${actionClass} inline-flex min-h-9 cursor-pointer items-center rounded-md px-3 text-sm font-medium`}>Add listing photos<input type="file" multiple accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy || listing.images.length >= 20} onChange={(event) => { void upload(event.target.files); event.target.value = ''; }} /></label>}</div>
    {error && <p role="alert" className="mt-4 text-sm text-red-700 dark:text-red-300">{error}</p>}{message && <p role="status" className="mt-4 text-sm text-emerald-800 dark:text-emerald-300">{message}</p>}
    {listing.images.length ? <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{listing.images.map((image, index) => <li key={image.id} className="rounded-md border border-zinc-200 p-2 dark:border-zinc-800"><img src={image.url} alt={`Listing photograph ${index + 1}`} className="h-36 w-full rounded object-cover" /><div className="mt-2 flex flex-wrap items-center justify-between gap-1"><span className={`text-xs ${mutedClass}`}>{image.isCover ? copyText('workspace.coverPhoto') : copyText('workflow.photo', { value: index + 1 })}</span>{canManage && <div className="flex gap-1">{!image.isCover && <Button variant="ghost" size="sm" disabled={busy} onClick={() => void change('PATCH', image.id)}>Make cover</Button>}<Button variant="ghost" size="sm" disabled={busy} onClick={() => void change('DELETE', image.id)}>{copyText('common.remove')}</Button></div>}</div></li>)}</ul> : <Empty title="No listing photographs" description="Add a public listing photograph before publishing. Internal unit photos are separate." />}
  </section>;
}

export function UnitMaintenance({ unit, orgId, onChange }: { unit: UnitDetail; orgId: string; onChange: () => Promise<unknown> }) {
  const copyText = useTranslations();

  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError('');
    const form = new FormData(event.currentTarget);
    try {
      await jsonRequest(`/api/orgs/${orgId}/tickets`, 'POST', {
        unitId: unit.id, title: form.get('title'), description: form.get('description'),
        category: form.get('category'), priority: form.get('priority'),
      });
      await onChange(); setOpen(false);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not create request.'); }
    finally { setBusy(false); }
  }
  return <section className={`${panelClass} p-5 sm:p-6`}>
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-base font-semibold">{copyText('navigation.maintenance')}</h2><p className={`mt-1 text-sm ${mutedClass}`}>Requests linked to this unit and its exclusive listing.</p></div>{unit.canManage && <Button size="sm" className={actionClass} onClick={() => setOpen(!open)}><Plus className="mr-2 h-4 w-4" />{open ? copyText('workspace.closeForm') : copyText('workspace.createRequest')}</Button>}</div>
    {open && unit.canManage && <form onSubmit={create} className="mt-5 grid gap-4 border-y border-zinc-200 py-5 sm:grid-cols-2 dark:border-zinc-800">
      <label className="sm:col-span-2"><span className="mb-1 block text-xs font-medium">{copyText('workspace.issueTitle')}</span><input name="title" className={inputClass} required minLength={5} maxLength={200} placeholder="Describe the issue" /></label>
      <label className="sm:col-span-2"><span className="mb-1 block text-xs font-medium">{copyText('common.details')}</span><textarea name="description" className={`${inputClass} h-24 py-2`} maxLength={2000} placeholder="What needs attention?" /></label>
      <label><span className="mb-1 block text-xs font-medium">{copyText('common.category')}</span><select name="category" className={inputClass}>{['plumbing', 'electrical', 'structural', 'security', 'cleaning', 'other'].map((value) => <option key={value} value={value}>{humanize(value)}</option>)}</select></label>
      <label><span className="mb-1 block text-xs font-medium">{copyText('common.priority')}</span><select name="priority" className={inputClass}>{['low', 'medium', 'high', 'urgent'].map((value) => <option key={value} value={value}>{humanize(value)}</option>)}</select></label>
      {error && <p role="alert" className="text-sm text-red-700 sm:col-span-2 dark:text-red-300">{error}</p>}
      <div className="flex justify-end gap-2 sm:col-span-2"><Button type="button" variant="outline" disabled={busy} onClick={() => setOpen(false)}>{copyText('common.cancel')}</Button><Button type="submit" className={actionClass} disabled={busy}>{busy ? copyText('common.creating') : copyText('workspace.createRequest')}</Button></div>
    </form>}
    {unit.workspace.tickets.length ? <ul className="mt-5 divide-y divide-zinc-200 dark:divide-zinc-800">{unit.workspace.tickets.map((ticket) => <li key={ticket.id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div className="min-w-0"><Link href={`/dashboard/estate-manager/maintenance/${ticket.id}`} className="text-sm font-medium hover:underline">{ticket.title}</Link><p className={`mt-1 text-xs ${mutedClass}`}>{ticket.reference || humanize(ticket.category)} · {date(ticket.createdAt)}{ticket.assignedToUser ? ` · ${ticket.assignedToUser.fullName}` : ''}</p></div><div className="flex gap-2"><StateBadge tone={['high', 'urgent'].includes(ticket.priority) ? 'amber' : 'neutral'}>{humanize(ticket.priority)}</StateBadge><StateBadge>{humanize(ticket.status)}</StateBadge></div></li>)}</ul> : <div className="mt-5 flex gap-3"><Wrench className="mt-1 h-5 w-5 text-zinc-500" /><Empty title="No maintenance requests" description="Create a request to track an issue against this unit." /></div>}
    <Link href="/dashboard/estate-manager/maintenance" className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-emerald-900 hover:underline dark:text-emerald-300">Open maintenance workspace<ArrowRight className="h-4 w-4" /></Link>
  </section>;
}

export function UnitDocuments({ unit, orgId, onChange }: { unit: UnitDetail; orgId: string; onChange: () => Promise<unknown> }) {
  const copyText = useTranslations();

  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const base = unit.buildingId ? `/api/orgs/${orgId}/buildings/${unit.buildingId}` : '';
  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!base) return;
    const form = new FormData(event.currentTarget);
    const file = form.get('file');
    if (!(file instanceof File) || !file.size || file.size > 25 * 1024 * 1024 || !['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { setError('Choose a PDF, JPEG, PNG or WebP file up to 25 MB.'); return; }
    setBusy(true); setError(''); setMessage('');
    try {
      const payload = new FormData(); payload.set('file', file); payload.set('resourceType', 'document');
      const uploadResponse = await fetch(`/api/orgs/${orgId}/buildings/uploads`, { method: 'POST', body: payload });
      const uploaded = await uploadResponse.json();
      if (!uploadResponse.ok) throw new Error(uploaded.error || copyText('workflow.uploadFailed'));
      await jsonRequest(`${base}/documents`, 'POST', { ...uploaded.data, unitId: unit.id, name: String(form.get('name') || file.name), type: form.get('type') });
      await onChange(); setOpen(false); setMessage('Document uploaded to this unit.');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not upload document.'); }
    finally { setBusy(false); }
  }
  async function remove(id: string) {
    if (!base || !window.confirm('Remove this document from the unit record?')) return;
    setBusy(true); setError('');
    try {
      const response = await fetch(`${base}/documents?documentId=${encodeURIComponent(id)}`, { method: 'DELETE' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not remove document.');
      await onChange(); setMessage('Document removed.');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not remove document.'); }
    finally { setBusy(false); }
  }
  return <section className={`${panelClass} p-5 sm:p-6`}>
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-base font-semibold">Unit documents</h2><p className={`mt-1 text-sm ${mutedClass}`}>Private files attached to this unit. Building-wide documents remain in the building record.</p></div>{unit.canManage && base && <Button size="sm" className={actionClass} onClick={() => setOpen(!open)}><Plus className="mr-2 h-4 w-4" />{open ? copyText('workspace.closeForm') : copyText('onboarding.uploadDocument')}</Button>}</div>
    {open && <form onSubmit={upload} className="mt-5 grid gap-4 border-y border-zinc-200 py-5 sm:grid-cols-2 dark:border-zinc-800"><label><span className="mb-1 block text-xs font-medium">Document name</span><input name="name" className={inputClass} required maxLength={180} placeholder="e.g. Unit floor plan" /></label><label><span className="mb-1 block text-xs font-medium">{copyText('common.category')}</span><select name="type" className={inputClass}>{categories.map((value) => <option key={value} value={value}>{humanize(value)}</option>)}</select></label><label className="sm:col-span-2"><span className="mb-1 block text-xs font-medium">{copyText('common.file')}</span><input name="file" type="file" required accept=".pdf,.jpg,.jpeg,.png,.webp" className="block w-full rounded-md border border-zinc-300 p-2 text-sm dark:border-zinc-700" /></label><div className="flex justify-end gap-2 sm:col-span-2"><Button type="button" variant="outline" disabled={busy} onClick={() => setOpen(false)}>{copyText('common.cancel')}</Button><Button type="submit" disabled={busy} className={actionClass}>{busy ? copyText('workspace.uploading') : 'Save document'}</Button></div></form>}
    {error && <p role="alert" className="mt-4 text-sm text-red-700 dark:text-red-300">{error}</p>}{message && <p role="status" className="mt-4 text-sm text-emerald-800 dark:text-emerald-300">{message}</p>}
    {unit.workspace.documents.length ? <ul className="mt-5 divide-y divide-zinc-200 dark:divide-zinc-800">{unit.workspace.documents.map((document) => <li key={document.id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div className="flex min-w-0 items-center gap-3"><FileText className="h-5 w-5 shrink-0 text-zinc-500" /><div><p className="break-words text-sm font-medium">{document.name}</p><p className={`mt-1 text-xs ${mutedClass}`}>{humanize(document.type)} · {date(document.createdAt)}{document.uploadedByName ? ` · ${document.uploadedByName}` : ''}</p></div></div><div className="flex items-center gap-2"><Button variant="outline" size="sm" asChild><a href={`${base}/documents?documentId=${encodeURIComponent(document.id)}`} target="_blank" rel="noreferrer"><Download className="mr-1 h-4 w-4" />{copyText('common.open')}</a></Button>{unit.canManage && <Button variant="ghost" size="sm" disabled={busy} onClick={() => void remove(document.id)}>{copyText('common.remove')}</Button>}</div></li>)}</ul> : <Empty title="No unit documents" description="Upload floor plans, unit specifications, inspection reports or other files tied to this unit." />}
  </section>;
}

export function UnitInspections({ unit, orgId, onChange }: { unit: UnitDetail; orgId: string; onChange: () => Promise<unknown> }) {
  const copyText = useTranslations();

  const [open, setOpen] = useState(false);
  const [completionId, setCompletionId] = useState('');
  const [conditionRating, setConditionRating] = useState('good');
  const [findings, setFindings] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const base = unit.buildingId ? `/api/orgs/${orgId}/buildings/${unit.buildingId}` : '';
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!base) return;
    const form = new FormData(event.currentTarget);
    setBusy(true); setError(''); setMessage('');
    try {
      await jsonRequest(`${base}/inspections`, 'POST', { unitId: unit.id, title: form.get('title'), inspectionType: form.get('inspectionType'), scheduledFor: form.get('scheduledFor') ? new Date(String(form.get('scheduledFor'))).toISOString() : undefined, inspectorName: form.get('inspectorName') || undefined, notes: form.get('notes') || undefined });
      await onChange(); setOpen(false); setMessage('Inspection scheduled for this unit.');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not schedule inspection.'); }
    finally { setBusy(false); }
  }
  async function complete(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!base || !completionId) return;
    setBusy(true); setError(''); setMessage('');
    try {
      await jsonRequest(`${base}/inspections`, 'PATCH', { inspectionId: completionId, status: 'completed', conditionRating, notes: findings });
      await onChange(); setCompletionId(''); setMessage('Inspection completed.');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not complete inspection.'); }
    finally { setBusy(false); }
  }
  return <div className="space-y-5"><section className={`${panelClass} p-5 sm:p-6`}><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-base font-semibold">Unit inspections</h2><p className={`mt-1 text-sm ${mutedClass}`}>Scheduled and completed inspections specifically attached to this unit.</p></div>{unit.canManage && base && <Button size="sm" className={actionClass} onClick={() => setOpen(!open)}><Plus className="mr-2 h-4 w-4" />{open ? copyText('workspace.closeForm') : copyText('common.scheduleInspection')}</Button>}</div>
    {open && <form onSubmit={create} className="mt-5 grid gap-4 border-y border-zinc-200 py-5 sm:grid-cols-2 dark:border-zinc-800"><label><span className="mb-1 block text-xs font-medium">{copyText('workspace.inspectionType')}</span><select name="inspectionType" className={inputClass}>{["move_in", "routine", "move_out", "maintenance", "condition"].map((value) => <option value={value} key={value}>{humanize(value)}</option>)}</select></label><label><span className="mb-1 block text-xs font-medium">Inspection title</span><input name="title" className={inputClass} required minLength={3} maxLength={160} placeholder="e.g. Move-in inspection" /></label><label><span className="mb-1 block text-xs font-medium">Scheduled for</span><input name="scheduledFor" type="datetime-local" required className={inputClass} /></label><label><span className="mb-1 block text-xs font-medium">Inspector</span><input name="inspectorName" className={inputClass} maxLength={160} /></label><label><span className="mb-1 block text-xs font-medium">{copyText('workspace.notes')}</span><input name="notes" className={inputClass} maxLength={3000} /></label><div className="flex justify-end gap-2 sm:col-span-2"><Button type="button" variant="outline" disabled={busy} onClick={() => setOpen(false)}>{copyText('common.cancel')}</Button><Button type="submit" disabled={busy} className={actionClass}>{busy ? copyText('common.saving') : copyText('common.scheduleInspection')}</Button></div></form>}
    {error && <p role="alert" className="mt-4 text-sm text-red-700 dark:text-red-300">{error}</p>}{message && <p role="status" className="mt-4 text-sm text-emerald-800 dark:text-emerald-300">{message}</p>}
    {unit.workspace.inspections.length ? <ul className="mt-5 divide-y divide-zinc-200 dark:divide-zinc-800">{unit.workspace.inspections.map((inspection) => <li key={inspection.id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div><p className="text-sm font-medium">{inspection.title}</p><p className={`mt-1 text-xs ${mutedClass}`}>{humanize(inspection.inspectionType)} · {date(inspection.scheduledFor)}{inspection.inspectorName ? ` · ${inspection.inspectorName}` : ''}</p>{inspection.notes && <p className={`mt-1 text-xs ${mutedClass}`}>{inspection.notes}</p>}</div><div className="flex items-center gap-2"><StateBadge tone={inspection.status === 'completed' ? 'green' : 'neutral'}>{humanize(inspection.status)}</StateBadge>{unit.canManage && inspection.status !== 'completed' && inspection.status !== 'cancelled' && <Button size="sm" variant="outline" onClick={() => { setCompletionId(inspection.id); setConditionRating(inspection.conditionRating || 'good'); setFindings(inspection.notes || ''); }}>{copyText('common.complete')}</Button>}</div></li>)}</ul> : <Empty title="No unit inspections" description="Schedule a move-in, routine, condition or maintenance inspection for this unit." />}{completionId && <form onSubmit={complete} className="mt-5 grid gap-3 border-t border-zinc-200 pt-5 sm:grid-cols-2 dark:border-zinc-800"><label className="text-xs font-medium">Condition rating<select className={inputClass} value={conditionRating} onChange={(event) => setConditionRating(event.target.value)}>{["new", "excellent", "good", "fair", "poor"].map((value) => <option key={value} value={value}>{humanize(value)}</option>)}</select></label><label className="text-xs font-medium">Findings and recommendations<textarea required maxLength={3000} className={`${inputClass} h-24 py-2`} value={findings} onChange={(event) => setFindings(event.target.value)} /></label><div className="flex justify-end gap-2 sm:col-span-2"><Button type="button" variant="outline" onClick={() => setCompletionId('')}>{copyText('common.cancel')}</Button><Button type="submit" disabled={busy} className={actionClass}>{busy ? copyText('common.saving') : 'Save completion'}</Button></div></form>}</section>
    <UnitInventory unit={unit} orgId={orgId} onChange={onChange} />
  </div>;
}

function UnitInventory({ unit, orgId, onChange }: { unit: UnitDetail; orgId: string; onChange: () => Promise<unknown> }) {
  const copyText = useTranslations();

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<UnitDetail['workspace']['inventory'][number] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const endpoint = `/api/orgs/${orgId}/units/${unit.id}/inventory`;
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(''); setMessage('');
    const form = new FormData(event.currentTarget);
    try {
      await jsonRequest(endpoint, editing ? 'PATCH' : 'POST', {
        ...(editing ? { itemId: editing.id } : {}),
        name: form.get('name'), category: form.get('category'), quantity: Number(form.get('quantity')),
        condition: form.get('condition'), serialNumber: String(form.get('serialNumber') || '') || null,
        acquiredAt: String(form.get('acquiredAt') || '') || null,
        replacementNotes: String(form.get('replacementNotes') || '') || null,
      });
      await onChange(); setOpen(false); setEditing(null); setMessage(editing ? 'Inventory item updated.' : 'Inventory item added.');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not save inventory item.'); }
    finally { setBusy(false); }
  }
  async function remove(item: UnitDetail['workspace']['inventory'][number]) {
    if (!window.confirm(`Remove ${item.name} from this unit’s inventory?`)) return;
    setBusy(true); setError(''); setMessage('');
    try {
      const response = await fetch(`${endpoint}?itemId=${encodeURIComponent(item.id)}`, { method: 'DELETE' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not remove inventory item.');
      await onChange(); setMessage('Inventory item removed.');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not remove inventory item.'); }
    finally { setBusy(false); }
  }
  return <section className={`${panelClass} p-5 sm:p-6`}><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-base font-semibold">Inventory register</h2><p className={`mt-1 text-sm ${mutedClass}`}>Furniture, appliances, fixtures and equipment recorded for this unit. Empty spaces need no inventory.</p></div>{unit.canManage && <Button size="sm" variant="outline" onClick={() => { setEditing(null); setOpen(!open); }}><Plus className="mr-2 h-4 w-4" />{open ? copyText('workspace.closeForm') : 'Add item'}</Button>}</div>
    {open && <form key={editing?.id || 'new'} onSubmit={save} className="mt-5 grid gap-4 border-y border-zinc-200 py-5 sm:grid-cols-2 xl:grid-cols-3 dark:border-zinc-800"><label><span className="mb-1 block text-xs font-medium">Item name</span><input name="name" className={inputClass} required minLength={2} maxLength={160} defaultValue={editing?.name || ''} /></label><label><span className="mb-1 block text-xs font-medium">{copyText('common.category')}</span><select name="category" className={inputClass} defaultValue={editing?.category || 'other'}>{['furniture', 'appliance', 'fixture', 'fitting', 'equipment', 'other'].map((value) => <option key={value} value={value}>{humanize(value)}</option>)}</select></label><label><span className="mb-1 block text-xs font-medium">Quantity</span><input name="quantity" type="number" min={1} max={10000} required className={inputClass} defaultValue={editing?.quantity || 1} /></label><label><span className="mb-1 block text-xs font-medium">{copyText('workspace.condition')}</span><select name="condition" className={inputClass} defaultValue={editing?.condition || 'not_assessed'}>{['not_assessed', 'new', 'good', 'fair', 'poor', 'damaged'].map((value) => <option key={value} value={value}>{humanize(value)}</option>)}</select></label><label><span className="mb-1 block text-xs font-medium">Serial number</span><input name="serialNumber" className={inputClass} maxLength={120} defaultValue={editing?.serialNumber || ''} /></label><label><span className="mb-1 block text-xs font-medium">Purchased / installed</span><input name="acquiredAt" type="date" className={inputClass} defaultValue={editing?.acquiredAt?.slice(0, 10) || ''} /></label><label className="sm:col-span-2 xl:col-span-3"><span className="mb-1 block text-xs font-medium">Replacement or handover notes</span><input name="replacementNotes" className={inputClass} maxLength={1000} defaultValue={editing?.replacementNotes || ''} /></label><div className="flex justify-end gap-2 sm:col-span-2 xl:col-span-3"><Button type="button" variant="outline" disabled={busy} onClick={() => { setOpen(false); setEditing(null); }}>{copyText('common.cancel')}</Button><Button type="submit" disabled={busy} className={actionClass}>{busy ? copyText('common.saving') : editing ? 'Save item' : 'Add item'}</Button></div></form>}
    {error && <p role="alert" className="mt-4 text-sm text-red-700 dark:text-red-300">{error}</p>}{message && <p role="status" className="mt-4 text-sm text-emerald-800 dark:text-emerald-300">{message}</p>}
    {unit.workspace.inventory.length ? <div className="mt-5 overflow-x-auto" tabIndex={0} role="region" aria-label={copyText('workflow.inventory')}><table className="w-full min-w-[660px] text-left text-sm"><thead className={`border-b border-zinc-200 text-xs ${mutedClass} dark:border-zinc-800`}><tr>{['Item', 'Category', 'Quantity', 'Condition', 'Serial number', 'Actions'].map((label) => <th key={label} className="pb-3 pr-4 font-medium">{label}</th>)}</tr></thead><tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">{unit.workspace.inventory.map((item) => <tr key={item.id}><td className="py-3 pr-4 font-medium">{item.name}</td><td className="pr-4">{humanize(item.category)}</td><td className="pr-4 tabular-nums">{item.quantity}</td><td className="pr-4">{humanize(item.condition)}</td><td className="pr-4">{item.serialNumber || '—'}</td><td className="whitespace-nowrap">{unit.canManage && <><Button variant="ghost" size="sm" disabled={busy} onClick={() => { setEditing(item); setOpen(true); }}>{copyText('common.edit')}</Button><Button variant="ghost" size="sm" disabled={busy} onClick={() => void remove(item)}>{copyText('common.remove')}</Button></>}</td></tr>)}</tbody></table></div> : <Empty title="No inventory items" description="Add equipment and fittings when handover or maintenance records need an itemised register." />}
  </section>;
}
