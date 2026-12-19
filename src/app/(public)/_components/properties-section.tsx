'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ArrowRight, ArrowUpRight, Check, ChevronDown, Search, ShieldCheck } from 'lucide-react';
import { motion } from 'motion/react';
import {
  buildSearchParams,
  categories,
  emptyFilters,
  listingParams,
  normalizeListing,
  type Filters,
  type Listing,
} from '@/components/properties/marketplace';
import { listingPath, searchContext } from '@/components/properties/discovery-links';
import PropertyCard from '@/components/properties/MarketplaceCard';
import { stayWindow } from '@/lib/domains/shortlets';
import { useStaticLabel } from '@/i18n/labels';
import type { Selection } from './homepage';
import s from './home.module.css';

const markets = ['rent', 'buy', 'short-let', 'commercial', 'land'] as const;
type Market = (typeof markets)[number];
type Props = {
  location: string;
  onLocation: (value: string) => void;
  signedIn: boolean;
  compare: Selection;
};

function Latest({
  market,
  signedIn,
  compare,
}: Pick<Props, 'signedIn' | 'compare'> & { market: Market }) {
  const t = useTranslations();
  const router = useRouter();
  const [listings, setListings] = useState<Listing[] | null>();
  const [retry, setRetry] = useState(0);
  const [saved, setSaved] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const context = searchContext(market, new URLSearchParams({ sort: 'newest' }));

  useEffect(() => {
    if (!signedIn) return;
    try {
      const ids = JSON.parse(localStorage.getItem('propatibox:saved') || '[]');
      if (Array.isArray(ids)) setSaved(ids);
    } catch {
      /* Storage may be disabled. */
    }
  }, [signedIn]);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    const params = listingParams(market, emptyFilters, 'newest', 1);
    params.set('limit', '3');
    const timeout = setTimeout(() => controller.abort(), 15000);
    setListings(undefined);
    fetch('/api/listings?' + params, { signal: controller.signal })
      .then(async (r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (current)
          setListings(Array.isArray(data?.listings) ? data.listings.map(normalizeListing) : null);
      })
      .catch(() => {
        if (current) setListings(null);
      })
      .finally(() => clearTimeout(timeout));
    return () => {
      current = false;
      controller.abort();
      clearTimeout(timeout);
    };
  }, [market, retry]);

  async function save(id: string) {
    if (busy) return;
    if (!signedIn) {
      router.push('/sign-in?redirect_url=' + encodeURIComponent(listingPath(id, context)));
      return;
    }
    setBusy(true);
    setNotice('');
    try {
      const response = await fetch('/api/listings/' + id + '/save', {
        method: saved.includes(id) ? 'DELETE' : 'POST',
      });
      const result = await response.json();
      if (!response.ok || typeof result.saved !== 'boolean') throw new Error();
      const ids = saved.filter((item) => item !== id);
      if (result.saved) ids.push(id);
      setSaved(ids);
      try {
        localStorage.setItem('propatibox:saved', JSON.stringify(ids));
      } catch {
        /* Keep in memory. */
      }
    } catch {
      setNotice(t('discovery.saveFailed'));
    } finally {
      setBusy(false);
    }
  }

  if (listings === undefined)
    return (
      <div className={s.loading} role="status">
        {t('common.loading')}
      </div>
    );
  if (!listings?.length)
    return (
      <div className={s.empty} role="status">
        <p>
          {listings
            ? t('public.noPropertiesInThisCategoryYet')
            : t('public.weCouldnTLoadTheLatestProperties')}
        </p>
        {!listings && (
          <button className={s.link} onClick={() => setRetry((r) => r + 1)}>
            {t('common.tryAgain')}
          </button>
        )}
        <Link className={s.link} href="/properties">
          {t('public.viewAllProperties')} <ArrowUpRight size={16} />
        </Link>
      </div>
    );
  return (
    <>
      <div role="status">{notice}</div>
      <div className={s.listings}>
        {listings.map((item) => (
          <div className={s.listing} key={item.id}>
            <PropertyCard
              listing={item}
              context={context}
              view="grid"
              saved={saved.includes(item.id)}
              onSave={() => save(item.id)}
              compared={compare.ids.includes(item.id)}
              compareDisabled={compare.ids.length >= compare.max && !compare.ids.includes(item.id)}
              onCompare={() => {
                if (!compare.toggle(item.id)) setNotice(t('discovery.compareUpToFourProperties'));
              }}
            />
            {item.listingType === 'sale' && (
              <Link
                className={s.link}
                prefetch={false}
                href={'/mortgage-calculator?listingId=' + item.id}
              >
                {t('portals.estimate')} <ArrowUpRight size={16} />
              </Link>
            )}
          </div>
        ))}
      </div>
    </>
  );
}

