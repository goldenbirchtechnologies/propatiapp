'use client';

import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, ImagePlus, Image as ImageIcon, Pencil, Replace, Trash2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import type { UnitPhoto } from './types';
import { actionClass, mutedClass, panelClass } from './shared';

const MAX_BYTES = 25 * 1024 * 1024;
const FORMATS = ['image/jpeg', 'image/png', 'image/webp'];
const CATEGORIES = [
  ['exterior', 'Exterior'], ['living_room', 'Living room'], ['bedroom', 'Bedrooms'],
  ['bathroom', 'Bathrooms'], ['kitchen', 'Kitchen'], ['dining', 'Dining area'],
  ['facilities', 'Facilities'], ['parking', 'Parking'], ['common_area', 'Building / common areas'],
  ['floor_plan', 'Floor plans'], ['other', 'Other'],
] as const;

function uploadFile(url: string, file: File, onProgress: (value: number) => void): Promise<{ url: string; publicId?: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.timeout = 120000;
    xhr.upload.onprogress = (event) => { if (event.lengthComputable) onProgress(Math.round(event.loaded / event.total * 100)); };
    xhr.onerror = () => reject(new Error('Connection lost. Please try again.'));
    xhr.ontimeout = () => reject(new Error('Upload timed out. Please try again.'));
    xhr.onload = () => {
      try {
        const result = JSON.parse(xhr.responseText);
        if (xhr.status < 200 || xhr.status >= 300) reject(new Error(result.error || 'Could not upload this photo.'));
        else resolve(result.data);
      } catch { reject(new Error('The upload service returned an invalid response.')); }
    };
    const form = new FormData(); form.set('file', file); form.set('resourceType', 'image'); xhr.send(form);
  });
}

