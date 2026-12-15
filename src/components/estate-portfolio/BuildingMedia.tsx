'use client';

import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import Image from 'next/image';
import { ArrowDown, ArrowUp, Check, Download, FileText, ImagePlus, MoreHorizontal, Search, UploadCloud } from 'lucide-react';
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { EmptyState, fieldClass, formatDate, primaryButtonClass, secondaryButtonClass, titleCase } from './primitives';
import type { BuildingDetailResponse } from './types';

type Building = BuildingDetailResponse['data']['building'];
const categories = { ownership: 'Ownership', floor_plan: 'Floor plan', inspection_report: 'Inspection report', permit: 'Permit / certificate', insurance: 'Insurance', other: 'Other' };
type UploadResult = { url: string; publicId?: string; name: string; mimeType: string; sizeBytes: number };

function uploadFile(url: string, file: File, photo: boolean, progress: (n: number) => void): Promise<UploadResult> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest(); xhr.open('POST', url); xhr.responseType = 'json'; xhr.timeout = 120000;
    xhr.upload.onprogress = (event) => { if (event.lengthComputable) progress(Math.round(event.loaded / event.total * 100)); };
    xhr.onerror = () => reject(new Error('Connection lost. Please try the upload again.'));
    xhr.ontimeout = () => reject(new Error('The upload timed out. Please try again.'));
    xhr.onload = () => xhr.status >= 200 && xhr.status < 300 ? resolve(xhr.response.data) : reject(new Error(xhr.response?.error || 'The file could not be uploaded.'));
    const form = new FormData(); form.set('file', file); form.set('resourceType', photo ? 'image' : 'document'); xhr.send(form);
  });
}