export default function PropertiesSection({ location, onLocation, signedIn, compare }: Props) {
  const t = useTranslations();
  const local = useStaticLabel();
  const router = useRouter();
  const [market, setMarket] = useState<Market>('rent');
  const [options, setOptions] = useState<Partial<Record<Market, Partial<Filters>>>>({});
  const [invalid, setInvalid] = useState(false);
  const stay = market === 'short-let';
  const filters = { ...emptyFilters, ...options[market], location: location.trim() };
  const change = (data: Partial<Filters>) => {
    setInvalid(false);
    setOptions((old) => ({ ...old, [market]: { ...old[market], ...data } }));
  };
  const types =
    market === 'commercial'
      ? ['office', 'shop', 'warehouse']
      : ['apartment', 'house', 'duplex', ...(market === 'buy' ? ['land'] : [])];
  const today = new Date().toISOString().slice(0, 10);
  const label = (id: Market) =>
    id === 'short-let' ? t('portals.stays') : (local(categories[id].label) ?? categories[id].label);
  return (
    <section className={s.market} aria-labelledby="browse-heading" id="discover">
      <div className={s.between}>
        <h2 id="browse-heading">{t('front.explore')}</h2>
        {signedIn && (
          <Link href="/saved" className={s.link}>
            {t('navigation.savedProperties')} <ArrowRight size={16} />
          </Link>
        )}
      </div>
      <div className={s.markets} role="group" aria-label={t('discovery.propertyCategory')}>
        {markets.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={market === id}
            onClick={() => {
              setInvalid(false);
              if (id === market) return;
              if ((market === 'rent' && id === 'buy') || (id === 'rent' && market === 'buy')) {
                const propertyType = filters.propertyType === 'land' ? 'all' : filters.propertyType;
                setOptions((old) => ({ ...old, [id]: { ...old[id], propertyType } }));
              }
              setMarket(id);
            }}
          >
            {label(id)}
            {id === market && (
              <motion.span layoutId="home-market" transition={{ duration: 0.18 }} />
            )}
          </button>
        ))}
      </div>
      <form
        className={s.search}
        role="search"
        aria-label={t('discovery.propertySearch')}
        onSubmit={(event) => {
          event.preventDefault();
          if (
            stay &&
            (filters.checkIn || filters.checkOut) &&
            !stayWindow(filters.checkIn, filters.checkOut).ok
          ) {
            setInvalid(true);
            return;
          }
          const query = buildSearchParams(filters);
          router.push(categories[market].path + (query.size ? '?' + query : ''));
        }}
      >
        <label>
          {t('common.location')}
          <input
            placeholder={t('public.cityOrNeighbourhood')}
            value={location}
            onChange={(e) => onLocation(e.target.value)}
          />
        </label>
        {stay ? (
          <>
            <label>
              {t('common.checkIn')}
              <input
                type="date"
                min={today}
                value={filters.checkIn}
                onChange={(e) => change({ checkIn: e.target.value })}
              />
            </label>
            <label>
              {t('common.checkOut')}
              <input
                type="date"
                min={filters.checkIn || today}
                value={filters.checkOut}
                onChange={(e) => change({ checkOut: e.target.value })}
              />
            </label>
            <label>
              {t('navigation.guests')}
              <input
                type="number"
                min={1}
                required
                value={filters.guests}
                onChange={(e) => change({ guests: e.target.value })}
              />
            </label>
          </>
        ) : (
          <>
            {market !== 'land' && (
              <label>
                {t('common.propertyType')}
                <select
                  value={filters.propertyType}
                  onChange={(e) => change({ propertyType: e.target.value })}
                >
                  <option value="all">{t('public.anyType')}</option>
                  {types.map((key) => (
                    <option key={key} value={key}>
                      {local(key[0].toUpperCase() + key.slice(1))}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {market === 'rent' && (
              <label>
                {t('front.period')}
                <select
                  value={filters.pricePeriod}
                  onChange={(e) =>
                    change({ pricePeriod: e.target.value as Filters['pricePeriod'] })
                  }
                >
                  <option value="">{t('front.anyPeriod')}</option>
                  <option value="month">{t('portals.monthly')}</option>
                  <option value="year">{t('portals.annual')}</option>
                </select>
              </label>
            )}
          </>
        )}
        <label>
          {stay ? t('discovery.nightlyBudget') : t('discovery.maximumPrice')}
          <input
            type="number"
            inputMode="numeric"
            min={1}
            placeholder={t('public.anyBudget')}
            value={filters.maxPrice}
            onChange={(e) => change({ maxPrice: e.target.value })}
          />
        </label>
        <button className={s.primary} type="submit">
          <Search size={17} />
          {t('navigation.search')}
        </button>
      </form>
      {invalid && <p role="alert">{t('front.dates')}</p>}
      <div className={s.between}>
        <h3>
          {t('front.latest', {
            market:
              market === 'rent'
                ? t('portals.rentals')
                : market === 'buy'
                  ? t('portals.homes')
                  : label(market),
          })}
        </h3>
        {compare.ids.length > 0 && (
          <Link className={s.link} href={compare.href} aria-live="polite">
            <Check size={16} />
            {t('navigation.compareProperties')} ({compare.ids.length})
          </Link>
        )}
        {(market === 'commercial' || market === 'land') && (
          <Link
            className={s.link}
            href={
              '/find-agent?service=' +
              (market === 'land' ? 'Land+Sales' : 'Commercial+Rentals') +
              '#directory'
            }
          >
            {t('navigation.findAnAgent')} <ArrowUpRight size={16} />
          </Link>
        )}
        <Link href={categories[market].path} className={s.link}>
          {t('common.viewAll')} <ArrowRight size={17} />
        </Link>
      </div>
      <Latest key={market} market={market} compare={compare} signedIn={signedIn} />
      <details className={s.trust}>
        <summary>
          <ShieldCheck size={19} />
          {t('home.seeWhatSBeenChecked')} <ChevronDown size={16} />
        </summary>
        <ol>
          {[
            t('marketing.review'),
            t('discovery.identityMatch'),
            t('discovery.liveWalkthrough'),
            t('discovery.onSiteInspection'),
            t('discovery.certification'),
          ].map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        <p>{t('home.verificationAnswer')}</p>
        <div className={s.inlineLinks}>
          <Link href="/verification">{t('navigation.verification')}</Link>
          <Link href="/properties?verifiedOnly=true">{t('discovery.viewCertifiedListings')}</Link>
        </div>
      </details>
    </section>
  );
}
