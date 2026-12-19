'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useEffect, useRef, useState, type ReactNode, type ComponentProps } from 'react';
import { useTranslations } from 'next-intl';
import { Building2, ChevronLeft, ChevronRight, Heart, Scale, ShieldCheck } from 'lucide-react';
import { PORTALS } from '@/lib/portal-registry';
import type PropertyCard from './MarketplaceCard';
import { listingPath } from './discovery-links';
import { money } from './marketplace';
import styles from './stays.module.css';

const path = PORTALS.shortlets.entryPath;
const placeHref = (location: string) => path + '?' + new URLSearchParams({ location });
const savedKey = 'propatibox:shortlet-destinations';
const destinations = [
  { city: 'Lagos', places: ['Lekki Phase 1', 'Victoria Island', 'Ikoyi', 'Ikeja', 'Oniru', 'Yaba', 'Ajah', 'Surulere'] },
  { city: 'Abuja', places: ['Maitama', 'Wuse 2', 'Asokoro', 'Jabi', 'Gwarinpa', 'Garki', 'Guzape', 'Utako'] },
  { city: '', places: ['Port Harcourt', 'Ibadan', 'Enugu', 'Benin City', 'Calabar', 'Kano', 'Uyo', 'Abeokuta'] },
];
const regions = ['Rivers', 'Oyo', 'Enugu', 'Edo', 'Cross River', 'Kano', 'Akwa Ibom', 'Ogun'];
const places = destinations.flatMap(({ city, places }) => places.map((name, index) => ({
  name, city, region: city || regions[index],
})));

function Row({ title, href, children }: { title: string; href?: string; children: ReactNode }) {
  const t = useTranslations('common');
  const rail = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });
  useEffect(() => {
    const element = rail.current!;
    const update = () => {
      const start = element.scrollLeft <= 1;
      const end = element.scrollLeft + element.clientWidth >= element.scrollWidth - 1;
      setEdges(prev => prev.start === start && prev.end === end ? prev : { start, end });
    };
    const resize = new ResizeObserver(update);
    resize.observe(element);
    element.addEventListener('scroll', update);
    update();
    return () => { resize.disconnect(); element.removeEventListener('scroll', update); };
  }, [children]);

  function move(direction: number) {
    const element = rail.current!;
    const step = element.children[1] as HTMLElement | undefined;
    if (!step) return;
    const width = step.offsetLeft - (element.children[0] as HTMLElement).offsetLeft;
    element.scrollBy({ left: direction * width * Math.max(1, Math.round(element.clientWidth / width)) });
  }

  return (
    <section className={styles.row} aria-label={title}>
      <div className={styles.rowHead}>
        <h2>{href ? <Link href={href}>{title}<ChevronRight size={19} aria-hidden /></Link> : title}</h2>
        {!(edges.start && edges.end) && (
          <div className={styles.controls}>
            <button type="button" disabled={edges.start} onClick={() => move(-1)} aria-label={t('previous') + ' · ' + title}><ChevronLeft size={16} /></button>
            <button type="button" disabled={edges.end} onClick={() => move(1)} aria-label={t('next') + ' · ' + title}><ChevronRight size={16} /></button>
          </div>
        )}
      </div>
      <div className={styles.rail} ref={rail}>{children}</div>
    </section>
  );
}

function SaveButton({ saved, label, toggle }: { saved: boolean; label: string; toggle: () => void }) {
  return (
    <button className={styles.heart} type="button" aria-pressed={saved} aria-label={label} title={label} onClick={toggle}>
      <Heart size={23} aria-hidden />
    </button>
  );
}

