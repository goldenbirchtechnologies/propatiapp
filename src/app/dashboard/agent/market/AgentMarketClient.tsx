'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Archive,
  BadgeCheck,
  Bath,
  BedDouble,
  Building2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Download,
  ExternalLink,
  Eye,
  List as ListIcon,
  MapPin,
  MessageSquare,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Table2,
  X,
} from 'lucide-react';
import type {
  AgentMarketListing,
  AgentMarketOverview,
  AgentMarketStatus,
} from '@/lib/agent-market-overview';
import { cn } from '@/lib/utils';

type StatusFilter = 'all' | AgentMarketStatus;
type SortOption = 'newest' | 'oldest' | 'price-asc' | 'price-desc' | 'most-viewed';
type ViewMode = 'table' | 'grid';

interface SavedView {
  statusFilter: StatusFilter;
  location: string;
  purpose: string;
  propertyType: string;
  minPrice: string;
  maxPrice: string;
  minBedrooms: string;
  minBathrooms: string;
  verification: string;
  publishedWithin: string;
  sort: SortOption;
}

const PAGE_SIZE = 10;
const SAVED_VIEW_KEY = 'propati.agent.market-overview.view.v1';

const STATUS_META: Record<
  AgentMarketStatus,
  { label: string; className: string; dot: string }
> = {
  active: {
    label: 'Active',
    className:
      'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300',
    dot: 'bg-emerald-500',
  },
  paused: {
    label: 'Paused',
    className:
      'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300',
    dot: 'bg-amber-500',
  },
  expired: {
    label: 'Expired',
    className:
      'border-zinc-200 bg-zinc-100 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300',
    dot: 'bg-zinc-500',
  },
  withdrawn: {
    label: 'Withdrawn',
    className:
      'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300',
    dot: 'bg-rose-500',
  },
};

const STATUS_TABS: Array<{ value: StatusFilter; label: string }> = [
  { value: 'active', label: 'Active' },
  { value: 'paused', label: 'Paused' },
  { value: 'expired', label: 'Expired' },
  { value: 'withdrawn', label: 'Withdrawn' },
  { value: 'all', label: 'All history' },
];

const FIELD_CLASS =
  'h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none transition-colors placeholder:text-zinc-500 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 dark:border-zinc-800 dark:bg-zinc-950 dark:text-white dark:placeholder:text-zinc-500';

const BUTTON_SECONDARY =
  'inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-zinc-200 bg-white px-3.5 text-sm font-medium text-zinc-800 transition-colors hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/30 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800';

const BUTTON_PRIMARY =
  'inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 dark:ring-offset-zinc-950';

function naira(value: number | null): string {
  if (value === null) return 'Price not provided';
  return `₦${value.toLocaleString('en-NG', { maximumFractionDigits: 0 })}`;
}

function nairaCompact(value: number | null): string {
  if (value === null) return 'No valid price';
  if (value >= 1_000_000_000) return `₦${(value / 1_000_000_000).toFixed(1)}B`;
  if (value >= 1_000_000) return `₦${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `₦${(value / 1_000).toFixed(1)}K`;
  return naira(value);
}

function humanise(value: string | null): string {
  if (!value) return 'Property';
  return value.replaceAll('_', ' ').replace(/\b\w/g, (character) => character.toUpperCase());
}

function formatTimestamp(iso: string): string {
  return new Intl.DateTimeFormat('en-NG', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Africa/Lagos',
  }).format(new Date(iso));
}

function purposeGroup(listing: AgentMarketListing): 'rent' | 'sale' | 'short-let' | 'commercial' {
  const listingType = listing.listingType.toLowerCase();
  if (listingType === 'commercial') return 'commercial';
  if (listingType === 'short_let' || listingType === 'short-let') return 'short-let';
  if (listingType === 'sale') return 'sale';
  return 'rent';
}

function purposeLabel(listing: AgentMarketListing): string {
  return {
    rent: 'Rental',
    sale: 'Sale',
    'short-let': 'Short-let',
    commercial: 'Commercial',
  }[purposeGroup(listing)];
}

function paymentPeriod(value: string | null): string {
  if (!value) return '';
  if (value === 'year') return '/ year';
  if (value === 'month') return '/ month';
  if (value === 'night') return '/ night';
  if (value === 'total') return 'total';
  return `/ ${value.replaceAll('_', ' ')}`;
}

function average(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((total, value) => total + value, 0) / values.length;
}

function locationKey(listing: AgentMarketListing): string {
  return [listing.city || listing.area, listing.state].filter(Boolean).join(', ');
}

function pageWindow(page: number, totalPages: number): number[] {
  if (totalPages <= 5) return Array.from({ length: totalPages }, (_, index) => index + 1);
  const start = Math.max(1, Math.min(page - 2, totalPages - 4));
  return Array.from({ length: 5 }, (_, index) => start + index);
}

function csvCell(value: string | number | null): string {
  const text = value === null ? '' : String(value);
  return `"${text.replaceAll('"', '""')}"`;
}

