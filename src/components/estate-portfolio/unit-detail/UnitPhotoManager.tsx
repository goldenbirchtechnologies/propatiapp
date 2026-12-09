'use client';

import { useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, ImagePlus, Image as ImageIcon, Trash2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import type { UnitPhoto } from './types';
import { actionClass, mutedClass, panelClass } from './shared';

const MAX_BYTES = 25 * 1024 * 1024;
const FORMATS = ['image/jpeg', 'image/png', 'image/webp'];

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
  const input = useRef<HTMLInputElement>(null);
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [dragPhoto, setDragPhoto] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ name: string; value: number; index: number; total: number } | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [preview, setPreview] = useState<UnitPhoto | null>(null);
  const [removing, setRemoving] = useState<UnitPhoto | null>(null);
  const endpoint = `/api/orgs/${orgId}/units/${unitId}/images`;

  async function upload(files: FileList | File[] | null) {
    if (!files?.length || busyRef.current || !canManage) return;
    const selected = Array.from(files);
    setError(''); setMessage('');
    const invalid = selected.find((file) => !FORMATS.includes(file.type) || file.size <= 0 || file.size > MAX_BYTES);
    if (invalid) { setError(`${invalid.name}: choose a JPEG, PNG or WebP image between 1 byte and 25 MB.`); return; }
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
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true); setError(''); setMessage('');
    try {
      const response = await fetch(`${endpoint}${suffix}`, { method, headers: { 'Content-Type': 'application/json' }, ...(method === 'PATCH' ? { body: JSON.stringify(body) } : {}) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not update photos.');
      await onChange(); setMessage(success); setRemoving(null);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not update photos.'); }
    finally { busyRef.current = false; setBusy(false); }
  }

  function move(from: number, to: number) {
    if (from === to || from < 0 || to < 0 || to >= photos.length) return;
    const ids = photos.map((photo) => photo.id); const [id] = ids.splice(from, 1); ids.splice(to, 0, id);
    void update({ action: 'reorder', imageIds: ids }, 'Photo order updated.');
  }

  return <section className={`${panelClass} p-4 sm:p-5`} aria-labelledby="unit-photos-heading">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h2 id="unit-photos-heading" className="text-base font-semibold">Unit photos <span className={`ml-1 text-sm font-normal ${mutedClass}`}>{photos.length}/20</span></h2><p className={`mt-1 text-xs ${mutedClass}`}>Your gallery is used when creating a marketplace listing.</p></div>
      {canManage && <Button size="sm" className={actionClass} onClick={() => input.current?.click()} disabled={busy || photos.length >= 20}><Upload className="mr-2 h-4 w-4" />Upload Photos</Button>}
    </div>
    <input ref={input} className="hidden" type="file" accept={FORMATS.join(',')} multiple aria-label="Select unit photos" onChange={(event) => void upload(event.target.files)} />
    <div className={cn('mt-4 rounded-[8px] transition-colors motion-reduce:transition-none', dragging && 'bg-emerald-50 ring-2 ring-emerald-700 dark:bg-emerald-950')}
      onDragOver={(event) => { if (canManage && event.dataTransfer.types.includes('Files')) { event.preventDefault(); setDragging(true); } }}
      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragging(false); }}
      onDrop={(event) => { if (!canManage || !event.dataTransfer.files.length) return; event.preventDefault(); setDragging(false); void upload(event.dataTransfer.files); }}>
      {photos.length ? <ol className="flex gap-3 overflow-x-auto pb-2" aria-label="Unit photo order">{photos.map((photo, index) => <li key={photo.id} className="w-44 shrink-0 sm:w-48" draggable={canManage && !busy}
        onDragStart={(event) => { setDragPhoto(photo.id); event.dataTransfer.setData('text/plain', photo.id); }} onDragEnd={() => setDragPhoto(null)}
        onDragOver={(event) => { if (dragPhoto) event.preventDefault(); }} onDrop={(event) => { if (!dragPhoto) return; event.preventDefault(); move(photos.findIndex((item) => item.id === dragPhoto), index); setDragPhoto(null); }}>
        <button className="block h-28 w-full overflow-hidden rounded-[8px] bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 dark:bg-zinc-800" onClick={() => setPreview(photo)} aria-label={`Preview photo ${index + 1}${photo.isCover ? ', cover photo' : ''}`}>
          {/* User uploads include local paths as well as Cloudinary URLs. */}
          <img src={photo.url} alt={`Unit ${unitNumber}, photo ${index + 1}`} className="h-full w-full object-cover" loading="lazy" draggable={false} />
        </button>
        <div className="mt-2 flex items-center justify-between gap-1">
          {canManage ? <button disabled={busy || photo.isCover} onClick={() => void update({ action: 'cover', imageId: photo.id }, 'Cover photo updated.')} className="rounded py-1 text-xs font-medium text-emerald-900 hover:underline focus-visible:ring-2 focus-visible:ring-emerald-700 disabled:cursor-default disabled:no-underline dark:text-emerald-300">{photo.isCover ? <><Check className="mr-1 inline h-3 w-3" />Cover photo</> : 'Set as cover'}</button> : <span className={`text-xs ${mutedClass}`}>{photo.isCover ? 'Cover photo' : `Photo ${index + 1}`}</span>}
          {canManage && <Button variant="ghost" size="icon-sm" disabled={busy} onClick={() => setRemoving(photo)} aria-label={`Remove photo ${index + 1}`}><Trash2 className="h-3.5 w-3.5" /></Button>}
        </div>
        {canManage && <div className="flex items-center justify-between text-xs text-zinc-600 dark:text-zinc-400"><span>{index + 1} of {photos.length}</span><div className="flex"><Button variant="ghost" size="icon-sm" disabled={busy || index === 0} aria-label={`Move photo ${index + 1} earlier`} onClick={() => move(index, index - 1)}><ArrowLeft className="h-3.5 w-3.5" /></Button><Button variant="ghost" size="icon-sm" disabled={busy || index === photos.length - 1} aria-label={`Move photo ${index + 1} later`} onClick={() => move(index, index + 1)}><ArrowRight className="h-3.5 w-3.5" /></Button></div></div>}
      </li>)}{canManage && photos.length < 20 && <li className="shrink-0"><button disabled={busy} onClick={() => input.current?.click()} className="flex h-28 w-32 flex-col items-center justify-center gap-2 rounded-[8px] border border-dashed border-zinc-300 text-sm text-zinc-600 hover:border-emerald-800 hover:bg-zinc-50 focus-visible:ring-2 focus-visible:ring-emerald-700 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-900"><ImagePlus className="h-5 w-5" />Add photos</button></li>}</ol> : <div className="flex flex-col items-start gap-3 rounded-[8px] border border-dashed border-zinc-300 bg-zinc-50 p-5 sm:flex-row sm:items-center dark:border-zinc-700 dark:bg-zinc-900/50"><ImageIcon className="h-8 w-8 shrink-0 text-zinc-400" /><div><h3 className="text-sm font-medium">Give this unit a first impression</h3><p className={`mt-1 text-sm ${mutedClass}`}>{canManage ? 'Drag photos here, or use Upload Photos to choose your images.' : 'Photos will appear here when your property manager adds them.'}</p></div></div>}
    </div>
    <p className={`mt-2 text-xs ${mutedClass}`}>{canManage ? 'JPEG, PNG or WebP · Up to 25 MB each · Drag thumbnails or use the arrows to reorder.' : 'The cover photo is featured in new listings.'}</p>
    {progress && <div className="mt-3" role="status"><div className={`mb-1 flex justify-between gap-2 text-xs ${mutedClass}`}><span className="truncate">{progress.value === 100 ? 'Saving' : 'Uploading'} {progress.name} ({progress.index}/{progress.total})</span><span>{progress.value}%</span></div><progress value={progress.value} max={100} className="h-1.5 w-full accent-emerald-800" aria-label={`Uploading ${progress.name}`} /></div>}
    {error && <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-300">{error}</p>}
    <p role="status" className="mt-1 text-xs text-emerald-800 dark:text-emerald-300">{message}</p>
    <Dialog open={!!preview} onOpenChange={(open) => { if (!open) setPreview(null); }}><DialogContent className="max-w-4xl rounded-[12px]"><DialogHeader><DialogTitle>Unit {unitNumber} · Photo preview</DialogTitle><DialogDescription>{preview?.isCover ? 'Current cover photo' : 'Unit gallery'}</DialogDescription></DialogHeader>{preview && <img src={preview.url} alt={`Unit ${unitNumber} enlarged photo`} className="max-h-[65dvh] w-full object-contain" />}</DialogContent></Dialog>
    <Dialog open={!!removing} onOpenChange={(open) => { if (!open && !busy) setRemoving(null); }}><DialogContent className="rounded-[12px]"><DialogHeader><DialogTitle>Remove this photo?</DialogTitle><DialogDescription>It will be removed from the unit gallery. Copies already used in existing marketplace listings will remain.</DialogDescription></DialogHeader><div className="flex justify-end gap-2"><Button variant="outline" disabled={busy} onClick={() => setRemoving(null)}>Keep photo</Button><Button variant="destructive" disabled={busy} onClick={() => removing && void update({}, 'Photo removed.', 'DELETE', `?imageId=${encodeURIComponent(removing.id)}`)}>{busy ? 'Removing…' : 'Remove photo'}</Button></div></DialogContent></Dialog>
  </section>;
}
