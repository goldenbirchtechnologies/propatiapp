'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, ArrowLeft, ArrowRight, Check, CheckCircle2, FileText, ImagePlus, Loader2, MapPin, RefreshCw, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

type Location = { id: string; listingId?: string | null; spaceId?: string | null; unitId?: string | null; title: string; address: string; unitLabel?: string | null };
type Evidence = { localId: string; file: File; evidenceId?: string; progress: number; status: 'uploading' | 'uploaded' | 'error'; error?: string };
type CreatedTicket = { id: string; reference: string | null; acknowledgementDueAt: string | null; resolutionDueAt: string | null };

const STEPS = ['Property', 'Category', 'Issue details', 'Priority', 'Evidence', 'Review'];
const CATEGORIES = [
  { key: 'plumbing', label: 'Plumbing', base: 'plumbing' },
  { key: 'electrical', label: 'Electrical', base: 'electrical' },
  { key: 'hvac', label: 'HVAC / Air Conditioning', base: 'other' },
  { key: 'structural', label: 'Structural Damage', base: 'structural' },
  { key: 'roofing', label: 'Roofing and Ceiling', base: 'structural' },
  { key: 'doors_windows', label: 'Doors and Windows', base: 'structural' },
  { key: 'appliances', label: 'Appliances', base: 'other' },
  { key: 'water_supply', label: 'Water Supply', base: 'plumbing' },
  { key: 'drainage', label: 'Drainage', base: 'plumbing' },
  { key: 'pest_control', label: 'Pest Control', base: 'plumbing' },
  { key: 'security', label: 'Security and Access', base: 'security' },
  { key: 'common_area', label: 'Common Area', base: 'structural' },
  { key: 'other', label: 'Other', base: 'other' },
] as const;
const PRIORITIES = [
  { key: 'urgent', label: 'P1 · Critical', detail: 'Immediate danger or severe building failure. Call public emergency services first when anyone is at risk.' },
  { key: 'high', label: 'P2 · High', detail: 'A serious issue that substantially affects safe use of the property.' },
  { key: 'medium', label: 'P3 · Routine', detail: 'A repair that needs attention but does not present immediate danger.' },
  { key: 'low', label: 'P4 · Low', detail: 'A minor issue that can be planned with property management.' },
] as const;
const MAX_FILES = 5;
const MAX_BYTES = 10 * 1024 * 1024;
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const lagosToday = () => new Date(Date.now() + 3600000).toISOString().slice(0, 10);
const lagosDate = (value: string) => new Intl.DateTimeFormat('en-NG', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Lagos' }).format(new Date(value));

function responseError(json: unknown, fallback: string) {
  if (json && typeof json === 'object' && 'error' in json && typeof json.error === 'string') return json.error;
  return fallback;
}

export default function TenantMaintenanceRequestClient() {
  const copyText = useTranslations();

  const [step, setStep] = useState(0);
  const stepHeading = useRef<HTMLSpanElement>(null);
  const previousStep = useRef(step);
  useEffect(() => {
    if (previousStep.current === step) return;
    previousStep.current = step;
    stepHeading.current?.focus({ preventScroll: true });
    stepHeading.current?.scrollIntoView({ block: 'start' });
  }, [step]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [loadingLocations, setLoadingLocations] = useState(true);
  const [locationError, setLocationError] = useState('');
  const [locationId, setLocationId] = useState('');
  const [category, setCategory] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [startedAt, setStartedAt] = useState('');
  const [ongoing, setOngoing] = useState(true);
  const [affectsOthers, setAffectsOthers] = useState(false);
  const [visibleDamage, setVisibleDamage] = useState(false);
  const [appointmentDate, setAppointmentDate] = useState('');
  const [appointmentTime, setAppointmentTime] = useState('');
  const [additionalInstructions, setAdditionalInstructions] = useState('');
  const [priority, setPriority] = useState('medium');
  const [evidence, setEvidence] = useState<Evidence[]>([]);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [created, setCreated] = useState<CreatedTicket | null>(null);
  const submissionKey = useRef<string>('');
  const requestLock = useRef(false);
  const uploads = useRef<Map<string, XMLHttpRequest>>(new Map());

  const selectedLocation = useMemo(() => locations.find((location) => location.id === locationId), [locations, locationId]);
  const selectedCategory = CATEGORIES.find((item) => item.key === category);
  const selectedPriority = PRIORITIES.find((item) => item.key === priority);

  async function loadLocations() {
    setLoadingLocations(true);
    setLocationError('');
    try {
      const response = await fetch('/api/facility/context', { cache: 'no-store' });
      const json = await response.json();
      if (!response.ok) throw new Error(responseError(json, 'Could not load your registered properties.'));
      const available = Array.isArray(json.locations) ? json.locations as Location[] : [];
      setLocations(available);
      setLocationId((current) => current && available.some((item) => item.id === current) ? current : available[0]?.id ?? '');
    } catch (cause) {
      setLocationError(cause instanceof Error ? cause.message : 'Could not load your registered properties.');
    } finally {
      setLoadingLocations(false);
    }
  }

  useEffect(() => { const activeUploads = uploads.current; void loadLocations(); return () => { activeUploads.forEach((xhr) => xhr.abort()); }; }, []);

  function validate(current: number) {
    if (current === 0 && !selectedLocation) return 'Select a registered property or unit before continuing.';
    if (current === 1 && !selectedCategory) return 'Choose the issue category.';
    if (current === 2 && (title.trim().length < 5 || title.trim().length > 200 || description.trim().length < 10 || description.trim().length > 5000)) return 'Enter a title of 5–200 characters and a description of 10–5000 characters.';
    if (current === 3 && !selectedPriority) return 'Choose a priority.';
    if (current === 4 && evidence.some((item) => item.status !== 'uploaded')) return 'Wait for uploads to finish or remove files that could not be uploaded.';
    if (current === 5 && !confirmed) return 'Confirm the request details before submitting.';
    return '';
  }

  function next() {
    const problem = validate(step);
    if (problem) { setError(problem); return; }
    setError(''); setStep((current) => Math.min(current + 1, STEPS.length - 1));
  }

  function uploadFile(file: File) {
    const localId = crypto.randomUUID();
    const item: Evidence = { localId, file, progress: 0, status: 'uploading' };
    setEvidence((current) => [...current, item]);
    const form = new FormData(); form.append('file', file); form.append('kind', 'maintenance');
    const xhr = new XMLHttpRequest(); uploads.current.set(localId, xhr);
    xhr.open('POST', '/api/facility/evidence');
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) setEvidence((current) => current.map((existing) => existing.localId === localId ? { ...existing, progress: Math.round(event.loaded / event.total * 100) } : existing));
    };
    xhr.onload = () => {
      uploads.current.delete(localId);
      let json: { evidence?: { id?: string }; error?: string } = {};
      try { json = JSON.parse(xhr.responseText) as typeof json; } catch { /* The response is handled as an upload error. */ }
      const uploadedEvidenceId = json.evidence?.id;
      if (xhr.status >= 200 && xhr.status < 300 && uploadedEvidenceId) {
        setEvidence((current) => current.map((existing) => existing.localId === localId ? { ...existing, evidenceId: uploadedEvidenceId, progress: 100, status: 'uploaded' } : existing));
      } else {
        setEvidence((current) => current.map((existing) => existing.localId === localId ? { ...existing, status: 'error', error: responseError(json, 'Upload failed. Please try again.') } : existing));
      }
    };
    xhr.onerror = () => { uploads.current.delete(localId); setEvidence((current) => current.map((existing) => existing.localId === localId ? { ...existing, status: 'error', error: 'Network error during upload.' } : existing)); };
    xhr.send(form);
  }

  function chooseFiles(files: FileList | null) {
    if (!files) return;
    setError('');
    const chosen = Array.from(files);
    if (evidence.length + chosen.length > MAX_FILES) { setError('You can attach up to five files.'); return; }
    for (const file of chosen) {
      if (!ACCEPTED.includes(file.type)) { setError('Use JPEG, PNG, WebP or PDF files.'); return; }
      if (file.size > MAX_BYTES) { setError('Each file must be 10 MB or smaller.'); return; }
    }
    chosen.forEach(uploadFile);
  }

  async function removeFile(item: Evidence) {
    uploads.current.get(item.localId)?.abort(); uploads.current.delete(item.localId);
    setEvidence((current) => current.filter((existing) => existing.localId !== item.localId));
    if (item.evidenceId) {
      try { await fetch('/api/facility/evidence/' + encodeURIComponent(item.evidenceId), { method: 'DELETE' }); } catch { /* Server-side cleanup remains possible if deletion fails. */ }
    }
  }

  async function submit() {
    const problem = validate(5);
    if (problem) { setError(problem); return; }
    if (requestLock.current || !selectedLocation || !selectedCategory) return;
    requestLock.current = true; setSubmitting(true); setError('');
    if (!submissionKey.current) submissionKey.current = crypto.randomUUID();
    try {
      const appointment = appointmentDate && appointmentTime ? new Date(appointmentDate + 'T' + appointmentTime + ':00+01:00') : null;
      const started = startedAt ? new Date(startedAt + 'T00:00:00+01:00') : null;
      const response = await fetch('/api/maintenance', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          listingId: selectedLocation.listingId ?? undefined, spaceId: selectedLocation.spaceId ?? undefined, unitId: selectedLocation.unitId ?? undefined,
          title: title.trim(), description: description.trim(), category: selectedCategory.base, subcategory: selectedCategory.key,
          priority, startedAt: started?.toISOString(), ongoing, affectsOthers, visibleDamage,
          preferredAppointmentAt: appointment?.toISOString(), additionalInstructions: additionalInstructions.trim() || undefined,
          evidenceIds: evidence.map((item) => item.evidenceId).filter(Boolean), submissionKey: submissionKey.current,
        }),
      });
      const json = await response.json();
      if (!response.ok || !json.success || !json.data?.id) throw new Error(responseError(json, 'Your request could not be submitted. Please try again.'));
      setCreated({ id: json.data.id, reference: json.data.reference ?? null, acknowledgementDueAt: json.data.acknowledgementDueAt ?? null, resolutionDueAt: json.data.resolutionDueAt ?? null });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Your request could not be submitted. Please try again.');
    } finally { requestLock.current = false; setSubmitting(false); }
  }

  if (created) return <div className="mx-auto max-w-2xl space-y-5 pb-8"><section role="status" className="rounded-xl border border-emerald-200 bg-white p-6 dark:border-emerald-800 dark:bg-zinc-900 sm:p-8"><CheckCircle2 className="h-10 w-10 text-emerald-700 dark:text-emerald-400" /><h1 className="mt-4 text-2xl font-semibold text-zinc-950 dark:text-white">Request submitted</h1><p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-300">Your request has been saved. Its reference is <strong className="break-all text-zinc-900 dark:text-white">{created.reference ?? 'MNT-' + created.id.toUpperCase()}</strong>. Updates will appear on the ticket when recorded.</p>{created.acknowledgementDueAt || created.resolutionDueAt ? <dl className="mt-4 grid gap-3 rounded-lg bg-zinc-50 p-4 text-sm dark:bg-zinc-950">{created.acknowledgementDueAt && <div><dt className="text-zinc-600 dark:text-zinc-400">Acknowledgement target</dt><dd className="font-medium text-zinc-900 dark:text-white">{lagosDate(created.acknowledgementDueAt)}</dd></div>}{created.resolutionDueAt && <div><dt className="text-zinc-600 dark:text-zinc-400">Resolution target</dt><dd className="font-medium text-zinc-900 dark:text-white">{lagosDate(created.resolutionDueAt)}</dd></div>}</dl> : <p className="mt-4 text-sm text-zinc-600 dark:text-zinc-300">No property-specific service target is recorded for this request.</p>}<div className="mt-6 flex flex-col gap-2 sm:flex-row"><Button asChild><Link href={'/dashboard/tenant/maintenance/' + created.id}>View request</Link></Button><Button asChild variant="outline"><Link href="/dashboard/tenant/maintenance">All requests</Link></Button></div></section></div>;

  return <div className="mx-auto max-w-5xl space-y-6 pb-8">

    <header className="border-b border-zinc-200 pb-5 dark:border-zinc-800"><h1 className="text-[30px] font-semibold tracking-tight text-zinc-950 dark:text-white">{copyText('operations.newMaintenanceRequest')}</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-600 dark:text-zinc-300">Describe the issue, add photos and review your request before sending.</p></header>
    <div className="rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
      <div className="border-b border-zinc-200 px-5 py-4 dark:border-zinc-800 sm:px-6"><div className="flex items-center justify-between gap-3"><span ref={stepHeading} tabIndex={-1} className="scroll-mt-6 text-sm font-semibold text-zinc-950 dark:text-white">{STEPS[step]}</span><span className="text-xs font-medium text-zinc-600 dark:text-zinc-300">{copyText('common.step')} {step + 1} of {STEPS.length}</span></div><div className="mt-3 h-1.5 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800"><div className="h-full bg-emerald-600 transition-[width] duration-200 motion-reduce:transition-none" style={{ width: String((step + 1) / STEPS.length * 100) + '%' }} /></div><ol className="mt-3 hidden flex-wrap gap-x-5 gap-y-2 text-xs md:flex">{STEPS.map((name, index) => <li key={name} className={index === step ? 'font-semibold text-emerald-800 dark:text-emerald-300' : 'text-zinc-600 dark:text-zinc-400'} aria-current={index === step ? 'step' : undefined}>{index + 1}. {name}</li>)}</ol></div>
      <div className="space-y-5 px-5 py-6 sm:px-6">
        {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-500/10 dark:text-red-200">{error}</div>}
        {step === 0 && <section className="space-y-4"><div><h2 className="text-lg font-semibold text-zinc-950 dark:text-white">Which property needs attention?</h2><p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">Only properties and units linked to your tenancy are available here.</p></div>{loadingLocations ? <div aria-label="Loading registered properties" className="h-24 animate-pulse rounded-lg bg-zinc-100 motion-reduce:animate-none dark:bg-zinc-800" /> : locationError ? <div role="alert" className="rounded-lg border border-red-200 p-4 dark:border-red-900"><p className="text-sm text-red-800 dark:text-red-200">{locationError}</p><Button variant="outline" className="mt-3" onClick={() => void loadLocations()}><RefreshCw className="mr-1 h-4 w-4" />{copyText('common.retry')}</Button></div> : locations.length === 0 ? <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-5 dark:border-zinc-800 dark:bg-zinc-950"><p className="font-medium text-zinc-900 dark:text-white">No registered tenancy found</p><p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">A maintenance request needs a property or unit linked to your account. Contact property management if your tenancy is missing.</p></div> : <><label className="block text-sm font-medium text-zinc-900 dark:text-white" htmlFor="location">Registered property / unit<select id="location" value={locationId} onChange={(event) => setLocationId(event.target.value)} className="mt-2 h-11 w-full rounded-md border border-zinc-300 bg-white px-3 text-sm text-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white">{locations.map((location) => <option key={location.id} value={location.id}>{location.title}{location.unitLabel ? ' · ' + location.unitLabel : ''}</option>)}</select></label>{selectedLocation && <div className="flex gap-3 rounded-lg bg-zinc-50 p-4 text-sm dark:bg-zinc-950"><MapPin aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-300" /><div><p className="font-medium text-zinc-900 dark:text-white">{selectedLocation.title}{selectedLocation.unitLabel ? ' · ' + selectedLocation.unitLabel : ''}</p><p className="mt-1 text-zinc-600 dark:text-zinc-300">{selectedLocation.address}</p></div></div>}</>}</section>}
        {step === 1 && <section><h2 className="text-lg font-semibold text-zinc-950 dark:text-white">Choose an issue category</h2><p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">Choose the closest match. You can describe the details in the next step.</p><div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{CATEGORIES.map((item) => <label key={item.key} className="cursor-pointer"><input type="radio" name="category" value={item.key} checked={category === item.key} onChange={() => setCategory(item.key)} className="peer sr-only" /><span className="flex min-h-12 items-center rounded-lg border border-zinc-200 px-4 text-sm font-medium text-zinc-800 transition-colors hover:border-emerald-500 peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-600 peer-checked:border-emerald-600 peer-checked:bg-emerald-50 dark:border-zinc-700 dark:text-zinc-100 dark:peer-checked:bg-emerald-500/10">{item.label}</span></label>)}</div></section>}
        {step === 2 && <section className="space-y-5"><div><h2 className="text-lg font-semibold text-zinc-950 dark:text-white">Describe the issue</h2><p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">Specific details help property management assess the request.</p></div><div><Label htmlFor="issue-title">{copyText('workspace.issueTitle')} <span aria-hidden="true">*</span></Label><Input id="issue-title" value={title} onChange={(event) => setTitle(event.target.value)} minLength={5} maxLength={200} className="mt-2" placeholder="For example, kitchen tap is leaking" /><p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">5–200 characters</p></div><div><Label htmlFor="issue-description">Detailed description <span aria-hidden="true">*</span></Label><Textarea id="issue-description" value={description} onChange={(event) => setDescription(event.target.value)} minLength={10} maxLength={5000} rows={5} className="mt-2" placeholder="Describe what happened, where it is, and how it affects the property." /><p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">10–5000 characters</p></div><div className="grid gap-4 sm:grid-cols-2"><div><Label htmlFor="started-at">When did it start?</Label><Input id="started-at" type="date" value={startedAt} onChange={(event) => setStartedAt(event.target.value)} max={lagosToday()} className="mt-2" /></div><div><Label htmlFor="appointment-date">Preferred appointment date</Label><Input id="appointment-date" type="date" value={appointmentDate} onChange={(event) => setAppointmentDate(event.target.value)} min={lagosToday()} className="mt-2" /></div><div><Label htmlFor="appointment-time">Preferred appointment time</Label><Input id="appointment-time" type="time" value={appointmentTime} onChange={(event) => setAppointmentTime(event.target.value)} disabled={!appointmentDate} className="mt-2" /><p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">This is a preference, not a confirmed visit.</p></div></div><fieldset><legend className="text-sm font-medium text-zinc-900 dark:text-white">Current conditions</legend><div className="mt-2 flex flex-col gap-2">{[["ongoing", "The issue is still happening", ongoing, setOngoing], ["others", "Other occupants may be affected", affectsOthers, setAffectsOthers], ["damage", "There is visible damage", visibleDamage, setVisibleDamage]].map(([id, text, checked, setter]) => <label key={String(id)} className="flex min-h-10 items-center gap-2 text-sm text-zinc-700 dark:text-zinc-200"><input type="checkbox" checked={checked as boolean} onChange={(event) => (setter as (value: boolean) => void)(event.target.checked)} className="h-4 w-4 accent-emerald-700" />{String(text)}</label>)}</div></fieldset><div><Label htmlFor="instructions">Additional access instructions</Label><Textarea id="instructions" value={additionalInstructions} onChange={(event) => setAdditionalInstructions(event.target.value)} maxLength={1000} rows={3} className="mt-2" placeholder="Optional details about access or availability" /></div></section>}
        {step === 3 && <section><h2 className="text-lg font-semibold text-zinc-950 dark:text-white">How urgent is this?</h2><p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">Choose the closest level. The final priority may be reviewed after submission.</p><div className="mt-4 space-y-2">{PRIORITIES.map((item) => <label key={item.key} className="block cursor-pointer"><input type="radio" name="priority" value={item.key} checked={priority === item.key} onChange={() => setPriority(item.key)} className="peer sr-only" /><span className="block rounded-lg border border-zinc-200 p-4 transition-colors hover:border-emerald-500 peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-600 peer-checked:border-emerald-600 peer-checked:bg-emerald-50 dark:border-zinc-700 dark:peer-checked:bg-emerald-500/10"><strong className="text-sm text-zinc-950 dark:text-white">{item.label}</strong><span className="mt-1 block text-sm leading-5 text-zinc-600 dark:text-zinc-300">{item.detail}</span></span></label>)}</div><div className="mt-5 rounded-lg border border-red-200 bg-red-50 p-4 dark:border-red-900 dark:bg-red-500/10"><div className="flex gap-2"><AlertTriangle aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-red-700 dark:text-red-300" /><div><p className="text-sm font-semibold text-red-900 dark:text-red-100">Immediate danger?</p><p className="mt-1 text-sm leading-5 text-red-800 dark:text-red-200">Move to safety and call public emergency services. Do not wait for a maintenance ticket to be reviewed.</p><Link href="/dashboard/tenant/maintenance/emergency" className="mt-2 inline-block text-sm font-semibold text-red-900 underline dark:text-red-100">View emergency contacts</Link></div></div></div></section>}
        {step === 4 && <section><h2 className="text-lg font-semibold text-zinc-950 dark:text-white">Add supporting evidence</h2><p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">Optional. Add up to five JPEG, PNG, WebP or PDF files, 10 MB each. Only upload material you can capture safely.</p><label className="mt-4 flex min-h-28 cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-zinc-300 bg-zinc-50 px-4 text-center hover:border-emerald-600 focus-within:ring-2 focus-within:ring-emerald-600 dark:border-zinc-700 dark:bg-zinc-950"><ImagePlus aria-hidden="true" className="h-6 w-6 text-emerald-700 dark:text-emerald-300" /><span className="mt-2 text-sm font-medium text-zinc-900 dark:text-white">Choose files to upload</span><input type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(event) => { chooseFiles(event.target.files); event.target.value = ''; }} className="sr-only" /></label>{evidence.length > 0 && <ul className="mt-4 space-y-2">{evidence.map((item) => <li key={item.localId} className="flex min-w-0 items-start gap-3 rounded-lg border border-zinc-200 p-3 dark:border-zinc-700"><FileText aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-zinc-500" /><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-zinc-900 dark:text-white">{item.file.name}</p><p className="text-xs text-zinc-600 dark:text-zinc-300">{item.status === 'uploaded' ? copyText('workspace.uploaded') : item.status === 'uploading' ? 'Uploading · ' + item.progress + '%' : item.error}</p>{item.status === 'uploading' && <progress value={item.progress} max={100} className="mt-2 h-1.5 w-full accent-emerald-600" aria-label={'Upload progress for ' + item.file.name} />}</div><Button variant="ghost" size="icon" onClick={() => void removeFile(item)} aria-label={'Remove ' + item.file.name}><Trash2 className="h-4 w-4" /></Button></li>)}</ul>}</section>}
        {step === 5 && <section><h2 className="text-lg font-semibold text-zinc-950 dark:text-white">Review your request</h2><p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">Check the details before submitting. You can go back to make changes.</p><dl className="mt-5 grid gap-4 border-y border-zinc-200 py-5 text-sm sm:grid-cols-2 dark:border-zinc-800"><Review label={copyText('workspace.propertyUnit')} value={selectedLocation ? selectedLocation.title + (selectedLocation.unitLabel ? ' · ' + selectedLocation.unitLabel : '') : 'Not selected'} /><Review label={copyText('common.address')} value={selectedLocation?.address ?? 'Not recorded'} /><Review label={copyText('common.category')} value={selectedCategory?.label ?? 'Not selected'} /><Review label={copyText('common.priority')} value={selectedPriority?.label ?? 'Not selected'} /><Review label="Issue" value={title.trim()} /><Review label={copyText('workflow.started')} value={startedAt || 'Not provided'} /><Review label="Ongoing" value={ongoing ? 'Yes' : 'No'} /><Review label="Other occupants affected" value={affectsOthers ? 'Yes' : 'No'} /><Review label="Visible damage" value={visibleDamage ? 'Yes' : 'No'} /><Review label="Preferred appointment" value={appointmentDate && appointmentTime ? appointmentDate + ' at ' + appointmentTime : 'Not provided'} /><Review label="Evidence" value={evidence.length ? evidence.map((item) => item.file.name).join(', ') : 'None'} /><Review label="Access instructions" value={additionalInstructions.trim() || 'None'} /></dl><div className="mt-4"><p className="text-xs font-medium text-zinc-600 dark:text-zinc-400">{copyText('common.description')}</p><p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-zinc-900 dark:text-white">{description.trim()}</p></div><label className="mt-5 flex items-start gap-3 text-sm text-zinc-800 dark:text-zinc-200"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} className="mt-1 h-4 w-4 accent-emerald-700" /><span>I confirm this information is accurate to the best of my knowledge.</span></label></section>}
      </div>
      <div className="flex flex-col-reverse gap-2 border-t border-zinc-200 bg-zinc-50 px-5 py-4 dark:border-zinc-800 dark:bg-zinc-950/50 sm:flex-row sm:justify-between sm:px-6"><Button variant="outline" asChild={step === 0} onClick={step === 0 ? undefined : () => { setError(''); setStep((current) => current - 1); }}>{step === 0 ? <Link href="/dashboard/tenant/maintenance"><ArrowLeft className="mr-1 h-4 w-4" />{copyText('common.cancel')}</Link> : <><ArrowLeft className="mr-1 h-4 w-4" />{copyText('common.back')}</>}</Button>{step < STEPS.length - 1 ? <Button onClick={next} disabled={step === 0 && (loadingLocations || locations.length === 0)} className="min-h-10">{copyText('common.continue')}<ArrowRight className="ml-1 h-4 w-4" /></Button> : <Button onClick={() => void submit()} disabled={submitting || !confirmed || evidence.some((item) => item.status !== 'uploaded')} className="min-h-10">{submitting ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Check className="mr-1 h-4 w-4" />}{submitting ? copyText('common.submitting') : copyText('workflow.submit')}</Button>}</div>
    </div>
  </div>;
}

function Review({ label, value }: { label: string; value: string }) { return <div className="min-w-0"><dt className="text-xs text-zinc-600 dark:text-zinc-400">{label}</dt><dd className="mt-1 break-words font-medium text-zinc-900 dark:text-white">{value}</dd></div>; }