export function UnitPhotoManager({ orgId, unitId, unitNumber, photos, canManage, onChange }: {
  orgId: string; unitId: string; unitNumber: string; photos: UnitPhoto[]; canManage: boolean; onChange: () => Promise<unknown>;
}) {
  const copyText = useTranslations();

  const input = useRef<HTMLInputElement>(null);
  const replacementInput = useRef<HTMLInputElement>(null);
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [dragPhoto, setDragPhoto] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ name: string; value: number; index: number; total: number } | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [preview, setPreview] = useState<UnitPhoto | null>(null);
  const [removing, setRemoving] = useState<UnitPhoto | null>(null);
  const [editingPhoto, setEditingPhoto] = useState<UnitPhoto | null>(null);
  const [caption, setCaption] = useState('');
  const [category, setCategory] = useState<string>('other');
  const [publishApproved, setPublishApproved] = useState(false);
  const [replacingPhoto, setReplacingPhoto] = useState<UnitPhoto | null>(null);
  const endpoint = `/api/orgs/${orgId}/units/${unitId}/images`;

  async function upload(files: FileList | File[] | null) {
    if (!files?.length || busyRef.current || !canManage) return;
    const selected = Array.from(files);
    setError(''); setMessage('');
    const invalid = selected.find((file) => !FORMATS.includes(file.type) || file.size <= 0 || file.size > MAX_BYTES);
    if (invalid) { setError(`${invalid.name}: choose a JPEG, PNG or WebP image between 1 byte and 25 MB.`); return; }
    if (new Set(selected.map((file) => `${file.name.toLowerCase()}:${file.size}`)).size !== selected.length) { setError('Remove duplicate files from this selection before uploading.'); return; }
    if (photos.length + selected.length > 20) { setError(`A unit can have 20 photos. You have ${20 - photos.length} spaces remaining.`); return; }
    busyRef.current = true; setBusy(true);
    let added = 0;
    try {
      for (const [index, file] of selected.entries()) {
        setProgress({ name: file.name, value: 0, index: index + 1, total: selected.length });
        const data = await uploadFile(`/api/orgs/${orgId}/buildings/uploads`, file, (value) => setProgress({ name: file.name, value, index: index + 1, total: selected.length }));
        const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: data.url, publicId: data.publicId || undefined }) });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Photo uploaded but could not be attached. Please try again.');
        added++;
      }
      setMessage(`${added} photo${added === 1 ? '' : 's'} uploaded.`);
    } catch (reason) { setError(`${added ? `${added} photo(s) saved. ` : ''}${reason instanceof Error ? reason.message : 'Could not upload photos.'}`); }
    finally { await onChange(); busyRef.current = false; setBusy(false); setProgress(null); if (input.current) input.current.value = ''; }
  }

  async function update(body: object, success: string, method = 'PATCH', suffix = '') {
    if (busyRef.current) return false;
    busyRef.current = true; setBusy(true); setError(''); setMessage('');
    try {
      const response = await fetch(`${endpoint}${suffix}`, { method, headers: { 'Content-Type': 'application/json' }, ...(method === 'PATCH' ? { body: JSON.stringify(body) } : {}) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not update photos.');
      await onChange(); setMessage(success); setRemoving(null); return true;
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not update photos.'); return false; }
    finally { busyRef.current = false; setBusy(false); }
  }

  function move(from: number, to: number) {
    if (from === to || from < 0 || to < 0 || to >= photos.length) return;
    const ids = photos.map((photo) => photo.id); const [id] = ids.splice(from, 1); ids.splice(to, 0, id);
    void update({ action: 'reorder', imageIds: ids }, 'Photo order updated.');
  }

  async function replacePhoto(file: File | undefined) {
    if (!file || !replacingPhoto || busyRef.current) return;
    if (!FORMATS.includes(file.type) || file.size <= 0 || file.size > MAX_BYTES) { setError('Choose a JPEG, PNG or WebP image up to 25 MB.'); return; }
    busyRef.current = true; setBusy(true); setError(''); setMessage('');
    try {
      setProgress({ name: file.name, value: 0, index: 1, total: 1 });
      const data = await uploadFile(`/api/orgs/${orgId}/buildings/uploads`, file, (value) => setProgress({ name: file.name, value, index: 1, total: 1 }));
      const response = await fetch(endpoint, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'replace', imageId: replacingPhoto.id, ...data }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not replace this photo.');
      await onChange(); setMessage('Photo replaced. Review publication approval again.'); setReplacingPhoto(null);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not replace this photo.'); }
    finally { busyRef.current = false; setBusy(false); setProgress(null); if (replacementInput.current) replacementInput.current.value = ''; }
  }

  function editPhoto(photo: UnitPhoto) {
    setCaption(photo.caption || ''); setCategory(photo.category || 'other');
    setPublishApproved(photo.publishApproved); setEditingPhoto(photo);
  }

  return <section className={`${panelClass} p-4 sm:p-5`} aria-labelledby="unit-photos-heading">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h2 id="unit-photos-heading" className="text-base font-semibold">Media & gallery <span className={`ml-1 text-sm font-normal ${mutedClass}`}>{photos.length}/20</span></h2><p className={`mt-1 text-xs ${mutedClass}`}>Unit photos stay internal until you approve them for a new marketplace listing. Existing listing copies remain separate.</p></div>
      {canManage && <Button size="sm" className={actionClass} onClick={() => input.current?.click()} disabled={busy || photos.length >= 20}><Upload className="mr-2 h-4 w-4" />Upload Photos</Button>}
    </div>
    <input ref={input} className="hidden" type="file" accept={FORMATS.join(',')} multiple aria-label="Select unit photos" onChange={(event) => void upload(event.target.files)} />
    <input ref={replacementInput} className="hidden" type="file" accept={FORMATS.join(',')} aria-label="Select replacement photo" onChange={(event) => void replacePhoto(event.target.files?.[0])} />
    <div className={cn('mt-4 rounded-[8px] transition-colors motion-reduce:transition-none', dragging && 'bg-emerald-50 ring-2 ring-emerald-700 dark:bg-emerald-950')}
      onDragOver={(event) => { if (canManage && event.dataTransfer.types.includes('Files')) { event.preventDefault(); setDragging(true); } }}
      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragging(false); }}
      onDrop={(event) => { if (!canManage || !event.dataTransfer.files.length) return; event.preventDefault(); setDragging(false); void upload(event.dataTransfer.files); }}>
      {photos.length ? <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" aria-label="Unit photo order">{photos.map((photo, index) => <li key={photo.id} className={cn('min-w-0 rounded-lg border border-zinc-200 p-2 dark:border-zinc-800', photo.isCover && 'sm:col-span-2')} draggable={canManage && !busy}
        onDragStart={(event) => { setDragPhoto(photo.id); event.dataTransfer.setData('text/plain', photo.id); }} onDragEnd={() => setDragPhoto(null)}
        onDragOver={(event) => { if (dragPhoto) event.preventDefault(); }} onDrop={(event) => { if (!dragPhoto) return; event.preventDefault(); move(photos.findIndex((item) => item.id === dragPhoto), index); setDragPhoto(null); }}>
        <button className={cn('block h-40 w-full overflow-hidden rounded-[8px] bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 dark:bg-zinc-800', photo.isCover && 'sm:h-52')} onClick={() => setPreview(photo)} aria-label={`Preview photo ${index + 1}${photo.isCover ? ', cover photo' : ''}`}>
          {/* User uploads include local paths as well as Cloudinary URLs. */}
          <img src={photo.url} alt={`Unit ${unitNumber}, photo ${index + 1}`} className="h-full w-full object-cover" loading="lazy" draggable={false} />
        </button>
        <div className="mt-2 flex items-center justify-between gap-1">
          {canManage ? <button disabled={busy || photo.isCover} onClick={() => void update({ action: 'cover', imageId: photo.id }, 'Cover photo updated.')} className="rounded py-1 text-xs font-medium text-emerald-900 hover:underline focus-visible:ring-2 focus-visible:ring-emerald-700 disabled:cursor-default disabled:no-underline dark:text-emerald-300">{photo.isCover ? <><Check className="mr-1 inline h-3 w-3" />{copyText('workspace.coverPhoto')}</> : copyText('operations.setAsCover')}</button> : <span className={`text-xs ${mutedClass}`}>{photo.isCover ? copyText('workspace.coverPhoto') : copyText('workflow.photo', { value: index + 1 })}</span>}
          {canManage && <Button variant="ghost" size="icon-sm" disabled={busy} onClick={() => setRemoving(photo)} aria-label={`Remove photo ${index + 1}`}><Trash2 className="h-3.5 w-3.5" /></Button>}
        </div>
        <p className={`truncate text-xs ${mutedClass}`}>{CATEGORIES.find(([value]) => value === photo.category)?.[1] || copyText('common.other')}{photo.caption ? ` · ${photo.caption}` : ''}</p>
        <p className={cn('mt-1 text-xs font-medium', photo.publishApproved ? 'text-emerald-800 dark:text-emerald-300' : mutedClass)}>{photo.publishApproved ? 'Approved for new listings' : 'Internal only'}</p>
        {canManage && <div className="mt-2 flex flex-wrap gap-1"><Button variant="outline" size="sm" disabled={busy} onClick={() => editPhoto(photo)}><Pencil className="mr-1 h-3 w-3" />{copyText('common.details')}</Button><Button variant="ghost" size="sm" disabled={busy} onClick={() => { setReplacingPhoto(photo); replacementInput.current?.click(); }}><Replace className="mr-1 h-3 w-3" />Replace</Button></div>}
        {canManage && <div className="flex items-center justify-between text-xs text-zinc-600 dark:text-zinc-400"><span>{index + 1} of {photos.length}</span><div className="flex"><Button variant="ghost" size="icon-sm" disabled={busy || index === 0} aria-label={`Move photo ${index + 1} earlier`} onClick={() => move(index, index - 1)}><ArrowLeft className="h-3.5 w-3.5" /></Button><Button variant="ghost" size="icon-sm" disabled={busy || index === photos.length - 1} aria-label={`Move photo ${index + 1} later`} onClick={() => move(index, index + 1)}><ArrowRight className="h-3.5 w-3.5" /></Button></div></div>}
      </li>)}{canManage && photos.length < 20 && <li><button disabled={busy} onClick={() => input.current?.click()} className="flex h-40 w-full flex-col items-center justify-center gap-2 rounded-[8px] border border-dashed border-zinc-300 text-sm text-zinc-600 hover:border-emerald-800 hover:bg-zinc-50 focus-visible:ring-2 focus-visible:ring-emerald-700 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-900"><ImagePlus className="h-5 w-5" />{copyText('workflow.addPhotos')}</button></li>}</ol> : <div className="flex flex-col items-start gap-3 rounded-[8px] border border-dashed border-zinc-300 bg-zinc-50 p-5 sm:flex-row sm:items-center dark:border-zinc-700 dark:bg-zinc-900/50"><ImageIcon className="h-8 w-8 shrink-0 text-zinc-400" /><div><h3 className="text-sm font-medium">Start this unit’s media record</h3><p className={`mt-1 text-sm ${mutedClass}`}>{canManage ? 'Drag photos here or choose files. Then add a category, caption and publication approval.' : 'Photos will appear here when your property manager adds them.'}</p></div></div>}
    </div>
    <p className={`mt-2 text-xs ${mutedClass}`}>{canManage ? 'JPEG, PNG or WebP · Up to 25 MB each · Drag thumbnails or use the arrows to reorder. Floor plans are kept separate from listing photographs.' : 'Only approved photos are copied to new listings.'}</p>
    {progress && <div className="mt-3" role="status"><div className={`mb-1 flex justify-between gap-2 text-xs ${mutedClass}`}><span className="truncate">{progress.value === 100 ? 'Saving' : 'Uploading'} {progress.name} ({progress.index}/{progress.total})</span><span>{progress.value}%</span></div><progress value={progress.value} max={100} className="h-1.5 w-full accent-emerald-800" aria-label={`Uploading ${progress.name}`} /></div>}
    {error && <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-300">{error}</p>}
    <p role="status" className="mt-1 text-xs text-emerald-800 dark:text-emerald-300">{message}</p>
    <Dialog open={!!preview} onOpenChange={(open) => { if (!open) setPreview(null); }}><DialogContent className="max-w-4xl rounded-[12px]"><DialogHeader><DialogTitle>{copyText('common.unit')} {unitNumber} · Photo preview</DialogTitle><DialogDescription>{preview?.isCover ? 'Current cover photo' : 'Unit gallery'}</DialogDescription></DialogHeader>{preview && <img src={preview.url} alt={`Unit ${unitNumber} enlarged photo`} className="max-h-[65dvh] w-full object-contain" />}</DialogContent></Dialog>
    <Dialog open={!!editingPhoto} onOpenChange={(open) => { if (!open && !busy) setEditingPhoto(null); }}><DialogContent className="rounded-[12px]"><DialogHeader><DialogTitle>Photo details</DialogTitle><DialogDescription>Choose how this image is described and whether it may be copied to a new listing.</DialogDescription></DialogHeader>{editingPhoto && <form onSubmit={(event) => { event.preventDefault(); void update({ action: 'metadata', imageId: editingPhoto.id, caption, category, publishApproved }, 'Photo details saved.').then((saved) => { if (saved) setEditingPhoto(null); }); }} className="space-y-4"><label className="block text-sm font-medium">{copyText('common.category')}<select className="mt-1 w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950" value={category} onChange={(event) => setCategory(event.target.value)}>{CATEGORIES.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label><label className="block text-sm font-medium">Caption<input className="mt-1 w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950" maxLength={180} value={caption} onChange={(event) => setCaption(event.target.value)} placeholder="Describe this image" /></label><label className="flex items-start gap-3 rounded-md border border-zinc-200 p-3 text-sm dark:border-zinc-800"><input type="checkbox" checked={category !== 'floor_plan' && publishApproved} disabled={category === 'floor_plan'} onChange={(event) => setPublishApproved(event.target.checked)} className="mt-1 accent-emerald-800" /><span><strong className="block">Approve for new marketplace listings</strong><span className={mutedClass}>{category === 'floor_plan' ? 'Floor plans stay in the internal unit gallery.' : 'Existing listings are independent; this approval affects future listing drafts only.'}</span></span></label><div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setEditingPhoto(null)}>{copyText('common.cancel')}</Button><Button type="submit" disabled={busy} className={actionClass}>{busy ? copyText('common.saving') : 'Save details'}</Button></div></form>}</DialogContent></Dialog>
    <Dialog open={!!removing} onOpenChange={(open) => { if (!open && !busy) setRemoving(null); }}><DialogContent className="rounded-[12px]"><DialogHeader><DialogTitle>Remove this photo?</DialogTitle><DialogDescription>It will be removed from the unit gallery. Copies already used in existing marketplace listings will remain.</DialogDescription></DialogHeader><div className="flex justify-end gap-2"><Button variant="outline" disabled={busy} onClick={() => setRemoving(null)}>Keep photo</Button><Button variant="destructive" disabled={busy} onClick={() => removing && void update({}, 'Photo removed.', 'DELETE', `?imageId=${encodeURIComponent(removing.id)}`)}>{busy ? 'Removing…' : copyText('operations.removePhoto')}</Button></div></DialogContent></Dialog>
  </section>;
}
