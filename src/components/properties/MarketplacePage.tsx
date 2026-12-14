'use client';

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
import { cn } from '@/lib/utils';
import PropertyCard from './MarketplaceCard';
import MarketplaceSearch from './MarketplaceSearch';
import {
  buildSearchParams,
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
  title: raw.title || 'Property listing',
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
  initialCategory: category = 'all',
}: {
  initialCategory?: Category;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { isSignedIn } = useAuth();
  const params = useSearchParams();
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
  const [saved, setSaved] = useState<string[]>([]);
  const [saveNotice, setSaveNotice] = useState('');
  const [compareNotice, setCompareNotice] = useState('');
  const compare = useCompareListings();

  useEffect(() => {
    const api = listingParams(category, filters, sort, page);
    const controller = new AbortController();
    setLoading(true);
    setError(false);
    fetch(`/api/listings?${api}`, { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((data) => {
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
    const stored = window.localStorage.getItem('propatibox:saved');
    if (stored) {
      try {
        setSaved(JSON.parse(stored));
      } catch {
        setSaved([]);
      }
    }
  }, []);

  const applyUrl = (nextFilters: Filters, nextSort = sort, nextPage = 1) => {
    const next = buildSearchParams(nextFilters, nextSort);
    if (nextPage > 1) next.set('page', String(nextPage));
    router.replace(`${pathname}${next.size ? `?${next}` : ''}`, { scroll: false });
  };
  const reset = () => applyUrl(emptyFilters, 'recommended');

  const toggleSave = async (id: string) => {
    if (!isSignedIn) {
      router.push(`/sign-in?redirect_url=${encodeURIComponent(`/listings/${id}`)}`);
      return;
    }
    const previous = saved;
    const next = saved.includes(id) ? saved.filter((item) => item !== id) : [...saved, id];
    setSaved(next);
    window.localStorage.setItem('propatibox:saved', JSON.stringify(next));
    setSaveNotice(next.includes(id) ? 'Property saved' : 'Property removed from saved properties');
    try {
      const response = await fetch(`/api/listings/${id}/save`, { method: 'POST' });
      if (!response.ok) throw new Error('Save failed');
    } catch {
      setSaved(previous);
      window.localStorage.setItem('propatibox:saved', JSON.stringify(previous));
      setSaveNotice('We could not update saved properties. Try again.');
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
    <div className={cn('marketplace-page', styles.page)}>
      <MarketplaceSearch
        key={category + buildSearchParams(filters)}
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
            <h2 id="results-heading" aria-live="polite">
              {loading
                ? 'Finding properties…'
                : error
                  ? 'Search results'
                  : `${pagination.total} ${result} found`}
            </h2>
            <button
              type="button"
              role="switch"
              className={styles.toggle}
              aria-checked={filters.verifiedOnly}
              onClick={() => applyUrl({ ...filters, verifiedOnly: !filters.verifiedOnly })}
            >
              <span aria-hidden="true" /> Verified only
            </button>
          </div>
          <div className={styles.actions}>
            <Link href={compare.href} className={styles.compare}>
              <Scale size={18} aria-hidden="true" />
              Compare{compare.ids.length ? ` (${compare.ids.length}/${compare.max})` : ''}
            </Link>
            <label className={styles.sort}>
              <ArrowDownUp size={16} aria-hidden="true" />
              <select
                aria-label="Sort properties"
                value={sort}
                onChange={(event) => applyUrl(filters, event.target.value)}
              >
                <option value="recommended">Recommended</option>
                <option value="newest">Newest listings</option>
                <option value="price_asc">Lowest price</option>
                <option value="price_desc">Highest price</option>
              </select>
              <ChevronDown size={16} aria-hidden="true" />
            </label>
            <div role="group" aria-label="Results view" className={styles.views}>
              <button
                type="button"
                onClick={() => setView('grid')}
                aria-label="Grid view"
                aria-pressed={view === 'grid'}
              >
                <LayoutGrid size={18} />
              </button>
              <button
                type="button"
                onClick={() => setView('list')}
                aria-label="List view"
                aria-pressed={view === 'list'}
              >
                <List size={18} />
              </button>
            </div>
          </div>
        </div>
        {activeFilters.length > 0 && (
          <div className="mb-5 flex flex-wrap items-center gap-2" aria-label="Active filters">
            {activeFilters.map((chip) => (
              <button
                type="button"
                key={chip.key}
                aria-label={`Remove ${chip.label}`}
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
              Clear all
            </button>
          </div>
        )}
        {loading ? (
          <div aria-label="Loading properties" className={grid}>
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
          <div className="flex flex-col items-center gap-3 rounded-lg bg-[var(--market-canvas)] px-5 py-16 text-center">
            {error ? <RefreshCw className="text-primary" /> : <Search className="text-primary" />}
            <h3 className="text-xl">
              {error ? 'We couldn’t load properties' : 'No matching properties'}
            </h3>
            <p className="mb-2 text-muted-foreground">
              {error
                ? 'Check your connection and try again.'
                : activeFilters.length
                  ? 'Try another location or remove a filter.'
                  : 'There are no listings in this category yet.'}
            </p>
            {error ? (
              <button
                className={styles.primary}
                type="button"
                onClick={() => setRetry((value) => value + 1)}
              >
                Try again
              </button>
            ) : activeFilters.length || page > 1 ? (
              <button className={styles.primary} type="button" onClick={reset}>
                Clear filters
              </button>
            ) : (
              category !== 'all' && (
                <Link className="font-semibold underline" href="/properties">
                  Browse all properties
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
          <nav aria-label="Results pages" className="mt-8 flex items-center justify-center gap-3">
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
                {step < 0 ? 'Previous' : 'Next'}
              </button>
            ))}
            <span className="order-2 text-sm text-muted-foreground">
              Page {page} of {pagination.totalPages}
            </span>
          </nav>
        )}
      </section>
      <p
        className={
          saveNotice
            ? 'fixed inset-x-4 bottom-5 z-40 mx-auto w-fit rounded-md bg-foreground px-5 py-3 text-sm text-background'
            : 'sr-only'
        }
        role="status"
      >
        {saveNotice || compareNotice}
      </p>
    </div>
  );
}
