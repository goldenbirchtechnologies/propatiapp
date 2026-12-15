'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Images, X } from 'lucide-react';

const isVideo = (url: string) => /\.(mp4|webm|mov)(?:\?|$)/i.test(url);

export function PropertyGallery({ images, title }: { images: string[]; title: string }) {
  const copyText = useTranslations();

  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState<string[]>([]);
  const touch = useRef<number | null>(null);
  const close = useRef<HTMLButtonElement>(null);
  const previous = () => setActive((index) => (index - 1 + images.length) % images.length);
  const next = () => setActive((index) => (index + 1) % images.length);

  useEffect(() => {
    if (!open) return;
    close.current?.focus();
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
      if (event.key === 'ArrowLeft') previous();
      if (event.key === 'ArrowRight') next();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [open, images.length]);

  if (!images.length) return <div className="flex min-h-44 items-center gap-5 rounded-xl border border-border bg-muted px-6 py-8 text-muted-foreground sm:min-h-56"><Images className="h-8 w-8 shrink-0" aria-hidden="true" /><div><p className="font-semibold">{copyText('discovery.photographsAreBeingPrepared')}</p><p className="mt-1 max-w-sm text-sm leading-6">{copyText('discovery.theRepresentativeHasNotAddedPropertyPhotosYetAsk')}</p></div></div>;

  const markFailed = (url: string) => setFailed((current) => current.includes(url) ? current : [...current, url]);
  const media = (url: string, index: number, lightbox = false) => failed.includes(url)
    ? <span className="grid h-full w-full place-items-center bg-muted px-4 text-center text-sm font-medium text-muted-foreground">{copyText('discovery.mediaTemporarilyUnavailable')}</span>
    : isVideo(url)
      ? <video src={url} controls={lightbox} muted={!lightbox} playsInline onError={() => markFailed(url)} className="h-full w-full object-cover" aria-label={`${title} video ${index + 1}`} />
      : <img src={url} alt={`${title} — photo ${index + 1}`} onError={() => markFailed(url)} className="h-full w-full object-cover" />;

  return <section aria-label={copyText('discovery.propertyMedia')}>
    <div className="relative overflow-hidden rounded-xl bg-muted md:hidden" onTouchStart={(event) => { touch.current = event.touches[0].clientX; }} onTouchEnd={(event) => { if (touch.current === null) return; const movement = event.changedTouches[0].clientX - touch.current; if (Math.abs(movement) > 45) movement > 0 ? previous() : next(); touch.current = null; }}>
      <button type="button" onClick={() => setOpen(true)} className="block aspect-[4/3] w-full text-left">{media(images[active], active)}</button>
      <div className="absolute bottom-3 right-3 rounded-md bg-[#10251d]/85 px-2.5 py-1 text-xs font-semibold text-white">{active + 1} / {images.length}</div>
      {images.length > 1 && <><button type="button" aria-label={copyText('discovery.previousPhoto')} onClick={previous} className="absolute left-3 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-card/90 text-primary"><ChevronLeft className="h-5 w-5" /></button><button type="button" aria-label={copyText('discovery.nextPhoto')} onClick={next} className="absolute right-3 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-card/90 text-primary"><ChevronRight className="h-5 w-5" /></button></>}
    </div>
    {images.length >= 5 ? <div className="hidden h-[420px] grid-cols-4 grid-rows-2 gap-2 overflow-hidden rounded-xl md:grid"><button type="button" onClick={() => { setActive(0); setOpen(true); }} className="col-span-2 row-span-2 overflow-hidden bg-muted text-left">{media(images[0], 0)}</button>{images.slice(1, 5).map((url, index) => <button key={url + index} type="button" onClick={() => { setActive(index + 1); setOpen(true); }} className="relative overflow-hidden bg-muted text-left">{media(url, index + 1)}{index === 3 && images.length > 5 && <span className="absolute inset-0 grid place-items-center bg-[#10251d]/55 text-sm font-semibold text-white">+{images.length - 5} more</span>}</button>)}</div> : <div className="hidden md:block"><button type="button" onClick={() => { setActive(0); setOpen(true); }} className="block h-[420px] w-full overflow-hidden rounded-xl bg-muted text-left">{media(images[0], 0)}</button>{images.length > 1 && <div className="mt-2 grid grid-cols-3 gap-2">{images.slice(1).map((url, index) => <button key={url + index} type="button" onClick={() => { setActive(index + 1); setOpen(true); }} className="aspect-[3/2] overflow-hidden rounded-md bg-muted text-left">{media(url, index + 1)}</button>)}</div>}</div>}
    <div className="mt-3 flex items-center justify-between text-sm text-muted-foreground"><span>{images.length} {images.some(isVideo) ? (images.length === 1 ? copyText('discovery.mediaItem') : copyText('discovery.mediaItems')) : (images.length === 1 ? 'photo' : 'photos')}</span><button type="button" onClick={() => setOpen(true)} className="font-semibold text-primary underline-offset-4 hover:underline">{copyText('discovery.viewAllMedia')}</button></div>
    {open && <div role="dialog" aria-modal="true" aria-label={copyText('discovery.propertyGallery')} className="fixed inset-0 z-[70] flex flex-col items-center justify-center bg-[#0b1711]/95 p-4 text-white"><button ref={close} type="button" onClick={() => setOpen(false)} aria-label={copyText('discovery.closeGallery')} className="absolute right-4 top-4 grid h-11 w-11 place-items-center rounded-full bg-white/15 hover:bg-white/25"><X /></button><div className="max-h-[82dvh] w-full max-w-6xl overflow-hidden rounded-md [&_img]:max-h-[82dvh] [&_img]:object-contain [&_video]:max-h-[82dvh] [&_video]:object-contain">{media(images[active], active, true)}</div>{images.length > 1 && <><button type="button" onClick={previous} aria-label={copyText('discovery.previousPhoto')} className="absolute left-2 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/15 hover:bg-white/25 sm:left-6"><ChevronLeft /></button><button type="button" onClick={next} aria-label={copyText('discovery.nextPhoto')} className="absolute right-2 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/15 hover:bg-white/25 sm:right-6"><ChevronRight /></button></>}<p className="mt-4 text-sm">{active + 1} of {images.length}</p></div>}
  </section>;
}
