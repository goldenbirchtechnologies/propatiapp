'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ChevronLeft, ChevronRight, LayoutGrid, Pause, Play } from 'lucide-react';
import type { GalleryPreview } from '@/components/properties/PropertyGallery';
import styles from './rental-detail.module.css';

export function RentalMedia({ active, count, open, media, select, expand }: GalleryPreview) {
  const t = useTranslations();
  const [playing, setPlaying] = useState(false);
  const [visible, setVisible] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    setPlaying(!window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (!container.current || !('IntersectionObserver' in window)) {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(container.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || !playing || open || count < 2) return;
    const timer = window.setTimeout(() => select((active + 1) % count), 6500);
    return () => window.clearTimeout(timer);
  }, [visible, playing, open, count, active, select]);

  function go(index: number) {
    setPlaying(false);
    select((index + count) % count);
  }

  const firstDot = Math.max(0, Math.min(active - 2, count - 5));
  return (
    <div
      className={styles.carousel}
      ref={container}
      onKeyDown={(event) => {
        if (event.key === 'ArrowLeft') go(active - 1);
        if (event.key === 'ArrowRight') go(active + 1);
      }}
    >
      <button
        type="button"
        className={styles.photo}
        aria-label={t('discovery.viewAllMedia')}
        onTouchStart={({ touches }) => {
          touch.current = { x: touches[0].clientX, y: touches[0].clientY };
        }}
        onTouchEnd={({ changedTouches }) => {
          if (!touch.current) return;
          const dx = changedTouches[0].clientX - touch.current.x;
          const dy = changedTouches[0].clientY - touch.current.y;
          if (Math.abs(dx) > Math.max(45, Math.abs(dy))) go(active + (dx < 0 ? 1 : -1));
          touch.current = null;
        }}
        onClick={(event) => expand(event.currentTarget)}
      >
        <span key={active}>{media}</span>
      </button>
      <button
        type="button"
        className={styles.allPhotos}
        onClick={(event) => expand(event.currentTarget)}
      >
        <LayoutGrid size={18} aria-hidden /> {t('rentalDetail.photos')} ({count})
      </button>
      {count > 1 && (
        <>
          <button
            type="button"
            className={styles.prev}
            aria-label={t('discovery.previousPhoto')}
            onClick={() => go(active - 1)}
          >
            <ChevronLeft />
          </button>
          <button
            type="button"
            className={styles.next}
            aria-label={t('discovery.nextPhoto')}
            onClick={() => go(active + 1)}
          >
            <ChevronRight />
          </button>
          <div className={styles.slides}>
            <div className={styles.dots}>
              {Array.from({ length: Math.min(count, 5) }, (_, index) => firstDot + index).map((i) => (
                <button
                  type="button"
                  key={i}
                  aria-current={i === active ? 'true' : undefined}
                  aria-label={t('rentalDetail.photoNumber', { number: i + 1, count })}
                  onClick={() => go(i)}
                />
              ))}
            </div>
            <button
              type="button"
              className={styles.play}
              onClick={() => setPlaying((value) => !value)}
              aria-label={t(playing ? 'rentalDetail.pause' : 'rentalDetail.play')}
            >
              {playing ? (
                <Pause size={15} fill="currentColor" />
              ) : (
                <Play size={15} fill="currentColor" />
              )}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