export function StayCard({ listing, context, saved, onSave, compared, compareDisabled, onCompare }: ComponentProps<typeof PropertyCard>) {
  const t = useTranslations();
  const [failed, setFailed] = useState(false);
  const title = listing.title || t('discovery.propertyListing');
  const where = [listing.area, listing.state].filter(Boolean).join(', ');
  return (
    <article className={styles.card}>
      <Link href={listingPath(listing.id, context)}>
        <div className={styles.photo} data-listing-photo>
          {listing.image && !failed
            ? <img src={listing.image} alt="" loading="lazy" onError={() => setFailed(true)} />
            : <span><Building2 aria-hidden />{t('discovery.photosPending')}</span>}
          {listing.verified && <strong><ShieldCheck size={14} aria-hidden />{t('common.verified')}</strong>}
        </div>
        <h3 title={title}>{title}</h3>
        {where && <p>{where}</p>}
        <p>{t('staySearch.nightly', { amount: money(listing.price) })}</p>
      </Link>
      <SaveButton saved={saved} label={saved ? t('discovery.removeFromSaved') : t('staySearch.saveStay', { title })} toggle={onSave} />
      <button type="button" className={styles.compare} aria-pressed={compared} disabled={compareDisabled} onClick={onCompare}
        aria-label={t(compared ? 'discovery.removeFromComparison' : 'discovery.addToCompare') + ' · ' + title}>
        <Scale size={16} aria-hidden />
      </button>
    </article>
  );
}

export default function StayDiscovery({ children, loading, error, retry, compareHref }: {
  children: ReactNode[];
  loading: boolean;
  error: boolean;
  retry: () => void;
  compareHref?: string;
}) {
  const t = useTranslations();
  const [saved, setSaved] = useState<string[]>([]);
  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(savedKey) || '[]');
      if (Array.isArray(stored)) setSaved(places.map(place => place.name).filter(name => stored.includes(name)));
    } catch { /* Private browsing still supports in-memory selections. */ }
  }, []);

  function togglePlace(name: string) {
    const next = saved.includes(name) ? saved.filter(place => place !== name) : [...saved, name];
    setSaved(next);
    try { localStorage.setItem(savedKey, JSON.stringify(next)); } catch { /* Storage disabled. */ }
  }

  function destination({ name, region }: typeof places[number]) {
    const selected = saved.includes(name);
    const image = name.toLowerCase().replaceAll(' ', '-');
    return (
      <article key={name} className={styles.card}>
        <Link href={placeHref(name)} prefetch={false}>
          <div className={styles.photo}>
            <Image src={'/images/shortlets/' + image + '.webp'} width={560} height={520} alt="" />
          </div>
          <h3>{name}</h3>
          <p>{region}, Nigeria</p>
        </Link>
        <SaveButton saved={selected} label={t(selected ? 'staySearch.removePlace' : 'staySearch.savePlace', { place: name })}
          toggle={() => togglePlace(name)} />
      </article>
    );
  }

  return (
    <div className={styles.feed} id="marketplace-results">
      {compareHref && <Link className={styles.compareLink} href={compareHref}>{t('discovery.viewComparison')}</Link>}
      {loading ? (
        <div className={styles.skeleton} aria-label={t('public.loadingProperties')} role="status">
          {Array.from({ length: 7 }, (_, i) => <div key={i} className={styles.photo} />)}
        </div>
      ) : error ? (
        <div role="alert" className={styles.message}>
          {t('discovery.weCouldntLoadProperties')} <button type="button" onClick={retry}>{t('common.tryAgain')}</button>
        </div>
      ) : children.length > 0 && (
        <Row title={t('staySearch.latest')} href={path + '?sort=newest'}>{children}</Row>
      )}
      {destinations.map(({ city }) => (
        <Row key={city} title={city ? t('staySearch.explore', { city }) : t('staySearch.more')}
          href={city ? placeHref(city) : undefined}>
          {places.filter(place => place.city === city).map(destination)}
        </Row>
      ))}
      {saved.length > 0 && (
        <Row title={t('staySearch.saved')}>{places.filter(place => saved.includes(place.name)).map(destination)}</Row>
      )}
      <div className={styles.end}>
        {!loading && !error && (children.length
          ? <Link href={path + '?sort=newest'}>{t('staySearch.moreStays')}</Link>
          : <p>{t('discovery.thereAreNoListingsInThisCategoryYet')}</p>)}
      </div>
    </div>
  );
}
