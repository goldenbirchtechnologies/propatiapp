'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownUp,
  ChevronDown,
  LayoutGrid,
  List,
  RefreshCw,
  Scale,
  Search,
  X,
} from 'lucide-react';
import { useAuth } from '@clerk/nextjs';
import { useCompareListings } from '@/hooks/useCompareListings';
import { useEntrance } from '@/hooks/useEntrance';
import { cn } from '@/lib/utils';
import PropertyCard from './MarketplaceCard';
import MarketplaceSearch from './MarketplaceSearch';
import {
  buildSearchParams,
  categories,
  emptyFilters,
  filterChips,
  listingParams,
  readFilters,
  type Category,
  type Filters,
  type Listing,
} from './marketplace';
import styles from './marketplace.module.css';

type ListingResult = Partial<Listing> & {
  bedrooms?: number;
  bathrooms?: number;
  sizeSqm?: number;
  coverImage?: string | null;
  images?: (string | { url: string })[];
  _count?: { images: number };
  verification?: { overallStatus: string } | null;
  guests_count?: number;
  beds_count?: number;
};

const normalize = (raw: ListingResult): Listing => ({
  id: String(raw.id ?? ''),
  title: raw.title || '',
  address: raw.address || raw.area || 'Nigeria',
  area: raw.area || '',
  state: raw.state || '',
  price: Number(raw.price || 0),
  pricePeriod:
    raw.pricePeriod ||
    (raw.listingType === 'short_let' ? 'night' : raw.listingType === 'sale' ? 'total' : 'year'),
  beds: Number(raw.bedrooms ?? 0),
  baths: Number(raw.bathrooms ?? 0),
  toilets: Number(raw.toilets ?? 0),
  sqm: Number(raw.sizeSqm ?? 0),
  image:
    raw.coverImage ||
    (typeof raw.images?.[0] === 'string' ? raw.images[0] : raw.images?.[0]?.url) ||
    '',
  listingType: raw.listingType || 'rent',
  propertyType: raw.propertyType || '',
  verified: raw.verification?.overallStatus === 'certified',
  imageCount: Math.max(Number(raw._count?.images || 0), Number(raw.images?.length || 0)),
  guestsCount: Number(raw.guestsCount ?? raw.guests_count ?? 0),
  bedsCount: Number(raw.bedsCount ?? raw.beds_count ?? 0),
  furnished: Boolean(raw.furnished),
});

