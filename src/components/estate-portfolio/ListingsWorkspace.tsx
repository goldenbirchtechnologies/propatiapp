'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Building2,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileCheck2,
  Megaphone,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ListingRecord, ListingsResponse } from './types';
import {
  EmptyState,
  ErrorPanel,
  LoadingPanel,
  StatusPill,
  fieldClass,
  formatDate,
  formatNaira,
  primaryButtonClass,
  secondaryButtonClass,
  titleCase,
} from './primitives';

const PAGE_SIZE = 20;
const SCOPES = [
  { value: '', label: 'All' },
  { value: 'published', label: 'Published' },
  { value: 'draft', label: 'Drafts' },
  { value: 'pending', label: 'Pending approval' },
  { value: 'unpublished', label: 'Unpublished' },
  { value: 'expired', label: 'Expired' },
];

export function ListingsWorkspace({ orgId }: { orgId: string }) {
  const [scope, setScope] = useState('');
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ListingsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(PAGE_SIZE),
        sort,
      });
      if (scope) params.set('scope', scope);
      if (debouncedQuery) params.set('q', debouncedQuery);
      const response = await fetch(`/api/orgs/${orgId}/listings?${params}`, { cache: 'no-store' });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Could not load listings.');
      setData(payload);
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setLoading(false);
    }
  }, [orgId, page, sort, scope, debouncedQuery]);

  useEffect(() => {
    load();
  }, [load]);

  const listings = data?.data || [];
  const pagination = data?.pagination || { page: 1, limit: PAGE_SIZE, total: 0, totalPages: 1 };
  const summary = data?.summary || {};
  const performance = listings.reduce((totals, record) => {
    totals.views += Number(record.listing.viewsCount || 0);
    totals.applications += Number(record.listing._count?.applications || 0);
    totals.listedUnits += record.listing.units?.filter((unit) => unit.isListed).length || 0;
    totals.active += record.listing.status === 'active' ? 1 : 0;
    return totals;
  }, { views: 0, applications: 0, listedUnits: 0, active: 0 });

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-foreground">Marketing listings</h2>
            <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[10px] text-muted-foreground">{pagination.total}</span>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">Public marketing is managed separately from the internal unit inventory.</p>
        </div>
        <Link href="/dashboard/estate-manager/listings/new" className={primaryButtonClass}>
          <Plus className="h-4 w-4" /> Create Listing
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <PerformanceMetric icon={Megaphone} label="Active listings" value={String(summary.active || performance.active)} detail="Live in marketplace" />
        <PerformanceMetric icon={Eye} label="Listing views" value={performance.views.toLocaleString()} detail="Across this view" />
        <PerformanceMetric icon={FileCheck2} label="Applications" value={performance.applications.toLocaleString()} detail="Received" />
        <PerformanceMetric icon={Building2} label="Listed units" value={String(performance.listedUnits)} detail="Linked inventory" />
      </div>

      <div className="rounded-xl border border-border bg-card p-3">
        <div className="flex flex-col gap-2 xl:flex-row">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Search listings</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search listing title, address, city or state" className={cn(fieldClass, 'pl-9')} />
          </label>
          <div className="flex flex-wrap gap-1.5 rounded-lg bg-muted/60 p-1">
            {SCOPES.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => { setScope(item.value); setPage(1); }}
                className={cn(
                  'min-h-8 rounded-md px-3 text-[11px] font-semibold transition-colors',
                  scope === item.value ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
          <select aria-label="Sort listings" value={sort} onChange={(event) => { setSort(event.target.value); setPage(1); }} className={cn(fieldClass, 'xl:w-40')}>
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="name">Title A–Z</option>
          </select>
        </div>
      </div>

      {loading ? (
        <LoadingPanel rows={6} />
      ) : error ? (
        <ErrorPanel message={error} onRetry={load} />
      ) : listings.length === 0 ? (
        <EmptyState
          icon={Megaphone}
          title="No property listings yet."
          description={scope || debouncedQuery
            ? 'No listing matches this status and search. Change the view to inspect the rest of the register.'
            : 'Create a listing from an existing vacant unit. Publishing is a separate step from creating the underlying property record.'}
          action={
            scope || debouncedQuery ? (
              <button type="button" onClick={() => { setScope(''); setQuery(''); }} className={secondaryButtonClass}><X className="h-4 w-4" /> Clear filters</button>
            ) : (
              <Link href="/dashboard/estate-manager/listings/new" className={primaryButtonClass}><Plus className="h-4 w-4" /> Create Listing</Link>
            )
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
          {listings.map((record) => <ListingCard key={record.id} record={record} />)}
        </div>
      )}

      {!loading && !error && pagination.total > 0 && (
        <div className="flex flex-col items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 sm:flex-row">
          <p className="text-xs text-muted-foreground">Showing {(pagination.page - 1) * pagination.limit + 1}–{Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total}</p>
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={page <= 1} className={secondaryButtonClass}><ChevronLeft className="h-4 w-4" /> Previous</button>
            <span className="px-2 font-mono text-xs text-muted-foreground">{pagination.page} / {pagination.totalPages}</span>
            <button type="button" onClick={() => setPage((value) => Math.min(pagination.totalPages, value + 1))} disabled={page >= pagination.totalPages} className={secondaryButtonClass}>Next <ChevronRight className="h-4 w-4" /></button>
          </div>
        </div>
      )}
    </div>
  );
}

function PerformanceMetric({
  icon: Icon,
  label,
  value,
  detail,
}: {
  icon: typeof Eye;
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </div>
      <p className="mt-3 font-mono text-xl font-semibold text-foreground">{value}</p>
      <p className="mt-0.5 text-[11px] text-muted-foreground">{detail}</p>
    </div>
  );
}

function listingStatus(record: ListingRecord) {
  const listing = record.listing;
  if (listing.status === 'active' && listing.expiresAt && new Date(listing.expiresAt).getTime() < Date.now()) return 'expired';
  if (listing.status === 'suspended') return 'unpublished';
  if (listing.verification && !['certified', 'rejected'].includes(listing.verification.overallStatus)) return 'pending approval';
  return listing.status;
}

function ListingCard({ record }: { record: ListingRecord }) {
  const listing = record.listing;
  const status = listingStatus(record);
  const listedUnits = listing.units?.filter((unit) => unit.isListed).length || 0;
  return (
    <article className="group overflow-hidden rounded-xl border border-border bg-card transition-colors hover:border-primary/30">
      <div className="relative h-36 overflow-hidden border-b border-border bg-muted">
        {listing.images?.[0]?.url ? (
          <img src={listing.images[0].url} alt="" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]" />
        ) : (
          <div className="flex h-full items-center justify-center"><Building2 className="h-9 w-9 text-muted-foreground" /></div>
        )}
        <div className="absolute left-3 top-3"><StatusPill value={status} /></div>
      </div>
      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <Link href={`/listings/${listing.id}`} className="block truncate text-sm font-semibold text-foreground hover:text-primary">{listing.title}</Link>
            <p className="mt-1 truncate text-xs text-muted-foreground">{[listing.address, listing.city, listing.state].filter(Boolean).join(', ')}</p>
          </div>
          <p className="shrink-0 font-mono text-sm font-semibold text-foreground">{formatNaira(listing.price, true)}</p>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
          <span>{titleCase(listing.listingType)}</span>
          <span>{listedUnits} listed unit{listedUnits === 1 ? '' : 's'}</span>
          <span>{listing._count?.applications || 0} applications</span>
          <span>{listing.viewsCount || 0} views</span>
        </div>
        <div className="mt-4 flex items-center justify-between border-t border-border pt-3">
          <p className="text-[11px] text-muted-foreground">
            {listing.publishedAt ? `Published ${formatDate(listing.publishedAt, { day: 'numeric', month: 'short' })}` : `Created ${formatDate(record.createdAt, { day: 'numeric', month: 'short' })}`}
          </p>
          <Link href={`/dashboard/estate-manager/listings/${listing.id}`} className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
            Manage <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </article>
  );
}
