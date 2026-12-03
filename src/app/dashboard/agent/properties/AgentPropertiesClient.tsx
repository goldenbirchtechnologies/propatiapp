'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Building2,
  CalendarClock,
  Download,
  ExternalLink,
  Home,
  LayoutGrid,
  List,
  MapPin,
  MoreHorizontal,
  Search,
  Users,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { StatCard } from '@/components/ui/stat-card';
import { EmptyState } from '@/components/ui/empty-state';
import { cn } from '@/lib/utils';
import type { Capability, PortfolioEstate } from '@/lib/agent-workspace';

type View = 'list' | 'grid';

const MANDATE_LABELS: Record<string, string> = {
  exclusive: 'Exclusive mandate',
  cobrokered: 'Co-brokered',
  direct: 'Direct listing',
};

const ALL = 'all';

function badgeTone(value: string) {
  const normalized = value.toLowerCase();
  if (['verified', 'active', 'approved', 'occupied'].includes(normalized)) {
    return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';
  }
  if (['pending', 'submitted', 'draft', 'restricted'].includes(normalized)) {
    return 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300';
  }
  if (['rejected', 'revoked', 'expired', 'suspended', 'archived'].includes(normalized)) {
    return 'border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-300';
  }
  return 'border-zinc-200 bg-zinc-100 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300';
}

function Pill({ children, tone }: { children: React.ReactNode; tone?: string }) {
  return (
    <span className={cn('inline-flex h-5 items-center rounded-full border px-2 text-[11px] font-medium capitalize', badgeTone(tone ?? ''))}>
      {children}
    </span>
  );
}

function FilterSelect({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: { value: string; label: string }[] }) {
  return (
    <label className="flex min-w-0 items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-9 w-full rounded-lg border border-zinc-200 bg-white px-2.5 text-sm text-zinc-700 outline-none focus:border-emerald-500 dark:border-[#27272a] dark:bg-[#121214] dark:text-zinc-200"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
    </label>
  );
}

function EstateMetrics({ estate }: { estate: PortfolioEstate }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      <div className="rounded-lg border border-zinc-200 px-3 py-2 dark:border-[#27272a]">
        <p className="text-[10px] uppercase tracking-wide text-zinc-500">Units</p>
        <p className="text-sm font-semibold text-zinc-900 dark:text-white">{estate.unitCount}</p>
      </div>
      <div className="rounded-lg border border-zinc-200 px-3 py-2 dark:border-[#27272a]">
        <p className="text-[10px] uppercase tracking-wide text-zinc-500">Occupied</p>
        <p className="text-sm font-semibold text-zinc-900 dark:text-white">{estate.occupiedUnitCount}</p>
      </div>
      <div className="rounded-lg border border-zinc-200 px-3 py-2 dark:border-[#27272a]">
        <p className="text-[10px] uppercase tracking-wide text-zinc-500">Vacant</p>
        <p className="text-sm font-semibold text-zinc-900 dark:text-white">{estate.vacantUnitCount}</p>
      </div>
      <div className="rounded-lg border border-zinc-200 px-3 py-2 dark:border-[#27272a]">
        <p className="text-[10px] uppercase tracking-wide text-zinc-500">Listed</p>
        <p className="text-sm font-semibold text-zinc-900 dark:text-white">{estate.listedUnitCount}</p>
      </div>
    </div>
  );
}