export default function AgentMarketClient({ overview }: { overview: AgentMarketOverview }) {
  const router = useRouter();
  const [isRefreshing, startRefresh] = useTransition();
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active');
  const [query, setQuery] = useState('');
  const [location, setLocation] = useState('all');
  const [purpose, setPurpose] = useState('all');
  const [propertyType, setPropertyType] = useState('all');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [minBedrooms, setMinBedrooms] = useState('');
  const [minBathrooms, setMinBathrooms] = useState('');
  const [verification, setVerification] = useState('all');
  const [publishedWithin, setPublishedWithin] = useState('all');
  const [sort, setSort] = useState<SortOption>('newest');
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [saveMessage, setSaveMessage] = useState('');

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(SAVED_VIEW_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as Partial<SavedView>;
      if (saved.statusFilter) setStatusFilter(saved.statusFilter);
      if (saved.location) setLocation(saved.location);
      if (saved.purpose) setPurpose(saved.purpose);
      if (saved.propertyType) setPropertyType(saved.propertyType);
      if (typeof saved.minPrice === 'string') setMinPrice(saved.minPrice);
      if (typeof saved.maxPrice === 'string') setMaxPrice(saved.maxPrice);
      if (typeof saved.minBedrooms === 'string') setMinBedrooms(saved.minBedrooms);
      if (typeof saved.minBathrooms === 'string') setMinBathrooms(saved.minBathrooms);
      if (saved.verification) setVerification(saved.verification);
      if (saved.publishedWithin) setPublishedWithin(saved.publishedWithin);
      if (saved.sort) setSort(saved.sort);
    } catch {
      // A saved view is optional; private browsing and storage limits should not block the page.
    }
  }, []);

  const activeListings = useMemo(
    () => overview.listings.filter((listing) => listing.marketStatus === 'active'),
    [overview.listings],
  );

  const statusCounts = useMemo(() => {
    const counts: Record<StatusFilter, number> = {
      all: overview.listings.length,
      active: 0,
      paused: 0,
      expired: 0,
      withdrawn: 0,
    };
    for (const listing of overview.listings) counts[listing.marketStatus] += 1;
    return counts;
  }, [overview.listings]);

  const locationOptions = useMemo(
    () =>
      Array.from(
        new Set(
          overview.listings.map(locationKey),
        ),
      ).sort(),
    [overview.listings],
  );
  const purposeOptions = useMemo(
    () => Array.from(new Set(overview.listings.map((listing) => listing.listingType))).sort(),
    [overview.listings],
  );
  const propertyTypeOptions = useMemo(
    () =>
      Array.from(
        new Set(
          overview.listings
            .map((listing) => listing.propertyType)
            .filter((value): value is string => Boolean(value)),
        ),
      ).sort(),
    [overview.listings],
  );
  const verificationOptions = useMemo(
    () =>
      Array.from(new Set(overview.listings.map((listing) => listing.verificationStatus))).sort(),
    [overview.listings],
  );

  const statusScoped = useMemo(
    () =>
      statusFilter === 'all'
        ? overview.listings
        : overview.listings.filter((listing) => listing.marketStatus === statusFilter),
    [overview.listings, statusFilter],
  );

  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase();
    const minimumPrice = minPrice ? Number(minPrice) : null;
    const maximumPrice = maxPrice ? Number(maxPrice) : null;
    const bedrooms = minBedrooms ? Number(minBedrooms) : null;
    const bathrooms = minBathrooms ? Number(minBathrooms) : null;
    const publishedCutoff =
      publishedWithin === 'all'
        ? null
        : Date.now() - Number(publishedWithin) * 24 * 60 * 60 * 1000;

    const rows = statusScoped.filter((listing) => {
      if (location !== 'all') {
        if (locationKey(listing) !== location) return false;
      }
      if (purpose !== 'all' && listing.listingType !== purpose) return false;
      if (propertyType !== 'all' && listing.propertyType !== propertyType) return false;
      if (
        verification !== 'all' &&
        listing.verificationStatus.toLowerCase() !== verification.toLowerCase()
      ) {
        return false;
      }
      if (minimumPrice !== null && (listing.price === null || listing.price < minimumPrice)) {
        return false;
      }
      if (maximumPrice !== null && (listing.price === null || listing.price > maximumPrice)) {
        return false;
      }
      if (bedrooms !== null && (listing.bedrooms === null || listing.bedrooms < bedrooms)) {
        return false;
      }
      if (bathrooms !== null && (listing.bathrooms === null || listing.bathrooms < bathrooms)) {
        return false;
      }
      if (publishedCutoff !== null && new Date(listing.publishedAt).getTime() < publishedCutoff) {
        return false;
      }
      if (!search) return true;
      return [
        listing.title,
        listing.address,
        listing.area,
        listing.state,
        listing.city,
        listing.ownerName,
        listing.id,
        listing.sourceListingId,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(search);
    });

    return rows.sort((left, right) => {
      if (sort === 'oldest') {
        return new Date(left.publishedAt).getTime() - new Date(right.publishedAt).getTime();
      }
      if (sort === 'price-asc' || sort === 'price-desc') {
        if (left.price === null && right.price === null) return 0;
        if (left.price === null) return 1;
        if (right.price === null) return -1;
        return sort === 'price-asc' ? left.price - right.price : right.price - left.price;
      }
      if (sort === 'most-viewed') return right.viewsCount - left.viewsCount;
      return new Date(right.publishedAt).getTime() - new Date(left.publishedAt).getTime();
    });
  }, [
    location,
    maxPrice,
    minBedrooms,
    minBathrooms,
    minPrice,
    propertyType,
    publishedWithin,
    purpose,
    query,
    sort,
    statusScoped,
    verification,
  ]);

  useEffect(() => {
    setPage(1);
  }, [
    location,
    maxPrice,
    minBedrooms,
    minBathrooms,
    minPrice,
    propertyType,
    publishedWithin,
    purpose,
    query,
    sort,
    statusFilter,
    verification,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageStart = filtered.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const pageEnd = Math.min(currentPage * PAGE_SIZE, filtered.length);
  const pageRows = filtered.slice(pageStart === 0 ? 0 : pageStart - 1, pageEnd);

  const openEnquiries = activeListings.reduce(
    (total, listing) => total + listing.openEnquiries,
    0,
  );
  const newEnquiries = activeListings.reduce(
    (total, listing) => total + listing.newEnquiries,
    0,
  );
  const totalViews = activeListings.reduce((total, listing) => total + listing.viewsCount, 0);
  const activeRentalPrices = activeListings
    .filter((listing) => purposeGroup(listing) === 'rent')
    .map((listing) => listing.price)
    .filter((price): price is number => price !== null);
  const averageRental = average(activeRentalPrices);
  const nonActiveHistoryCount = overview.listings.length - activeListings.length;

  const segments = useMemo(() => {
    const definitions = [
      { key: 'rent', label: 'Rental', bar: 'bg-emerald-500' },
      { key: 'sale', label: 'Sale', bar: 'bg-sky-500' },
      { key: 'short-let', label: 'Short-let', bar: 'bg-amber-500' },
      { key: 'commercial', label: 'Commercial', bar: 'bg-violet-500' },
    ] as const;

    return definitions
      .map((definition) => {
        const rows = statusScoped.filter(
          (listing) => purposeGroup(listing) === definition.key,
        );
        const prices = rows
          .map((listing) => listing.price)
          .filter((price): price is number => price !== null);
        return {
          ...definition,
          count: rows.length,
          averagePrice: average(prices),
          pricedCount: prices.length,
        };
      })
      .filter((segment) => segment.count > 0);
  }, [statusScoped]);

  const hasFilters =
    query.trim() !== '' ||
    location !== 'all' ||
    purpose !== 'all' ||
    propertyType !== 'all' ||
    minPrice !== '' ||
    maxPrice !== '' ||
    minBedrooms !== '' ||
    minBathrooms !== '' ||
    verification !== 'all' ||
    publishedWithin !== 'all' ||
    sort !== 'newest';
  const advancedFilterCount = [
    minPrice,
    maxPrice,
    minBedrooms,
    minBathrooms,
    verification !== 'all' ? verification : '',
    publishedWithin !== 'all' ? publishedWithin : '',
  ].filter(Boolean).length;

  function resetFilters() {
    setQuery('');
    setLocation('all');
    setPurpose('all');
    setPropertyType('all');
    setMinPrice('');
    setMaxPrice('');
    setMinBedrooms('');
    setMinBathrooms('');
    setVerification('all');
    setPublishedWithin('all');
    setSort('newest');
    setPage(1);
    setSaveMessage('');
  }

  function saveView() {
    const savedView: SavedView = {
      statusFilter,
      location,
      purpose,
      propertyType,
      minPrice,
      maxPrice,
      minBedrooms,
      minBathrooms,
      verification,
      publishedWithin,
      sort,
    };
    try {
      window.localStorage.setItem(SAVED_VIEW_KEY, JSON.stringify(savedView));
      setSaveMessage('View saved');
      window.setTimeout(() => setSaveMessage(''), 2200);
    } catch {
      setSaveMessage('Could not save');
    }
  }

  function exportCsv() {
    const headers = [
      'Property',
      'Source listing ID',
      'Marketplace listing ID',
      'Address',
      'LGA',
      'State',
      'Property type',
      'Purpose',
      'Price',
      'Price period',
      'Status',
      'Verification',
      'Owner',
      'Listing agent',
      'Published at',
      'Views',
      'Open enquiries',
      'New enquiries (30 days)',
    ];
    const rows = filtered.map((listing) => [
      listing.title,
      listing.sourceListingId,
      listing.id,
      listing.address,
      listing.area,
      listing.state,
      listing.propertyType,
      purposeLabel(listing),
      listing.price,
      listing.pricePeriod,
      listing.marketStatus,
      listing.verificationStatus,
      listing.ownerName,
      'Current agent',
      listing.publishedAt,
      listing.viewsCount,
      listing.openEnquiries,
      listing.newEnquiries,
    ]);
    const csv = [headers, ...rows]
      .map((row) => row.map((value) => csvCell(value)).join(','))
      .join('\r\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `propati-market-${statusFilter}-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
        <Link href="/dashboard/agent" className="hover:text-emerald-700 dark:hover:text-emerald-300">
          Agent workspace
        </Link>
        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Market &amp; leads</span>
        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="font-medium text-zinc-800 dark:text-zinc-200">Market overview</span>
      </nav>

      <header className="flex flex-col gap-5 border-b border-zinc-200 pb-6 dark:border-zinc-800 xl:flex-row xl:items-end xl:justify-between">
        <div className="max-w-3xl">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-[-0.02em] text-zinc-950 dark:text-white sm:text-3xl">
              Market overview
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60 motion-safe:animate-ping" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              Live data
            </span>
          </div>
          <p className="mt-2 max-w-[72ch] text-sm leading-6 text-zinc-600 dark:text-zinc-400">
            Marketplace activity for property adverts you published under a current agent mandate.
            Assigned assets that have no published advert are excluded.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-zinc-500 dark:text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
              Last updated {formatTimestamp(overview.generatedAt)}
            </span>
            <span className="h-1 w-1 rounded-full bg-zinc-300 dark:bg-zinc-700" />
            <span>{activeListings.length} active published listings</span>
            <span className="h-1 w-1 rounded-full bg-zinc-300 dark:bg-zinc-700" />
            <span>{nonActiveHistoryCount} in publication history</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => startRefresh(() => router.refresh())}
            disabled={isRefreshing}
            className={BUTTON_SECONDARY}
          >
            <RefreshCw className={cn('h-4 w-4', isRefreshing && 'motion-safe:animate-spin')} />
            {isRefreshing ? 'Refreshing' : 'Refresh'}
          </button>
          <button
            type="button"
            onClick={exportCsv}
            disabled={filtered.length === 0}
            className={BUTTON_SECONDARY}
          >
            <Download className="h-4 w-4" />
            Export
          </button>
          {overview.canCreateListing ? (
            <Link href="/dashboard/agent/listings/new" className={BUTTON_PRIMARY}>
              <Plus className="h-4 w-4" />
              List assigned property
            </Link>
          ) : null}
        </div>
      </header>

      <section aria-label="Marketplace summary" className="grid overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 sm:grid-cols-2 xl:grid-cols-4">
        <div className="border-b border-zinc-200 p-5 dark:border-zinc-800 sm:border-r xl:border-b-0">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Active marketplace listings
            </p>
            <Building2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-zinc-950 dark:text-white">
            {activeListings.length.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Approved, published and currently mandated
          </p>
        </div>
        <div className="border-b border-zinc-200 p-5 dark:border-zinc-800 xl:border-b-0 xl:border-r">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Published history
            </p>
            <Archive className="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
          </div>
          <p className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-zinc-950 dark:text-white">
            {overview.listings.length.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            {statusCounts.paused} paused · {statusCounts.expired} expired ·{' '}
            {statusCounts.withdrawn} withdrawn
          </p>
        </div>
        <div className="border-b border-zinc-200 p-5 dark:border-zinc-800 sm:border-b-0 sm:border-r">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Open enquiries
            </p>
            <MessageSquare className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-zinc-950 dark:text-white">
            {openEnquiries.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            {newEnquiries} new in the last 30 days
          </p>
        </div>
        <div className="p-5">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Average rental ask
            </p>
            <Eye className="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
          </div>
          <p className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-zinc-950 dark:text-white">
            {nairaCompact(averageRental)}
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Rental listings with a valid price · {totalViews.toLocaleString()} views
          </p>
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(280px,0.8fr)]">
        <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-zinc-950 dark:text-white">
                Market segments
              </h2>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                Averages stay separated by purpose so sales, rentals and short-lets remain comparable.
              </p>
            </div>
            <span className="rounded-md bg-zinc-100 px-2 py-1 text-xs font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
              {statusFilter === 'all' ? 'All history' : STATUS_META[statusFilter].label}
            </span>
          </div>
          {segments.length === 0 ? (
            <p className="mt-6 text-sm text-zinc-500 dark:text-zinc-400">
              No published listings in this status view.
            </p>
          ) : (
            <div className="mt-5 space-y-4">
              {segments.map((segment) => (
                <div key={segment.key} className="grid grid-cols-[88px_minmax(0,1fr)_120px] items-center gap-3">
                  <span className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                    {segment.label}
                  </span>
                  <div className="h-2 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                    <div
                      className={cn('h-full rounded-full', segment.bar)}
                      style={{
                        width: `${Math.max(5, Math.round((segment.count / Math.max(1, statusScoped.length)) * 100))}%`,
                      }}
                    />
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-zinc-900 dark:text-white">
                      {segment.count} {segment.count === 1 ? 'listing' : 'listings'}
                    </p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      {segment.pricedCount > 0
                        ? `${nairaCompact(segment.averagePrice)} avg.`
                        : 'No valid price'}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <aside className="rounded-xl border border-emerald-200/80 bg-emerald-50/70 p-5 dark:border-emerald-500/20 dark:bg-emerald-500/[0.06]">
          <ShieldCheck className="h-5 w-5 text-emerald-700 dark:text-emerald-300" />
          <h2 className="mt-3 text-sm font-semibold text-emerald-950 dark:text-emerald-100">
            Publication scope is enforced
          </h2>
          <p className="mt-1.5 text-xs leading-5 text-emerald-900/80 dark:text-emerald-100/75">
            This page only reads approved marketplace adverts with a publication timestamp, linked to your active mandate.
            Drafts, pending approval and assigned assets without adverts are never included.
          </p>
          <Link
            href="/dashboard/agent/listings"
            className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:underline dark:text-emerald-300"
          >
            Manage publication states <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </aside>
      </section>

      <section aria-label="Marketplace publication status">
        <div className="flex gap-5 overflow-x-auto border-b border-zinc-200 dark:border-zinc-800" role="tablist">
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusFilter(tab.value)}
                className={cn(
                  'relative flex shrink-0 items-center gap-2 pb-3 pt-1 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/30',
                  active
                    ? 'font-semibold text-emerald-700 after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-emerald-600 dark:text-emerald-300 dark:after:bg-emerald-400'
                    : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white',
                )}
              >
                {tab.label}
                <span
                  className={cn(
                    'rounded-full px-2 py-0.5 text-[11px] font-semibold',
                    active
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300'
                      : 'bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400',
                  )}
                >
                  {statusCounts[tab.value]}
                </span>
              </button>
            );
          })}
        </div>
        {statusFilter !== 'active' ? (
          <p className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-900 dark:border-amber-500/20 dark:bg-amber-500/[0.08] dark:text-amber-200">
            <Archive className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            You are viewing publication history. These listings are not counted as active marketplace inventory.
          </p>
        ) : null}
      </section>

      <section className="rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Search published marketplace listings</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search property, address, LGA, neighbourhood or listing reference"
              className={cn(FIELD_CLASS, 'pl-9')}
            />
          </label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:flex">
            <select
              aria-label="Filter by market location"
              value={location}
              onChange={(event) => setLocation(event.target.value)}
              className={cn(FIELD_CLASS, 'xl:w-44')}
            >
              <option value="all">All locations</option>
              {locationOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by listing purpose"
              value={purpose}
              onChange={(event) => setPurpose(event.target.value)}
              className={cn(FIELD_CLASS, 'xl:w-40')}
            >
              <option value="all">All purposes</option>
              {purposeOptions.map((option) => (
                <option key={option} value={option}>
                  {humanise(option)}
                </option>
              ))}
            </select>
            <select
              aria-label="Sort marketplace listings"
              value={sort}
              onChange={(event) => setSort(event.target.value as SortOption)}
              className={cn(FIELD_CLASS, 'xl:w-44')}
            >
              <option value="newest">Newest published</option>
              <option value="oldest">Oldest published</option>
              <option value="price-asc">Price: low to high</option>
              <option value="price-desc">Price: high to low</option>
              <option value="most-viewed">Most viewed</option>
            </select>
            <button
              type="button"
              onClick={() => setAdvancedOpen((open) => !open)}
              aria-expanded={advancedOpen}
              aria-controls="market-advanced-filters"
              className={cn(BUTTON_SECONDARY, advancedOpen && 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300')}
            >
              <SlidersHorizontal className="h-4 w-4" />
              Filters
              {advancedFilterCount > 0 ? (
                <span className="rounded-full bg-emerald-600 px-1.5 text-[10px] font-bold text-white">
                  {advancedFilterCount}
                </span>
              ) : null}
            </button>
          </div>
        </div>

        <div id="market-advanced-filters" hidden={!advancedOpen} className="mt-3 border-t border-zinc-200 pt-3 dark:border-zinc-800">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
            <label className="space-y-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400">
              <span>Property type</span>
              <select value={propertyType} onChange={(event) => setPropertyType(event.target.value)} className={FIELD_CLASS}>
                <option value="all">All types</option>
                {propertyTypeOptions.map((option) => (
                  <option key={option} value={option}>{humanise(option)}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400">
              <span>Minimum price</span>
              <input
                type="number"
                min="0"
                inputMode="numeric"
                value={minPrice}
                onChange={(event) => setMinPrice(event.target.value)}
                placeholder="e.g. 500000"
                className={FIELD_CLASS}
              />
            </label>
            <label className="space-y-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400">
              <span>Maximum price</span>
              <input
                type="number"
                min="0"
                inputMode="numeric"
                value={maxPrice}
                onChange={(event) => setMaxPrice(event.target.value)}
                placeholder="No maximum"
                className={FIELD_CLASS}
              />
            </label>
            <label className="space-y-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400">
              <span>Minimum bedrooms</span>
              <select value={minBedrooms} onChange={(event) => setMinBedrooms(event.target.value)} className={FIELD_CLASS}>
                <option value="">Any</option>
                {[1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>{value}+</option>)}
              </select>
            </label>
            <label className="space-y-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400">
              <span>Minimum bathrooms</span>
              <select value={minBathrooms} onChange={(event) => setMinBathrooms(event.target.value)} className={FIELD_CLASS}>
                <option value="">Any</option>
                {[1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>{value}+</option>)}
              </select>
            </label>
            <label className="space-y-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400">
              <span>Verification</span>
              <select value={verification} onChange={(event) => setVerification(event.target.value)} className={FIELD_CLASS}>
                <option value="all">Any status</option>
                {verificationOptions.map((option) => (
                  <option key={option} value={option}>{humanise(option)}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400">
              <span>Published within</span>
              <select value={publishedWithin} onChange={(event) => setPublishedWithin(event.target.value)} className={FIELD_CLASS}>
                <option value="all">Any time</option>
                <option value="7">Last 7 days</option>
                <option value="30">Last 30 days</option>
                <option value="90">Last 90 days</option>
              </select>
            </label>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
          <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 px-2.5 py-1 dark:bg-zinc-800">
              <BadgeCheck className="h-3.5 w-3.5" />
              Managed by you
            </span>
            <span>{filtered.length} matching publications</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {saveMessage ? (
              <span role="status" className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                {saveMessage}
              </span>
            ) : null}
            <button type="button" onClick={saveView} className={cn(BUTTON_SECONDARY, 'h-9 px-3 text-xs')}>
              <Save className="h-3.5 w-3.5" />
              Save view
            </button>
            <button
              type="button"
              onClick={resetFilters}
              disabled={!hasFilters}
              className={cn(BUTTON_SECONDARY, 'h-9 px-3 text-xs')}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Clear filters
            </button>
            <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 dark:border-zinc-800 dark:bg-zinc-950">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                aria-label="Table view"
                aria-pressed={viewMode === 'table'}
                className={cn('rounded-md p-1.5', viewMode === 'table' ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-white' : 'text-zinc-500')}
              >
                <Table2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                aria-label="Grid view"
                aria-pressed={viewMode === 'grid'}
                className={cn('rounded-md p-1.5', viewMode === 'grid' ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-white' : 'text-zinc-500')}
              >
                <ListIcon className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {filtered.length === 0 ? (
        <section className="rounded-xl border border-dashed border-zinc-300 bg-white px-5 py-16 text-center dark:border-zinc-700 dark:bg-zinc-900">
          <Building2 className="mx-auto h-9 w-9 text-zinc-400" />
          <h2 className="mt-3 text-base font-semibold text-zinc-900 dark:text-white">
            {overview.listings.length === 0
              ? 'No published marketplace listings yet'
              : hasFilters
                ? 'No publications match these filters'
                : `No ${statusFilter === 'all' ? '' : STATUS_META[statusFilter].label.toLowerCase()} publications`}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm leading-6 text-zinc-500 dark:text-zinc-400">
            {overview.listings.length === 0
              ? 'Create a marketplace advert from an assigned property. Drafts and pending submissions will remain in My Listings until they are published.'
              : hasFilters
                ? 'Clear the filters to return to your publication-scoped market view.'
                : 'Only successfully published listings appear in this status. Other states remain available in My Listings.'}
          </p>
          {hasFilters ? (
            <button type="button" onClick={resetFilters} className={cn(BUTTON_SECONDARY, 'mt-4')}>
              <X className="h-4 w-4" />
              Clear filters
            </button>
          ) : overview.canCreateListing ? (
            <Link href="/dashboard/agent/listings/new" className={cn(BUTTON_PRIMARY, 'mt-4')}>
              <Plus className="h-4 w-4" />
              List assigned property
            </Link>
          ) : (
            <Link href="/dashboard/agent/listings" className={cn(BUTTON_SECONDARY, 'mt-4')}>
              Open My Listings
            </Link>
          )}
        </section>
      ) : viewMode === 'table' ? (
        <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1180px] border-collapse text-left">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:border-zinc-800 dark:bg-zinc-800/60 dark:text-zinc-400">
                  <th className="px-4 py-3">Property</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Type &amp; purpose</th>
                  <th className="px-4 py-3">Price</th>
                  <th className="px-4 py-3">Verification</th>
                  <th className="px-4 py-3">Principal</th>
                  <th className="px-4 py-3">Listing agent</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Views</th>
                  <th className="px-4 py-3 text-right">Enquiries</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 text-sm dark:divide-zinc-800">
                {pageRows.map((listing) => {
                  const status = STATUS_META[listing.marketStatus];
                  return (
                    <tr key={listing.id} className="align-top transition-colors hover:bg-zinc-50/80 dark:hover:bg-zinc-800/30">
                      <td className="px-4 py-4">
                        <div className="flex min-w-[250px] items-center gap-3">
                          {listing.coverImage ? (
                            <img src={listing.coverImage} alt="" className="h-14 w-16 rounded-lg object-cover" />
                          ) : (
                            <span className="flex h-14 w-16 items-center justify-center rounded-lg bg-zinc-100 text-zinc-400 dark:bg-zinc-800">
                              <Building2 className="h-5 w-5" />
                            </span>
                          )}
                          <div className="min-w-0">
                            <Link
                              href={`/dashboard/agent/listings/${listing.sourceListingId}`}
                              className="block max-w-[220px] truncate font-semibold text-zinc-950 hover:text-emerald-700 dark:text-white dark:hover:text-emerald-300"
                            >
                              {listing.title}
                            </Link>
                            <p className="mt-1 font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                              {listing.id.slice(-10).toUpperCase()}
                            </p>
                            <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                              Published {new Date(listing.publishedAt).toLocaleDateString('en-NG')}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <p className="font-medium text-zinc-800 dark:text-zinc-200">{listing.area}</p>
                        <p className="mt-1 max-w-[200px] text-xs leading-5 text-zinc-500 dark:text-zinc-400">
                          {listing.address}
                        </p>
                      </td>
                      <td className="px-4 py-4">
                        <p className="font-medium text-zinc-800 dark:text-zinc-200">{humanise(listing.propertyType)}</p>
                        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">{purposeLabel(listing)}</p>
                      </td>
                      <td className="px-4 py-4">
                        <p className={cn('font-semibold tabular-nums', listing.price === null ? 'text-zinc-500 dark:text-zinc-400' : 'text-zinc-950 dark:text-white')}>
                          {naira(listing.price)}
                        </p>
                        {listing.price !== null && listing.pricePeriod ? (
                          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">{paymentPeriod(listing.pricePeriod)}</p>
                        ) : null}
                      </td>
                      <td className="px-4 py-4">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 px-2.5 py-1 text-[11px] font-medium text-zinc-700 dark:border-zinc-700 dark:text-zinc-300">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          {humanise(listing.verificationStatus)}
                        </span>
                      </td>
                      <td className="px-4 py-4">
                        <p className="max-w-[160px] truncate text-zinc-800 dark:text-zinc-200">{listing.ownerName || 'Not provided'}</p>
                        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">Property principal</p>
                      </td>
                      <td className="px-4 py-4">
                        <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-300">
                          <BadgeCheck className="h-3.5 w-3.5" />
                          You
                        </span>
                        <p className="mt-1 text-xs capitalize text-zinc-500 dark:text-zinc-400">
                          {listing.assignmentScope} mandate
                        </p>
                      </td>
                      <td className="px-4 py-4">
                        <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold', status.className)}>
                          <span className={cn('h-1.5 w-1.5 rounded-full', status.dot)} />
                          {status.label}
                        </span>
                        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">Managed by you</p>
                      </td>
                      <td className="px-4 py-4 text-right tabular-nums text-zinc-700 dark:text-zinc-300">
                        <span className="inline-flex items-center gap-1">
                          <Eye className="h-3.5 w-3.5 text-zinc-400" />
                          {listing.viewsCount.toLocaleString()}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-right">
                        <p className="font-semibold tabular-nums text-zinc-800 dark:text-zinc-200">{listing.openEnquiries}</p>
                        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">{listing.newEnquiries} new</p>
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex items-center justify-end gap-1">
                          <Link
                            href={`/dashboard/agent/listings/${listing.sourceListingId}`}
                            className="rounded-md px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-500/10"
                          >
                            Manage
                          </Link>
                          {listing.marketStatus === 'active' ? (
                            <a
                              href={`/listings/${listing.sourceListingId}`}
                              target="_blank"
                              rel="noreferrer"
                              aria-label={`Open public listing for ${listing.title}`}
                              className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-white"
                            >
                              <ExternalLink className="h-4 w-4" />
                            </a>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            pageStart={pageStart}
            pageEnd={pageEnd}
            total={filtered.length}
            onPage={setPage}
          />
        </section>
      ) : (
        <section className="space-y-3">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {pageRows.map((listing) => {
              const status = STATUS_META[listing.marketStatus];
              return (
                <article key={listing.id} className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
                  <div className="relative aspect-[16/9] bg-zinc-100 dark:bg-zinc-800">
                    {listing.coverImage ? (
                      <img src={listing.coverImage} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <span className="flex h-full items-center justify-center text-zinc-400">
                        <Building2 className="h-9 w-9" />
                      </span>
                    )}
                    <span className={cn('absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold shadow-sm', status.className)}>
                      <span className={cn('h-1.5 w-1.5 rounded-full', status.dot)} />
                      {status.label}
                    </span>
                  </div>
                  <div className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="truncate text-base font-semibold text-zinc-950 dark:text-white">{listing.title}</h2>
                        <p className="mt-1 flex items-center gap-1 text-xs text-zinc-500 dark:text-zinc-400">
                          <MapPin className="h-3.5 w-3.5" />
                          {listing.area}, {listing.state}
                        </p>
                      </div>
                      <span className="rounded-md bg-zinc-100 px-2 py-1 text-[10px] font-semibold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                        Managed by you
                      </span>
                    </div>
                    <p className={cn('mt-4 text-lg font-semibold tabular-nums', listing.price === null ? 'text-zinc-500 dark:text-zinc-400' : 'text-zinc-950 dark:text-white')}>
                      {naira(listing.price)}
                      {listing.price !== null && listing.pricePeriod ? (
                        <span className="ml-1 text-xs font-normal text-zinc-500 dark:text-zinc-400">{paymentPeriod(listing.pricePeriod)}</span>
                      ) : null}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-3 text-xs text-zinc-600 dark:text-zinc-400">
                      <span>{humanise(listing.propertyType)}</span>
                      <span>{purposeLabel(listing)}</span>
                      {listing.bedrooms !== null ? (
                        <span className="inline-flex items-center gap-1"><BedDouble className="h-3.5 w-3.5" />{listing.bedrooms}</span>
                      ) : null}
                      {listing.bathrooms !== null ? (
                        <span className="inline-flex items-center gap-1"><Bath className="h-3.5 w-3.5" />{listing.bathrooms}</span>
                      ) : null}
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-zinc-100 pt-3 text-xs dark:border-zinc-800">
                      <span className="inline-flex items-center gap-3 text-zinc-500 dark:text-zinc-400">
                        <span className="inline-flex items-center gap-1"><Eye className="h-3.5 w-3.5" />{listing.viewsCount}</span>
                        <span className="inline-flex items-center gap-1"><MessageSquare className="h-3.5 w-3.5" />{listing.openEnquiries}</span>
                      </span>
                      <Link
                        href={`/dashboard/agent/listings/${listing.sourceListingId}`}
                        className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline dark:text-emerald-300"
                      >
                        Manage <ChevronRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
          <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              pageStart={pageStart}
              pageEnd={pageEnd}
              total={filtered.length}
              onPage={setPage}
            />
          </div>
        </section>
      )}
    </div>
  );
}

function Pagination({
  currentPage,
  totalPages,
  pageStart,
  pageEnd,
  total,
  onPage,
}: {
  currentPage: number;
  totalPages: number;
  pageStart: number;
  pageEnd: number;
  total: number;
  onPage: (page: number) => void;
}) {
  return (
    <div className="flex flex-col items-center justify-between gap-3 border-t border-zinc-200 bg-zinc-50 px-4 py-3 text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-800/40 dark:text-zinc-400 sm:flex-row">
      <p>
        Showing <span className="font-semibold text-zinc-800 dark:text-zinc-200">{pageStart}–{pageEnd}</span>{' '}
        of <span className="font-semibold text-zinc-800 dark:text-zinc-200">{total}</span> matching publications
      </p>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onPage(currentPage - 1)}
          disabled={currentPage <= 1}
          aria-label="Previous page"
          className="rounded-md p-1.5 transition-colors hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-40 dark:hover:bg-zinc-700"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        {pageWindow(currentPage, totalPages).map((pageNumber) => (
          <button
            key={pageNumber}
            type="button"
            onClick={() => onPage(pageNumber)}
            aria-label={`Page ${pageNumber}`}
            aria-current={pageNumber === currentPage ? 'page' : undefined}
            className={cn(
              'min-w-8 rounded-md px-2 py-1.5 font-medium transition-colors',
              pageNumber === currentPage
                ? 'bg-emerald-600 text-white'
                : 'hover:bg-zinc-200 dark:hover:bg-zinc-700',
            )}
          >
            {pageNumber}
          </button>
        ))}
        <button
          type="button"
          onClick={() => onPage(currentPage + 1)}
          disabled={currentPage >= totalPages}
          aria-label="Next page"
          className="rounded-md p-1.5 transition-colors hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-40 dark:hover:bg-zinc-700"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