export function BuildingMedia({ building, orgId, canManage, onChanged }: { building: Building; orgId: string; canManage: boolean; onChanged: () => Promise<void> }) {
  const copyText = useTranslations();

  const [mode, setMode] = useState('photo');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);
  const [replacement, setReplacement] = useState<number | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{ photo?: number; document?: string; name: string } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const replaceInput = useRef<HTMLInputElement>(null);
  const base = `/api/orgs/${orgId}/buildings/${building.id}`;
  const gallery = [...new Set([...(building.coverImageUrl ? [building.coverImageUrl] : []), ...(building.gallery || [])])];
  // Preserve the stored gallery order; a cover image is independent of ordering.
  const photos = building.gallery?.length ? [...building.gallery, ...gallery.filter((url) => !building.gallery?.includes(url))] : gallery;
  const documents = building.documents.filter((doc) => doc.name.toLowerCase().includes(query.toLowerCase()) && (!category || doc.type === category));

  async function request(url: string, method: string, body?: unknown) {
    const response = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    const result = await response.json(); if (!response.ok) throw new Error(result.error || 'Could not save this change.');
  }
  async function mutate(work: () => Promise<void>, success: string) {
    setBusy(true); setError(''); setMessage('');
    try { await work(); await onChanged(); setMessage(success); setPendingDelete(null); }
    catch (reason) { setError(reason instanceof Error ? reason.message : copyText('workflow.retry')); }
    finally { setBusy(false); }
  }
  async function upload(files: File[], replaceAt: number | null = null) {
    if (!files.length || busy || !canManage) return;
    const isPhoto = replaceAt !== null || mode === 'photo';
    const formats = isPhoto ? ['image/jpeg', 'image/png', 'image/webp'] : ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
    if (files.some((file) => !formats.includes(file.type) || file.size <= 0 || file.size > 25 * 1024 * 1024)) { setError('Choose a JPEG, PNG, WebP' + (isPhoto ? '' : ' or PDF') + ' between 1 byte and 25 MB.'); return; }
    if (isPhoto && replaceAt === null && photos.length + files.length > 20) { setError('A building can have up to 20 photos. Remove a photo before uploading another.'); return; }
    const nextGallery = [...photos];
    let cover = building.coverImageUrl;
    let completed = 0;
    setBusy(true); setError(''); setMessage('');
    try {
      for (const file of files) {
        setProgress(0); setMessage(`Uploading ${file.name} (${completed + 1} of ${files.length})`);
        const uploaded = await uploadFile(`/api/orgs/${orgId}/buildings/uploads`, file, isPhoto, setProgress);
        if (isPhoto) {
          if (replaceAt !== null) { if (cover === nextGallery[replaceAt]) cover = uploaded.url; nextGallery[replaceAt] = uploaded.url; }
          else nextGallery.push(uploaded.url);
          cover ||= uploaded.url;
          await request(base, 'PATCH', { gallery: nextGallery, coverImageUrl: cover });
        } else await request(`${base}/documents`, 'POST', { ...uploaded, type: mode });
        completed++;
      }
      setMessage(`${completed} ${completed === 1 ? 'file' : 'files'} uploaded successfully.`);
    } catch (reason) { setError(`${completed ? `${completed} files saved. ` : ''}${reason instanceof Error ? reason.message : 'Upload failed.'}`); setMessage(''); }
    finally {
      setProgress(null); setReplacement(null);
      try { await onChanged(); }
      catch { setError((current) => current || 'The upload finished, but the file list could not be refreshed. Refresh the building records before uploading again.'); }
      setBusy(false);
      if (input.current) input.current.value = ''; if (replaceInput.current) replaceInput.current.value = '';
    }
  }
  function move(index: number, direction: number) {
    const next = [...photos]; [next[index], next[index + direction]] = [next[index + direction], next[index]];
    void mutate(() => request(base, 'PATCH', { gallery: next }), 'Photo order updated.');
  }
  async function remove() {
    if (!pendingDelete) return;
    await mutate(async () => {
      if (pendingDelete.document) await request(`${base}/documents?documentId=${encodeURIComponent(pendingDelete.document)}`, 'DELETE');
      else if (pendingDelete.photo !== undefined) {
        const removed = photos[pendingDelete.photo]; const next = photos.filter((_, i) => i !== pendingDelete.photo);
        await request(base, 'PATCH', { gallery: next, coverImageUrl: building.coverImageUrl === removed ? next[0] || null : building.coverImageUrl });
      }
    }, 'File removed from this building.');
  }
  return <div className="space-y-6">
    {canManage && <section className="rounded-card border border-border bg-card p-5" aria-label="Upload building files">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-base font-semibold">Add photos & documents</h2><p className="mt-1 text-sm text-muted-foreground">Keep building records together. Documents stay private to your organization.</p></div><select aria-label="Upload category" className={`${fieldClass} sm:w-52`} disabled={busy} value={mode} onChange={(e) => setMode(e.target.value)}><option value="photo">Building photo</option>{Object.entries(categories).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
      <div onDragOver={(e) => { e.preventDefault(); if (!busy) setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={(e) => { e.preventDefault(); setDragging(false); void upload(Array.from(e.dataTransfer.files)); }} className={`flex flex-col items-center justify-center gap-2 rounded-btn border border-dashed px-4 py-7 text-center ${dragging ? 'border-primary bg-primary/5' : 'border-border bg-muted/20'}`}>
        <UploadCloud className="h-6 w-6 text-muted-foreground" /><p className="text-sm font-medium">Drop files here, or choose from your device</p><p className="text-xs text-muted-foreground">JPEG, PNG, WebP{mode === 'photo' ? ' · 20 photos per building' : ' or PDF'} · up to 25 MB per file</p>
        <input ref={input} type="file" className="sr-only" tabIndex={-1} aria-label="Building files" disabled={busy} multiple accept={mode === 'photo' ? 'image/jpeg,image/png,image/webp' : 'image/jpeg,image/png,image/webp,application/pdf'} onChange={(e) => void upload(Array.from(e.target.files || []))} />
        <button disabled={busy} onClick={() => input.current?.click()} className={`${secondaryButtonClass} mt-2`}><ImagePlus className="h-4 w-4" />{busy ? 'Saving files…' : 'Choose files'}</button>
      </div>
      {progress !== null && <div className="mt-3"><progress className="h-2 w-full accent-emerald-700" max={100} value={progress} aria-label="File upload progress" /><p className="mt-1 text-xs text-muted-foreground">{progress === 100 ? 'Upload received. Saving file…' : `${progress}% uploaded`}</p></div>}
    </section>}
    {error && <p role="alert" className="rounded-btn border border-red-500/30 bg-red-500/5 p-3 text-sm text-red-800 dark:text-red-300">{error}</p>}
    {message && <p role="status" className="flex items-center gap-2 text-sm text-primary"><Check className="h-4 w-4" />{message}</p>}
    <section aria-labelledby="building-photos"><div className="mb-4"><h2 id="building-photos" className="text-base font-semibold">Building photographs <span className="font-normal text-muted-foreground">{photos.length} / 20</span></h2><p className="mt-1 text-sm text-muted-foreground">Exterior, interiors, common areas and facilities.</p></div>
      {!photos.length ? <EmptyState compact icon={ImagePlus} title="Add a view of this building" description="Upload photographs to make the building and its shared facilities easier to identify." /> : <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">{photos.map((url, index) => <figure key={`${url}-${index}`} className="min-w-0 overflow-hidden rounded-btn border border-border bg-card"><a className="relative block aspect-[4/3] bg-muted" href={url} target="_blank" rel="noreferrer"><Image unoptimized fill sizes="(max-width: 768px) 50vw, 25vw" src={url} alt={`${building.name}, photograph ${index + 1}`} className="object-cover" /></a><figcaption className="flex items-center justify-between gap-2 px-3 py-2"><span className="text-sm">{url === building.coverImageUrl ? <span className="flex items-center gap-1.5 font-medium text-primary"><Check className="h-3.5 w-3.5" />{copyText('workspace.coverPhoto')}</span> : copyText('workflow.photo', { value: index + 1 })}</span>{canManage && <DropdownMenu><DropdownMenuTrigger asChild><button disabled={busy} aria-label={`Photo ${index + 1} actions`} className="grid h-9 w-9 place-items-center rounded-md hover:bg-muted"><MoreHorizontal className="h-4 w-4" /></button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem disabled={url === building.coverImageUrl} onSelect={() => void mutate(() => request(base, 'PATCH', { coverImageUrl: url }), 'Cover photo updated.')}>{copyText('operations.setAsCover')}</DropdownMenuItem><DropdownMenuItem onSelect={() => { setReplacement(index); replaceInput.current?.click(); }}>Replace photo</DropdownMenuItem><DropdownMenuItem disabled={index === 0} onSelect={() => move(index, -1)}><ArrowUp className="mr-2 h-4 w-4" />Move earlier</DropdownMenuItem><DropdownMenuItem disabled={index === photos.length - 1} onSelect={() => move(index, 1)}><ArrowDown className="mr-2 h-4 w-4" />Move later</DropdownMenuItem><DropdownMenuItem className="text-red-700 dark:text-red-300" onSelect={() => setPendingDelete({ photo: index, name: `Photo ${index + 1}` })}>{copyText('operations.removePhoto')}</DropdownMenuItem></DropdownMenuContent></DropdownMenu>}</figcaption></figure>)}</div>}
      <input ref={replaceInput} type="file" className="sr-only" tabIndex={-1} aria-label="Replacement photograph" accept="image/jpeg,image/png,image/webp" onChange={(e) => { if (e.target.files?.[0] && replacement !== null) void upload([e.target.files[0]], replacement); }} />
    </section>
    <section className="overflow-hidden rounded-card border border-border bg-card" aria-labelledby="building-documents"><div className="border-b border-border p-5"><h2 id="building-documents" className="text-base font-semibold">{copyText('navigation.documents')} <span className="font-normal text-muted-foreground">{building.documents.length}</span></h2><p className="mt-1 text-sm text-muted-foreground">Supporting records are never automatically added to marketplace listings.</p><div className="mt-4 flex flex-col gap-2 sm:flex-row"><label className="relative flex-1"><span className="sr-only">Search documents</span><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><input className={`${fieldClass} pl-9`} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search document name…" /></label><select aria-label="Filter document category" className={`${fieldClass} sm:w-52`} value={category} onChange={(e) => setCategory(e.target.value)}><option value="">{copyText('common.allCategories')}</option>{[...new Set([...Object.keys(categories), ...building.documents.map((doc) => doc.type)])].map((value) => <option key={value} value={value}>{categories[value as keyof typeof categories] || titleCase(value)}</option>)}</select></div></div>
      {!documents.length ? <p className="px-5 py-10 text-center text-sm text-muted-foreground">{query || category ? 'No documents match this search.' : 'No documents yet. Add an ownership document, floor plan or inspection report.'}</p> : <ul className="divide-y divide-border">{documents.map((doc) => <li key={doc.id} className="flex items-center gap-3 p-4"><FileText className="hidden h-6 w-6 shrink-0 text-muted-foreground sm:block" /><div className="min-w-0 flex-1"><p className="break-words text-sm font-medium">{doc.name}</p><p className="mt-1 text-xs leading-5 text-muted-foreground">{categories[doc.type as keyof typeof categories] || titleCase(doc.type)} · {doc.mimeType?.split('/')[1]?.toUpperCase() || copyText('common.file')}{doc.sizeBytes ? ` · ${(Number(doc.sizeBytes) / 1024 / 1024).toFixed(2)} MB` : ''} · {formatDate(doc.createdAt)}{doc.uploadedByName ? ` · ${doc.uploadedByName}` : ''}</p></div><a href={`${base}/documents?documentId=${encodeURIComponent(doc.id)}`} target="_blank" rel="noreferrer" aria-label={`Download ${doc.name}`} className="grid h-10 w-10 shrink-0 place-items-center rounded-md border border-border hover:bg-muted"><Download className="h-4 w-4" /></a>{canManage && <DropdownMenu><DropdownMenuTrigger asChild><button disabled={busy} aria-label={copyText('workflow.actions', { value: doc.name })} className="grid h-10 w-10 shrink-0 place-items-center rounded-md hover:bg-muted"><MoreHorizontal className="h-4 w-4" /></button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem onSelect={() => setPendingDelete({ document: doc.id, name: doc.name })} className="text-red-700 dark:text-red-300">{copyText('operations.removeDocument')}</DropdownMenuItem></DropdownMenuContent></DropdownMenu>}</li>)}</ul>}
    </section>
    <AlertDialog open={!!pendingDelete} onOpenChange={(open) => { if (!open && !busy) setPendingDelete(null); }}><AlertDialogContent><AlertDialogTitle>{copyText('common.remove')} {pendingDelete?.name}?</AlertDialogTitle><AlertDialogDescription>This removes the file from this building’s records. Upload it again if you need it later.</AlertDialogDescription>{error && <p role="alert" className="text-sm text-red-700">{error}</p>}<div className="mt-4 flex justify-end gap-2"><AlertDialogCancel disabled={busy}>{copyText('common.cancel')}</AlertDialogCancel><button className={primaryButtonClass} disabled={busy} onClick={() => void remove()}>{busy ? 'Removing…' : 'Remove file'}</button></div></AlertDialogContent></AlertDialog>
  </div>;
}