function EstateCard({ estate, view }: { estate: PortfolioEstate; view: View }) {
  const base = `/dashboard/agent/properties/${estate.id}`;
  const can = (capability: Capability) => estate.capabilities.includes(capability);
  const location = [estate.area, estate.state].filter(Boolean).join(', ');

  return (
    <article
      className={cn(
        'overflow-hidden rounded-xl border border-zinc-200 bg-white transition-colors hover:border-emerald-500/40 dark:border-[#27272a] dark:bg-[#121214]',
        view === 'grid' ? 'flex flex-col' : 'sm:flex'
      )}
    >
      <Link href={`${base}/overview`} className={cn('group relative block shrink-0 overflow-hidden bg-zinc-100 dark:bg-zinc-900', view === 'grid' ? 'aspect-[16/9] w-full' : 'h-44 w-full sm:h-auto sm:w-60')}>
        {estate.coverImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={estate.coverImage} alt={estate.name} className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-emerald-50 to-zinc-100 dark:from-emerald-950/30 dark:to-zinc-900">
            <Building2 className="h-10 w-10 text-emerald-600/50" />
          </div>
        )}
        <span className="absolute bottom-2 left-2 rounded-md bg-black/65 px-2 py-1 text-[11px] font-medium text-white">
          {estate.unitCount} {estate.unitCount === 1 ? 'unit' : 'units'}
        </span>
      </Link>

      <div className="flex min-w-0 flex-1 flex-col gap-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Link href={`${base}/overview`} className="truncate text-lg font-semibold text-zinc-900 hover:text-emerald-700 dark:text-white dark:hover:text-emerald-300">
                {estate.name}
              </Link>
              <Pill tone={estate.verificationStatus}>{estate.verificationStatus.replaceAll('_', ' ')}</Pill>
              <Pill>{estate.category.replaceAll('_', ' ')}</Pill>
            </div>
            <p className="mt-1 flex items-center gap-1 text-xs text-zinc-500 dark:text-zinc-400">
              <MapPin className="h-3.5 w-3.5" /> {location || estate.address || 'Location not provided'}
            </p>
            <p className="mt-1 truncate text-xs text-zinc-500">{estate.address}</p>
          </div>
          <Pill tone={estate.mandateStatus}>{MANDATE_LABELS[estate.mandateType] ?? estate.mandateType}</Pill>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
          <span className="flex items-center gap-1"><Users className="h-3.5 w-3.5" /> {estate.owner?.fullName || estate.owner?.email || 'Owner not provided'}</span>
          <span className="flex items-center gap-1"><CalendarClock className="h-3.5 w-3.5" /> {estate.mandateEffectiveUntil ? `Expires ${new Date(estate.mandateEffectiveUntil).toLocaleDateString('en-NG')}` : 'No expiry set'}</span>
          <span>{estate.permissionCount} permissions granted</span>
          {estate.restrictedUnitCount > 0 && <Pill tone="pending">{estate.restrictedUnitCount} units restricted</Pill>}
        </div>

        <EstateMetrics estate={estate} />

        <div className="mt-auto flex flex-wrap items-center gap-2">
          <Link href={`${base}/overview`} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-sm font-medium text-white hover:bg-emerald-500">
            <ExternalLink className="h-4 w-4" /> Open workspace
          </Link>
          <Link href={`${base}/units`} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 px-3.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-[#27272a] dark:text-zinc-200 dark:hover:bg-zinc-900">
            <Home className="h-4 w-4" /> View units
          </Link>
          {can('manage_inspections') && (
            <Link href={`${base}/inspections`} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 px-3.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-[#27272a] dark:text-zinc-200 dark:hover:bg-zinc-900">
              <CalendarClock className="h-4 w-4" /> Inspections
            </Link>
          )}
          {can('contact_owner') && (
            <Link href={`${base}/owner`} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 px-3.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-[#27272a] dark:text-zinc-200 dark:hover:bg-zinc-900">
              Contact owner
            </Link>
          )}
          <Link
            href={`${base}/mandate`}
            className="ml-auto inline-flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 hover:bg-zinc-50 dark:border-[#27272a] dark:hover:bg-zinc-900"
            aria-label={`More about ${estate.name}`}
          >
            <MoreHorizontal className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </article>
  );
}

export default function AgentPropertiesClient({ estates }: { estates: PortfolioEstate[] }) {
  const [query, setQuery] = useState('');
  const [mandateType, setMandateType] = useState(ALL);
  const [mandateStatus, setMandateStatus] = useState(ALL);
  const [verification, setVerification] = useState(ALL);
  const [occupancy, setOccupancy] = useState(ALL);
  const [listingStatus, setListingStatus] = useState(ALL);
  const [jurisdiction, setJurisdiction] = useState(ALL);
  const [view, setView] = useState<View>('list');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);

  const totals = useMemo(() => ({
    properties: estates.length,
    units: estates.reduce((total, estate) => total + estate.unitCount, 0),
    vacant: estates.reduce((total, estate) => total + estate.vacantUnitCount, 0),
    occupied: estates.reduce((total, estate) => total + estate.occupiedUnitCount, 0),
    listings: estates.reduce((total, estate) => total + estate.activeListingCount, 0),
    inspections: estates.reduce((total, estate) => total + estate.pendingInspectionCount, 0),
  }), [estates]);

  const jurisdictions = useMemo(
    () => Array.from(new Set(estates.map((estate) => estate.state).filter(Boolean))).sort(),
    [estates]
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return estates.filter((estate) => {
      if (needle) {
        const haystack = [estate.name, estate.address, estate.area, estate.state, estate.id, estate.owner?.fullName].filter(Boolean).join(' ').toLowerCase();
        if (!haystack.includes(needle)) return false;
      }
      if (mandateType !== ALL && estate.mandateType !== mandateType) return false;
      if (mandateStatus !== ALL && estate.mandateStatus !== mandateStatus) return false;
      if (verification !== ALL && estate.verificationStatus !== verification) return false;
      if (jurisdiction !== ALL && estate.state !== jurisdiction) return false;
      if (occupancy === 'vacant' && estate.vacantUnitCount === 0) return false;
      if (occupancy === 'occupied' && estate.occupiedUnitCount === 0) return false;
      if (occupancy === 'fully_occupied' && estate.unitCount > 0 && estate.vacantUnitCount > 0) return false;
      if (listingStatus === 'listed' && estate.activeListingCount === 0) return false;
      if (listingStatus === 'unlisted' && estate.activeListingCount > 0) return false;
      return true;
    });
  }, [estates, query, mandateType, mandateStatus, verification, occupancy, listingStatus, jurisdiction]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / perPage));
  const currentPage = Math.min(page, pageCount);
  const visible = filtered.slice((currentPage - 1) * perPage, currentPage * perPage);
  const hasFilters = Boolean(query) || [mandateType, mandateStatus, verification, occupancy, listingStatus, jurisdiction].some((value) => value !== ALL);

  const clearFilters = () => {
    setQuery('');
    setMandateType(ALL);
    setMandateStatus(ALL);
    setVerification(ALL);
    setOccupancy(ALL);
    setListingStatus(ALL);
    setJurisdiction(ALL);
    setPage(1);
  };

  const exportPortfolio = () => {
    const rows = [
      ['Property', 'Category', 'Location', 'Owner', 'Mandate', 'Mandate status', 'Units', 'Occupied', 'Vacant', 'Listed', 'Permissions', 'Workspace'],
      ...estates.map((estate) => [
        estate.name,
        estate.category,
        [estate.area, estate.state].filter(Boolean).join(', '),
        estate.owner?.fullName || estate.owner?.email || '',
        estate.mandateType,
        estate.mandateStatus,
        String(estate.unitCount),
        String(estate.occupiedUnitCount),
        String(estate.vacantUnitCount),
        String(estate.listedUnitCount),
        String(estate.permissionCount),
        `/dashboard/agent/properties/${estate.id}/overview`,
      ]),
    ];
    const csv = rows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `agent-portfolio-${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Agent workspace / Managed properties</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">Managed Properties</h1>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">Manage assigned properties, units, mandates and marketplace activity.</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden text-xs text-zinc-500 sm:inline">{totals.properties} assigned {totals.properties === 1 ? 'estate' : 'estates'}</span>
          <Button variant="outline" size="sm" onClick={exportPortfolio}>
            <Download className="mr-2 h-4 w-4" /> Export portfolio
          </Button>
        </div>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        <StatCard label="Properties" value={totals.properties} icon={Building2} sub="Assigned to you" />
        <StatCard label="Total units" value={totals.units} icon={Home} sub="Across portfolio" />
        <StatCard label="Vacant units" value={totals.vacant} icon={Home} sub="Available" />
        <StatCard label="Occupied units" value={totals.occupied} icon={Users} sub="Under lease" />
        <StatCard label="Active listings" value={totals.listings} icon={LayoutGrid} sub="On marketplace" />
        <StatCard label="Pending inspections" value={totals.inspections} icon={CalendarClock} sub="Awaiting action" />
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-3 dark:border-[#27272a] dark:bg-[#121214]">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <Input
              value={query}
              onChange={(event) => { setQuery(event.target.value); setPage(1); }}
              placeholder="Search by property name, address, location or reference..."
              className="h-9 pl-9"
            />
          </div>
          <div className="flex items-center gap-1 rounded-lg border border-zinc-200 p-1 dark:border-[#27272a]">
            <button
              type="button"
              onClick={() => setView('list')}
              aria-pressed={view === 'list'}
              className={cn('flex h-7 items-center gap-1 rounded-md px-2 text-xs', view === 'list' ? 'bg-zinc-100 font-medium text-zinc-900 dark:bg-zinc-800 dark:text-white' : 'text-zinc-500')}
            >
              <List className="h-3.5 w-3.5" /> List
            </button>
            <button
              type="button"
              onClick={() => setView('grid')}
              aria-pressed={view === 'grid'}
              className={cn('flex h-7 items-center gap-1 rounded-md px-2 text-xs', view === 'grid' ? 'bg-zinc-100 font-medium text-zinc-900 dark:bg-zinc-800 dark:text-white' : 'text-zinc-500')}
            >
              <LayoutGrid className="h-3.5 w-3.5" /> Grid
            </button>
          </div>
        </div>

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
          <FilterSelect label="Mandate type" value={mandateType} onChange={(value) => { setMandateType(value); setPage(1); }} options={[
            { value: ALL, label: 'Mandate: All types' },
            { value: 'exclusive', label: 'Exclusive' },
            { value: 'cobrokered', label: 'Co-brokered' },
            { value: 'direct', label: 'Direct' },
          ]} />
          <FilterSelect label="Mandate status" value={mandateStatus} onChange={(value) => { setMandateStatus(value); setPage(1); }} options={[
            { value: ALL, label: 'Status: All' },
            { value: 'active', label: 'Active' },
            { value: 'pending', label: 'Pending' },
            { value: 'expired', label: 'Expired' },
            { value: 'revoked', label: 'Revoked' },
          ]} />
          <FilterSelect label="Verification" value={verification} onChange={(value) => { setVerification(value); setPage(1); }} options={[
            { value: ALL, label: 'Verification: All' },
            { value: 'verified', label: 'Verified' },
            { value: 'submitted', label: 'Submitted' },
            { value: 'draft', label: 'Draft' },
            { value: 'not_started', label: 'Not started' },
            { value: 'basic', label: 'Basic tier' },
          ]} />
          <FilterSelect label="Occupancy" value={occupancy} onChange={(value) => { setOccupancy(value); setPage(1); }} options={[
            { value: ALL, label: 'Occupancy: All' },
            { value: 'vacant', label: 'Has vacant units' },
            { value: 'occupied', label: 'Has occupied units' },
            { value: 'fully_occupied', label: 'Fully occupied' },
          ]} />
          <FilterSelect label="Listing status" value={listingStatus} onChange={(value) => { setListingStatus(value); setPage(1); }} options={[
            { value: ALL, label: 'Listings: All' },
            { value: 'listed', label: 'Listed on marketplace' },
            { value: 'unlisted', label: 'No active listing' },
          ]} />
          <FilterSelect label="Jurisdiction" value={jurisdiction} onChange={(value) => { setJurisdiction(value); setPage(1); }} options={[
            { value: ALL, label: 'Jurisdiction: All' },
            ...jurisdictions.map((state) => ({ value: state, label: state })),
          ]} />
        </div>

        {hasFilters && (
          <div className="flex items-center justify-end">
            <button type="button" onClick={clearFilters} className="flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200">
              <X className="h-3.5 w-3.5" /> Clear filters
            </button>
          </div>
        )}
      </div>

      {estates.length === 0 ? (
        <EmptyState
          icon={Building2}
          variant="bordered"
          title="No properties assigned yet"
          description="When a landlord assigns you a property, it will appear here with its mandate and permissions."
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Search}
          variant="bordered"
          title="No properties match these filters"
          description="Adjust your search or clear the filters to see your full portfolio."
          action={<Button variant="outline" size="sm" onClick={clearFilters}>Clear filters</Button>}
        />
      ) : (
        <div className={cn(view === 'grid' ? 'grid gap-4 md:grid-cols-2 xl:grid-cols-3' : 'space-y-4')}>
          {visible.map((estate) => (
            <EstateCard key={estate.id} estate={estate} view={view} />
          ))}
        </div>
      )}

      {filtered.length > 0 && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-zinc-500">
            Showing {(currentPage - 1) * perPage + 1}–{Math.min(currentPage * perPage, filtered.length)} of {filtered.length} properties
          </p>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 text-xs text-zinc-500">
              Rows per page
              <select
                value={perPage}
                onChange={(event) => { setPerPage(Number(event.target.value)); setPage(1); }}
                className="h-8 rounded-md border border-zinc-200 bg-white px-2 text-xs text-zinc-700 dark:border-[#27272a] dark:bg-[#121214] dark:text-zinc-200"
              >
                {[5, 10, 20, 50].map((size) => <option key={size} value={size}>{size}</option>)}
              </select>
            </label>
            <div className="flex items-center gap-1">
              <Button variant="outline" size="sm" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>Previous</Button>
              <span className="px-2 text-xs text-zinc-500">{currentPage} / {pageCount}</span>
              <Button variant="outline" size="sm" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}>Next</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