export default function MarketplacePage({
  initialCategory = 'all',
  tenantSavedIds,
}: {
  initialCategory?: Category;
  tenantSavedIds?: string[];
}) {
  const copyText = useTranslations();

  const pathname = usePathname();
  const router = useRouter();
  const { isSignedIn } = useAuth();
  const params = useSearchParams();
  const tenant = tenantSavedIds !== undefined;
  const requested = params.get('category');
  const category = tenant && requested && Object.hasOwn(categories, requested)
    ? requested as Category : initialCategory;
  const filters = useMemo(() => readFilters(params), [params]);
  const activeFilters = filterChips(filters);
  const sort = params.get('sort') || 'recommended';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const [retry, setRetry] = useState(0);
  const [listings, setListings] = useState<Listing[]>([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [saved, setSaved] = useState<string[]>(tenantSavedIds ?? []);
  const [saving, setSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState('');
  const [compareNotice, setCompareNotice] = useState('');
  const compare = useCompareListings();
  const countRef = useEntrance<HTMLHeadingElement>('count', loading || error ? null : pagination.total);
  const emptyRef = useEntrance<HTMLDivElement>('notice', !loading && (error || !listings.length) ? 'empty' : null);
  const noticeRef = useEntrance<HTMLParagraphElement>('notice', saveNotice || compareNotice || null);

  useEffect(() => {
    const api = listingParams(category, filters, sort, page);
    const controller = new AbortController();
    setLoading(true);
    setError(false);
    fetch(`/api/listings?${api}`, { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((data) => {
        if (controller.signal.aborted) return;
        setListings((data.listings || []).map(normalize));
        setPagination(data.pagination || { page, total: 0, totalPages: 0 });
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [category, filters, page, sort, retry]);

  useEffect(() => {
    if (tenant) return;
    const stored = window.localStorage.getItem('propatibox:saved');
    if (stored) {
      try {
        setSaved(JSON.parse(stored));
      } catch {
        setSaved([]);
      }
    }
  }, [tenant]);

  const applyUrl = (nextFilters: Filters, nextSort = sort, nextPage = 1) => {
    const next = buildSearchParams(nextFilters, nextSort);
    if (tenant && category !== 'all') next.set('category', category);
    if (nextPage > 1) next.set('page', String(nextPage));
    router.replace(`${pathname}${next.size ? `?${next}` : ''}`, { scroll: false });
  };
  const reset = () => applyUrl(emptyFilters, 'recommended');

  const toggleSave = async (id: string) => {
    if (saving) return;
    if (!tenant && !isSignedIn) {
      router.push(`/sign-in?redirect_url=${encodeURIComponent(`/listings/${id}`)}`);
      return;
    }
    setSaving(true);
    try {
      const response = await fetch(`/api/listings/${id}/save`, {
        method: saved.includes(id) ? 'DELETE' : 'POST',
      });
      const result = await response.json();
      if (!response.ok || typeof result.saved !== 'boolean') throw new Error('Save failed');
      const next = saved.filter(item => item !== id);
      if (result.saved) next.push(id);
      setSaved(next);
      try { window.localStorage.setItem('propatibox:saved', JSON.stringify(next)); } catch { /* Storage disabled */ }
      setSaveNotice(result.saved ? 'Property saved' : 'Property removed from saved properties');
      if (tenant) router.refresh();
    } catch {
      setSaveNotice('We could not update saved properties. Try again.');
    } finally {
      setSaving(false);
    }
    window.setTimeout(() => setSaveNotice(''), 2500);
  };

  const toggleCompare = (id: string) => {
    const selected = compare.ids.includes(id);
    if (!compare.toggle(id)) {
      setCompareNotice(
        `You can compare up to ${compare.max} properties. Remove one to add another.`,
      );
      return;
    }
    setCompareNotice(
      selected ? 'Property removed from comparison' : 'Property added to comparison',
    );
  };

  const grid = cn(styles.results, view === 'list' && styles.list);
  const result = pagination.total === 1 ? 'property' : 'properties';
  return (
    <div className={cn('marketplace-page', styles.page, tenant && styles.tenant)}>
      <MarketplaceSearch
        key={category + buildSearchParams(filters)}
        tenant={tenant}
        category={category}
        applied={filters}
        count={activeFilters.length}
        onApply={applyUrl}
      />
      <section
        id="marketplace-results"
        aria-labelledby="results-heading"
        className={cn(styles.container, 'pb-16')}
      >
        <div className={styles.toolbar}>
          <div className={styles.titleRow}>
            <h2 ref={countRef} id="results-heading" aria-live="polite" aria-atomic="true">
              {loading
                ? copyText('discovery.findingProperties')
                : error
                  ? copyText('discovery.searchResults')
                  : `${pagination.total} ${result} found`}
            </h2>
            <button
              type="button"
              role="switch"
              className={styles.toggle}
              aria-checked={filters.verifiedOnly}
              onClick={() => applyUrl({ ...filters, verifiedOnly: !filters.verifiedOnly })}
            >
              <span aria-hidden="true" /> {copyText('discovery.verifiedOnly')}
            </button>
          </div>
          <div className={styles.actions}>
            <Link href={compare.href} className={styles.compare}>
              <Scale size={18} aria-hidden="true" />
              {copyText('navigation.compare')}{compare.ids.length ? ` (${compare.ids.length}/${compare.max})` : ''}
            </Link>
            <label className={styles.sort}>
              <ArrowDownUp size={16} aria-hidden="true" />
              <select
                aria-label={copyText('discovery.sortProperties')}
                value={sort}
                onChange={(event) => applyUrl(filters, event.target.value)}
              >
                <option value="recommended">{copyText('discovery.recommended')}</option>
                <option value="newest">{copyText('discovery.newestListings')}</option>
                <option value="price_asc">{copyText('discovery.lowestPrice')}</option>
                <option value="price_desc">{copyText('discovery.highestPrice')}</option>
              </select>
              <ChevronDown size={16} aria-hidden="true" />
            </label>
            <div role="group" aria-label={copyText('discovery.resultsView')} className={styles.views}>
              <button
                type="button"
                onClick={() => setView('grid')}
                aria-label={copyText('workspace.gridView')}
                aria-pressed={view === 'grid'}
              >
                <LayoutGrid size={18} />
              </button>
              <button
                type="button"
                onClick={() => setView('list')}
                aria-label={copyText('workspace.listView')}
                aria-pressed={view === 'list'}
              >
                <List size={18} />
              </button>
            </div>
          </div>
        </div>
        {activeFilters.length > 0 && (
          <div className="mb-5 flex flex-wrap items-center gap-2" aria-label={copyText('discovery.activeFilters')}>
            {activeFilters.map((chip) => (
              <button
                type="button"
                key={chip.key}
                aria-label={copyText('workflow.remove', { value: chip.label })}
                onClick={() => applyUrl({ ...filters, ...chip.clear })}
                className="inline-flex min-h-9 max-w-full items-center gap-2 rounded-full bg-[var(--market-pill)] px-3 text-xs font-semibold text-[var(--market-accent-strong)] hover:bg-[var(--market-soft)]"
              >
                <span className="truncate">{chip.label}</span>
                <X size={14} aria-hidden="true" />
              </button>
            ))}
            <button
              type="button"
              onClick={reset}
              className="min-h-9 px-1 text-xs font-semibold text-primary hover:underline"
            >
              {copyText('workspace.clearAll')}
            </button>
          </div>
        )}
        {loading ? (
          <div aria-label={copyText('public.loadingProperties')} className={grid}>
            {Array.from({ length: 6 }, (_, index) => (
              <div
                key={index}
                className={cn(
                  styles.card,
                  view === 'list' && styles.listCard,
                  'motion-safe:animate-pulse',
                )}
              >
                <div className={styles.photo} />
                <div className="flex-1 space-y-4 p-5">
                  {[45, 85, 60, 75].map((width) => (
                    <div
                      key={width}
                      className="h-4 rounded bg-[var(--market-soft)]"
                      style={{ width: width + '%' }}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : error || !listings.length ? (
          <div ref={emptyRef} className="flex flex-col items-center gap-3 rounded-lg bg-[var(--market-canvas)] px-5 py-16 text-center">
            {error ? <RefreshCw className="text-primary" /> : <Search className="text-primary" />}
            <h3 className="text-xl">
              {error ? copyText('discovery.weCouldntLoadProperties') : copyText('workspace.noMatchingProperties')}
            </h3>
            <p className="mb-2 text-muted-foreground">
              {error
                ? copyText('discovery.checkYourConnectionAndTryAgain')
                : activeFilters.length
                  ? copyText('discovery.tryAnotherLocationOrRemoveAFilter')
                  : copyText('discovery.thereAreNoListingsInThisCategoryYet')}
            </p>
            {error ? (
              <button
                className={styles.primary}
                type="button"
                onClick={() => setRetry((value) => value + 1)}
              >
                {copyText('common.tryAgain')}
              </button>
            ) : activeFilters.length || page > 1 ? (
              <button className={styles.primary} type="button" onClick={reset}>
                {copyText('common.clearFilters')}
              </button>
            ) : (
              category !== 'all' && (
                <Link className="font-semibold underline" href={tenant ? '/dashboard/tenant/search' : '/properties'}>
                  {copyText('discovery.browseAllProperties')}
                </Link>
              )
            )}
          </div>
        ) : (
          <div className={grid}>
            {listings.map((listing) => (
              <PropertyCard
                key={listing.id}
                listing={listing}
                view={view}
                saved={saved.includes(listing.id)}
                onSave={() => toggleSave(listing.id)}
                compared={compare.ids.includes(listing.id)}
                compareDisabled={
                  compare.ids.length >= compare.max && !compare.ids.includes(listing.id)
                }
                onCompare={() => toggleCompare(listing.id)}
              />
            ))}
          </div>
        )}
        {!loading && !error && pagination.totalPages > 1 && (
          <nav aria-label={copyText('discovery.resultsPages')} className="mt-8 flex items-center justify-center gap-3">
            {[-1, 1].map((step) => (
              <button
                key={step}
                type="button"
                disabled={step < 0 ? page <= 1 : page >= pagination.totalPages}
                onClick={() => {
                  applyUrl(filters, sort, page + step);
                  document.getElementById('marketplace-results')?.scrollIntoView();
                }}
                className="min-h-11 rounded-md border border-border px-4 text-sm font-semibold text-primary even:order-3 disabled:opacity-40"
              >
                {step < 0 ? copyText('common.previous') : copyText('common.next')}
              </button>
            ))}
            <span className="order-2 text-sm text-muted-foreground">
              {copyText('common.page')} {page} of {pagination.totalPages}
            </span>
          </nav>
        )}
      </section>
      <p
        ref={noticeRef}
        className={
          saveNotice || compareNotice
            ? 'fixed inset-x-4 bottom-20 lg:bottom-5 z-40 mx-auto w-fit rounded-md bg-foreground px-5 py-3 text-sm text-background'
            : 'sr-only'
        }
        role="status"
      >
        {saveNotice || compareNotice}
      </p>
    </div>
  );
}
