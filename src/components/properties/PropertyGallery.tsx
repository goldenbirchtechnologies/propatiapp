'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { ChevronLeft, ChevronRight, Images, ShieldCheck, X } from 'lucide-react';

const isVideo = (url: string) => /\.(mp4|webm|mov)(?:\?|$)/i.test(url);

export function PropertyGallery({
  images,
  title,
  verified = false,
}: {
  images: string[];
  title: string;
  verified?: boolean;
}) {
  const copyText = useTranslations();
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState<string[]>([]);
  const touch = useRef<number | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const previous = useCallback(
    () => setActive((index) => (index - 1 + images.length) % images.length),
    [images.length],
  );
  const next = useCallback(
    () => setActive((index) => (index + 1) % images.length),
    [images.length],
  );
  const openGallery = (button: HTMLButtonElement, index = 0) => {
    opener.current = button;
    setActive(index);
    setOpen(true);
  };

  useEffect(() => {
    setActive(0);
    setFailed([]);
    setOpen(false);
  }, [images]);
  useEffect(() => {
    if (!open || images.length < 2) return;
    const key = (event: KeyboardEvent) => {
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        previous();
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        next();
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [open, images.length, next, previous]);

  if (!images.length)
    return (
      <div className="flex min-h-64 items-center justify-center gap-5 rounded-3xl border border-border bg-muted px-6 py-8 text-muted-foreground">
        <Images className="h-8 w-8 shrink-0" aria-hidden="true" />
        <div>
          <p className="font-semibold">{copyText('discovery.photographsAreBeingPrepared')}</p>
          <p className="mt-1 max-w-sm text-sm leading-6">
            {copyText('discovery.theRepresentativeHasNotAddedPropertyPhotosYetAsk')}
          </p>
        </div>
      </div>
    );

  const markFailed = (url: string) =>
    setFailed((current) => (current.includes(url) ? current : [...current, url]));
  const media = (url: string, index: number, lightbox = false) =>
    failed.includes(url) ? (
      <span className="grid h-full w-full place-items-center bg-muted px-4 text-center text-sm font-medium text-muted-foreground">
        {copyText('discovery.mediaTemporarilyUnavailable')}
      </span>
    ) : isVideo(url) ? (
      <video
        src={url}
        controls={lightbox}
        muted={!lightbox}
        playsInline
        preload="metadata"
        onError={() => markFailed(url)}
        className="h-full w-full object-cover"
        aria-label={`${title} video ${index + 1}`}
      />
    ) : (
      <img
        src={url}
        alt={copyText('propertyTools.propertyImageNumber', { property: title, number: index + 1 })}
        loading={index === 0 ? 'eager' : 'lazy'}
        onError={() => markFailed(url)}
        className="h-full w-full object-cover"
      />
    );
  const badge = verified && (
    <span className="pointer-events-none absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-card px-3.5 py-2 text-xs font-medium text-primary shadow-sm">
      <ShieldCheck className="h-4 w-4" aria-hidden="true" />
      {copyText('discovery.verifiedProperty')}
    </span>
  );
  const viewAll = (
    <span className="inline-flex items-center gap-2 rounded-full bg-card px-4 py-2.5 text-xs font-semibold text-foreground shadow-sm sm:text-sm">
      <Images className="h-4 w-4 shrink-0" aria-hidden="true" />
      {copyText('discovery.viewAllMedia')} ({images.length})
    </span>
  );

  return (
    <section aria-label={copyText('discovery.propertyMedia')}>
      <div
        className="relative overflow-hidden rounded-3xl bg-muted md:hidden"
        onTouchStart={(event) => {
          touch.current = event.touches[0].clientX;
        }}
        onTouchEnd={(event) => {
          if (touch.current === null) return;
          const movement = event.changedTouches[0].clientX - touch.current;
          if (movement > 45) previous();
          else if (movement < -45) next();
          touch.current = null;
        }}
      >
        <button
          type="button"
          aria-label={copyText('discovery.viewAllMedia')}
          onClick={(event) => openGallery(event.currentTarget, active)}
          className="block aspect-[4/3] w-full text-left"
        >
          {media(images[Math.min(active, images.length - 1)], active)}
        </button>
        {badge}
        <button
          type="button"
          onClick={(event) => openGallery(event.currentTarget, active)}
          className="absolute bottom-3 right-3"
        >
          {viewAll}
        </button>
        {images.length > 1 && (
          <>
            <button
              type="button"
              aria-label={copyText('discovery.previousPhoto')}
              onClick={previous}
              className="absolute left-3 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-card/95 text-foreground"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              aria-label={copyText('discovery.nextPhoto')}
              onClick={next}
              className="absolute right-3 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-card/95 text-foreground"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </>
        )}
      </div>
      <div className="relative hidden h-[360px] grid-cols-12 gap-3 overflow-hidden rounded-3xl md:grid lg:h-[460px]">
        <div className={`relative min-h-0 ${images.length > 1 ? 'col-span-7' : 'col-span-12'}`}>
          <button
            type="button"
            aria-label={copyText('discovery.viewAllMedia')}
            onClick={(event) => openGallery(event.currentTarget)}
            className="h-full w-full overflow-hidden bg-muted text-left transition-opacity hover:opacity-90"
          >
            {media(images[0], 0)}
          </button>
          {badge}
        </div>
        {images.length > 1 && (
          <div
            className={`col-span-5 grid min-h-0 gap-3 ${images.length > 3 ? 'grid-cols-2 grid-rows-2' : 'grid-cols-1'}`}
          >
            {images.slice(1, 5).map((url, index, thumbnails) => (
              <button
                key={url + index}
                type="button"
                aria-label={
                  index === thumbnails.length - 1
                    ? copyText('discovery.viewAllMedia')
                    : copyText('propertyTools.propertyImageNumber', {
                        property: title,
                        number: index + 2,
                      })
                }
                onClick={(event) => openGallery(event.currentTarget, index + 1)}
                className={`relative min-h-0 overflow-hidden bg-muted text-left transition-opacity hover:opacity-90 ${thumbnails.length === 3 && index === 2 ? 'col-span-2' : ''}`}
              >
                {media(url, index + 1)}
                {index === thumbnails.length - 1 && (
                  <span className="absolute inset-0 flex items-center justify-center bg-[#181d1a]/45 p-3">
                    {viewAll}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
        {images.length === 1 && (
          <button
            type="button"
            onClick={(event) => openGallery(event.currentTarget)}
            className="absolute bottom-4 right-4"
          >
            {viewAll}
          </button>
        )}
      </div>
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[70] bg-[#0b1711]/95" />
          <Dialog.Content
            aria-describedby={undefined}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              opener.current?.focus();
            }}
            className="fixed inset-0 z-[70] flex flex-col items-center justify-center p-4 text-white outline-none"
          >
            <Dialog.Title className="sr-only">
              {copyText('discovery.propertyGallery')} — {title}
            </Dialog.Title>
            <Dialog.Close
              aria-label={copyText('discovery.closeGallery')}
              className="absolute right-4 top-4 z-10 grid h-11 w-11 place-items-center rounded-full bg-white/15 hover:bg-white/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
            >
              <X />
            </Dialog.Close>
            <div className="max-h-[78dvh] w-full max-w-6xl overflow-hidden rounded-md [&_img]:max-h-[78dvh] [&_img]:object-contain [&_video]:max-h-[78dvh] [&_video]:object-contain">
              {media(images[Math.min(active, images.length - 1)], active, true)}
            </div>
            {images.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={previous}
                  aria-label={copyText('discovery.previousPhoto')}
                  className="absolute left-2 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/15 hover:bg-white/25 sm:left-6"
                >
                  <ChevronLeft />
                </button>
                <button
                  type="button"
                  onClick={next}
                  aria-label={copyText('discovery.nextPhoto')}
                  className="absolute right-2 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/15 hover:bg-white/25 sm:right-6"
                >
                  <ChevronRight />
                </button>
              </>
            )}
            <p aria-live="polite" className="mt-4 text-sm tabular-nums">
              {active + 1} / {images.length}
            </p>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </section>
  );
}
