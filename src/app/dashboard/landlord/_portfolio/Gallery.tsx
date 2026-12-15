'use client';

import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Camera, ChevronLeft, ChevronRight, Images, Star, Trash2 } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Cover, s } from './Workspace';
import { count, type Photo } from './model';

export default function Gallery({
  propertyId,
  spaceId,
  name,
  category,
  photos,
  expanded = false,
}: {
  propertyId: string;
  spaceId?: string;
  name: string;
  category: string;
  photos: Photo[];
  expanded?: boolean;
}) {
  const copyText = useTranslations();

  const endpoint = '/api/properties/' + propertyId + (spaceId ? '/spaces/' + spaceId : '') + '/photos';
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [images, setImages] = useState(photos);
  const [index, setIndex] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const active = index === null ? null : images[index];
  const onChange = (i: number | null) => {
    setIndex(i);
    setConfirm(false);
    setError('');
  };

  async function update(action: 'upload' | 'cover' | 'remove', files?: File[]) {
    setBusy(true);
    setError('');
    try {
      if (action === 'upload' && files) {
        for (const [i, file] of files.entries()) {
          const body = new FormData();
          body.append('file', file);
          body.append('setCover', String(!images.length && !i));
          const response = await fetch(endpoint + '/upload', { method: 'POST', body });
          const data = await response.json();
          if (!response.ok || !data.photo) throw new Error(data.error || copyText('workflow.uploadFailed'));
          setImages((current) => [...current, data.photo]);
        }
      } else if (active) {
        const response = await fetch(endpoint, {
          method: action === 'cover' ? 'PATCH' : 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ photoId: active.id }),
        });
        if (!response.ok)
          throw new Error((await response.json()).error || 'Could not update the gallery.');
        const rest = images.filter((p) => p.id !== active.id);
        setImages(
          action === 'cover'
            ? [{ ...active, isCover: true }, ...rest.map((p) => ({ ...p, isCover: false }))]
            : rest
        );
        onChange(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update the gallery.');
    } finally {
      setBusy(false);
      router.refresh();
    }
  }
  return (
    <section className={s.gallery} aria-label={spaceId ? 'Unit photos' : 'Property photos'}>
      <input
        ref={input}
        hidden
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          e.target.value = '';
          if (files.length) void update('upload', files);
        }}
      />
      <div className={s.galleryMain}>
        <Cover category={category} unit={!!spaceId} src={images[0]?.url} name={name} />
        {!!images.length && (
          <button
            aria-label="Preview cover photo"
            className="absolute inset-0"
            onClick={() => onChange(0)}
          />
        )}
        <div className={s.photoTools}>
          {images.length ? (
            <button className={s.btn} onClick={() => onChange(0)}>
              <Images size={15} />
              {count(images.length, 'photo')}
            </button>
          ) : (
            <span>{copyText('common.no')} {spaceId ? 'unit' : 'property'} photos</span>
          )}
          <button className={s.btn} disabled={busy} onClick={() => input.current?.click()}>
            <Camera size={16} />
            {busy ? copyText('workspace.uploading') : copyText('workflow.addPhotos')}
          </button>
        </div>
      </div>
      {images.length > 1 && (
        <div className={expanded ? s.allThumbs : s.thumbs}>
          {images.map((photo, i) => (
            <button key={photo.id} onClick={() => onChange(i)}>
              <img src={photo.url} alt={`${name}, photo ${i + 1}`} />
              {photo.isCover && <Star size={15} fill="currentColor" />}
            </button>
          ))}
        </div>
      )}
      {!active && error && (
        <p role="alert" className={s.danger}>
          {error}
        </p>
      )}
      <Dialog open={!!active} onOpenChange={(open) => !open && !busy && onChange(null)}>
        {active && index !== null && (
          <DialogContent className={`${s.popup} ${s.viewer}`}>
            <DialogTitle>{name}</DialogTitle>
            <DialogDescription>
              Photo {index + 1} of {images.length}
            </DialogDescription>
            <div className={s.preview}>
              <img src={active.url} alt={name} />
              {images.length > 1 && !confirm && !busy && (
                <>
                  <button
                    className={s.iconBtn}
                    aria-label={copyText('discovery.previousPhoto')}
                    onClick={() => onChange((index + images.length - 1) % images.length)}
                  >
                    <ChevronLeft />
                  </button>
                  <button
                    className={s.iconBtn}
                    aria-label={copyText('discovery.nextPhoto')}
                    onClick={() => onChange((index + 1) % images.length)}
                  >
                    <ChevronRight />
                  </button>
                </>
              )}
            </div>
            {error && (
              <p role="alert" className={s.danger}>
                {error}
              </p>
            )}
            <div className={s.actions}>
              {confirm ? (
                <>
                  <strong>Remove this photo from the gallery?</strong>
                  <button className={s.btn} disabled={busy} onClick={() => setConfirm(false)}>
                    {copyText('common.cancel')}
                  </button>
                  <button className={s.remove} disabled={busy} onClick={() => update('remove')}>
                    {copyText('operations.removePhoto')}
                  </button>
                </>
              ) : (
                <>
                  <button
                    className={s.btn}
                    disabled={busy || active.isCover}
                    onClick={() => update('cover')}
                  >
                    <Star size={15} />
                    {active.isCover ? copyText('workspace.coverPhoto') : copyText('operations.setAsCover')}
                  </button>
                  <button className={s.danger} disabled={busy} onClick={() => setConfirm(true)}>
                    <Trash2 size={15} />
                    {copyText('common.remove')}
                  </button>
                </>
              )}
            </div>
          </DialogContent>
        )}
      </Dialog>
    </section>
  );
}
