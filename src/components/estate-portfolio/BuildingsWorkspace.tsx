'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Archive,
  ArrowRight,
  Building2,
  ChevronLeft,
  ChevronRight,
  FileText,
  Grid2X2,
  List,
  MoreHorizontal,
  Pencil,
  Plus,
  SlidersHorizontal,
  Search,
  Trash2,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import type { BuildingListResponse, BuildingRecord, EstateOption } from './types';
import {
  EmptyState,
  ErrorPanel,
  LoadingPanel,
  StatusPill,
  fieldClass,
  formatDate,
  primaryButtonClass,
  secondaryButtonClass,
  titleCase,
} from './primitives';

type ViewMode = 'grid' | 'table';

const PAGE_SIZE = 18;

export function BuildingsWorkspace({
  orgId,
  estates,
  standalone = false,
  focus,
}: {
  orgId: string;
  estates: EstateOption[];
  standalone?: boolean;
  focus?: { status?: string; attention?: boolean };
}) {
  const copyText = useTranslations();

  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [estateId, setEstateId] = useState('');
  const [category, setCategory] = useState('');
  const [location, setLocation] = useState('');
  const [status, setStatus] = useState(focus?.status || '');
  const [floors, setFloors] = useState('');
  const [sort, setSort] = useState('-createdAt');
  const [view, setView] = useState<ViewMode>('table');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<BuildingListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<{ building: BuildingRecord; action: 'archive' | 'delete' } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [acting, setActing] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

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
      if (debouncedQuery) params.set('q', debouncedQuery);
      if (estateId) params.set('estateId', estateId);
      if (category) params.set('category', category);
      if (location.trim()) params.set('location', location.trim());
      if (status) params.set('status', status);
      if (floors) params.set('floors', floors);
      const response = await fetch(`/api/orgs/${orgId}/buildings?${params}`, { cache: 'no-store' });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Could not load buildings.');
      setData(payload);
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setLoading(false);
    }
  }, [orgId, page, sort, debouncedQuery, estateId, category, location, status, floors]);

  useEffect(() => {
    load();
  }, [load]);

  const [filtersOpen, setFiltersOpen] = useState(false);
  const activeFilters = [
    estateId ? { label: estates.find((estate) => estate.id === estateId)?.title || 'Estate', clear: () => setEstateId('') } : null,
    category ? { label: titleCase(category), clear: () => setCategory('') } : null,
    location ? { label: location, clear: () => setLocation('') } : null,
    status ? { label: titleCase(status), clear: () => setStatus('') } : null,
    floors ? { label: floors === '1' ? '1 floor' : floors === '2-4' ? '2–4 floors' : '5+ floors', clear: () => setFloors('') } : null,
  ].filter(Boolean) as Array<{ label: string; clear: () => void }>;

  function openConfirmation(building: BuildingRecord, action: 'archive' | 'delete') {
    setPending({ building, action });
    setActionError(null);
    requestAnimationFrame(() => dialogRef.current?.showModal());
  }

  async function executeAction() {
    if (!pending) return;
    setActing(true);
    setActionError(null);
    try {
      const response = await fetch(`/api/orgs/${orgId}/buildings/${pending.building.id}`, {
        method: pending.action === 'delete' ? 'DELETE' : 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: pending.action === 'delete' ? undefined : JSON.stringify({ action: 'archive' }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'This action could not be completed.');
      dialogRef.current?.close();
      setPending(null);
      window.dispatchEvent(new Event('estate-portfolio-changed'));
      await load();
    } catch (reason) {
      setActionError((reason as Error).message);
    } finally {
      setActing(false);
    }
  }

  const buildings = data?.data || [];
  const pagination = data?.pagination || { page: 1, limit: PAGE_SIZE, total: 0, totalPages: 1 };

  return (
    <div className="space-y-4">
      <div className="em-filters">
        <div className="em-tools">
          {!standalone && <h2>{copyText('navigation.buildings')} <small>{pagination.total}</small></h2>}
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Search buildings</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search buildings or addresses"
              className={cn(fieldClass, 'pl-9')}
            />
          </label>
          <button type="button" aria-expanded={filtersOpen} aria-controls="inventory-filters" className={secondaryButtonClass} onClick={() => setFiltersOpen(!filtersOpen)}>
            <SlidersHorizontal size={15} /> {copyText('common.filters')}
          </button>
          <div className="flex items-center gap-2">
            <select aria-label="Sort buildings" value={sort} onChange={(event) => { setSort(event.target.value); setPage(1); }} className={cn(fieldClass, 'w-40')}>
              <option value="-createdAt">{copyText('common.newestFirst')}</option>
              <option value="+createdAt">{copyText('workspace.oldestFirst')}</option>
              <option value="+name">Name A–Z</option>
              <option value="-floors">Most floors</option>
              <option value="-expectedUnits">Largest capacity</option>
            </select>
            <div className="flex rounded-lg border border-border p-0.5" aria-label="Building view">
              <button
                type="button"
                aria-label={copyText('workspace.gridView')}
                aria-pressed={view === 'grid'}
                onClick={() => setView('grid')}
                className={cn('grid h-8 w-8 place-items-center rounded-md', view === 'grid' ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground')}
              >
                <Grid2X2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Table view"
                aria-pressed={view === 'table'}
                onClick={() => setView('table')}
                className={cn('grid h-8 w-8 place-items-center rounded-md', view === 'table' ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground')}
              >
                <List className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
        <div id="inventory-filters" hidden={!filtersOpen}>
            <select aria-label="Filter by estate" value={estateId} onChange={(event) => { setEstateId(event.target.value); setPage(1); }} className={cn(fieldClass, 'min-w-0 xl:w-44')}>
              <option value="">All estates</option>
              {estates.map((estate) => <option key={estate.id} value={estate.id}>{estate.title}</option>)}
            </select>
            <input aria-label="Filter by location" placeholder="City, state or LGA" value={location} onChange={(event) => { setLocation(event.target.value); setPage(1); }} className={cn(fieldClass, 'min-w-0 xl:w-40')} />
            <select aria-label="Filter by building category" value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }} className={cn(fieldClass, 'min-w-0 xl:w-40')}>
              <option value="">{copyText('common.allCategories')}</option>
              {['residential', 'commercial', 'mixed_use', 'industrial', 'hospitality', 'other'].map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}
            </select>
            <select aria-label="Filter by operational status" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }} className={cn(fieldClass, 'min-w-0 xl:w-40')}>
              <option value="">{copyText('common.allStatuses')}</option>
              {['operational', 'under_maintenance', 'inactive', 'draft'].map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}
            </select>
            <select aria-label="Filter by number of floors" value={floors} onChange={(event) => { setFloors(event.target.value); setPage(1); }} className={cn(fieldClass, 'min-w-0 xl:w-36')}>
              <option value="">All floors</option>
              <option value="1">1 floor</option>
              <option value="2-4">2–4 floors</option>
              <option value="5+">5+ floors</option>
            </select>
        </div>
        {activeFilters.length > 0 && <div className="mt-3">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            {activeFilters.map((filter) => (
              <button key={filter.label} type="button" onClick={filter.clear} className="inline-flex min-h-7 items-center gap-1 rounded-full border border-border bg-muted px-2.5 text-[11px] font-medium text-foreground hover:border-primary/30">
                {filter.label} <X className="h-3 w-3" />
              </button>
            ))}
            {activeFilters.length > 0 && (
              <button
                type="button"
                onClick={() => { setEstateId(''); setCategory(''); setLocation(''); setStatus(''); setFloors(''); setPage(1); }}
                className="px-2 text-[11px] font-semibold text-primary hover:underline"
              >
                {copyText('common.clearFilters')}
              </button>
            )}
          </div>
        </div>}
      </div>

      {loading ? (
        <LoadingPanel rows={6} />
      ) : error ? (
        <ErrorPanel message={error} onRetry={load} />
      ) : buildings.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="No buildings have been added yet."
          description={activeFilters.length || debouncedQuery
            ? 'No building matches the current search and filters. Clear them to see the full directory.'
            : 'Create a building to register its address, structure, management details and unit inventory.'}
          action={activeFilters.length || debouncedQuery ? (
            <button type="button" onClick={() => { setQuery(''); setEstateId(''); setCategory(''); setLocation(''); setStatus(''); setFloors(''); }} className={secondaryButtonClass}>
              {copyText('common.clearFilters')}
            </button>
          ) : (
            <Link href="/dashboard/estate-manager/portfolio/buildings/new" className={primaryButtonClass}>
              <Plus className="h-4 w-4" /> {copyText('operations.addBuilding')}
            </Link>
          )}
        />
      ) : view === 'grid' ? (
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {buildings.map((building) => (
            <BuildingCard key={building.id} building={building} onAction={openConfirmation} />
          ))}
        </div>
      ) : (
        <BuildingsTable buildings={buildings} onAction={openConfirmation} />
      )}

      {!loading && !error && pagination.totalPages > 1 && (
        <div className="flex flex-col items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 sm:flex-row">
          <p className="text-xs text-muted-foreground">
            {copyText('common.showing')} <span className="font-mono font-semibold text-foreground">{(pagination.page - 1) * pagination.limit + 1}</span>–
            <span className="font-mono font-semibold text-foreground">{Math.min(pagination.page * pagination.limit, pagination.total)}</span> of{' '}
            <span className="font-mono font-semibold text-foreground">{pagination.total}</span>
          </p>
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={page <= 1} className={secondaryButtonClass}>
              <ChevronLeft className="h-4 w-4" /> {copyText('common.previous')}
            </button>
            <span className="px-2 font-mono text-xs text-muted-foreground">{pagination.page} / {pagination.totalPages}</span>
            <button type="button" onClick={() => setPage((value) => Math.min(pagination.totalPages, value + 1))} disabled={page >= pagination.totalPages} className={secondaryButtonClass}>
              {copyText('common.next')} <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <dialog
        ref={dialogRef}
        onCancel={(event) => {
          if (acting) event.preventDefault();
          else setPending(null);
        }}
        className="m-auto w-[min(92vw,440px)] rounded-xl border border-border bg-card p-0 text-foreground shadow-xl backdrop:bg-black/45"
      >
        <div className="p-5">
          <h2 className="text-base font-semibold">{pending?.action === 'delete' ? 'Delete building' : copyText('workflow.archive')}</h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {pending?.action === 'delete'
              ? 'Permanent deletion is only allowed when the building has no units, documents, inspections or maintenance records.'
              : `Archive ${pending?.building.name || 'this building'}? Units, residents, agreements, payments and maintenance records will be preserved.`}
          </p>
          {actionError && <p role="alert" className="mt-3 rounded-lg border border-red-500/20 bg-red-500/5 p-3 text-sm text-red-700 dark:text-red-300">{actionError}</p>}
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" onClick={() => dialogRef.current?.close()} disabled={acting} className={secondaryButtonClass}>{copyText('common.cancel')}</button>
            <button
              type="button"
              onClick={executeAction}
              disabled={acting}
              className={cn(
                'inline-flex min-h-10 items-center rounded-lg px-4 text-sm font-semibold text-white disabled:opacity-50',
                pending?.action === 'delete' ? 'bg-red-600 hover:bg-red-700' : 'bg-amber-600 hover:bg-amber-700',
              )}
            >
              {acting ? 'Working…' : pending?.action === 'delete' ? 'Delete permanently' : copyText('workflow.archive')}
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}

function BuildingActions({
  building,
  onAction,
}: {
  building: BuildingRecord;
  onAction: (building: BuildingRecord, action: 'archive' | 'delete') => void;
}) {
  const copyText = useTranslations();

  const href = `/dashboard/estate-manager/portfolio/buildings/${building.id}`;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" aria-label={copyText('workflow.actions', { value: building.name })} className="grid h-9 w-9 place-items-center rounded-lg border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground">
          <MoreHorizontal className="h-4 w-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem asChild><Link href={href}>View building</Link></DropdownMenuItem>
        <DropdownMenuItem asChild><Link href={`${href}?edit=1`}><Pencil className="mr-2 h-3.5 w-3.5" /> Edit building</Link></DropdownMenuItem>
        <DropdownMenuItem asChild><Link href={`/dashboard/estate-manager/portfolio?tab=units&buildingId=${encodeURIComponent(building.id)}`}><Building2 className="mr-2 h-3.5 w-3.5" /> {copyText('workflow.units')}</Link></DropdownMenuItem>
        <DropdownMenuItem asChild><Link href={`${href}?section=residents`}><Users className="mr-2 h-3.5 w-3.5" /> View residents</Link></DropdownMenuItem>
        <DropdownMenuItem asChild><Link href={`${href}?section=documents`}><FileText className="mr-2 h-3.5 w-3.5" /> {copyText('navigation.documents')}</Link></DropdownMenuItem>
        <DropdownMenuItem asChild><Link href={`${href}?section=maintenance`}><Wrench className="mr-2 h-3.5 w-3.5" /> {copyText('navigation.maintenance')}</Link></DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => onAction(building, 'archive')}><Archive className="mr-2 h-3.5 w-3.5" /> Archive</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onAction(building, 'delete')} className="text-red-600 focus:text-red-600 dark:text-red-400">
          <Trash2 className="mr-2 h-3.5 w-3.5" /> {copyText('operations.delete')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function BuildingCard({
  building,
  onAction,
}: {
  building: BuildingRecord;
  onAction: (building: BuildingRecord, action: 'archive' | 'delete') => void;
}) {
  const copyText = useTranslations();

  const occupied = building.units?.filter((unit) => unit.occupancy === 'OCCUPIED').length || 0;
  const total = building.units?.length || 0;
  const rate = total ? Math.round((occupied / total) * 100) : 0;
  const openMaintenance = building.maintenanceTickets?.length || 0;
  return (
    <article className="group overflow-hidden rounded-xl border border-border bg-card transition-colors hover:border-primary/30">
      <div className="relative h-32 overflow-hidden border-b border-border bg-muted">
        {building.coverImageUrl ? (
          <img src={building.coverImageUrl} alt="" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]" />
        ) : (
          <div className="flex h-full items-center justify-center bg-[radial-gradient(circle_at_20%_20%,rgba(0,108,73,.1),transparent_45%),radial-gradient(circle_at_80%_80%,rgba(59,130,246,.07),transparent_45%)]">
            <Building2 className="h-9 w-9 text-muted-foreground" />
          </div>
        )}
        <div className="absolute left-3 top-3 flex gap-1.5">
          <StatusPill value={building.operationalStatus} />
          {openMaintenance > 0 && <span className="inline-flex min-h-6 items-center rounded-full border border-amber-500/20 bg-card px-2 text-[11px] font-semibold text-amber-700 dark:text-amber-300">{openMaintenance} open</span>}
        </div>
        <div className="absolute bottom-3 right-3">
          <BuildingActions building={building} onAction={onAction} />
        </div>
      </div>
      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <Link href={`/dashboard/estate-manager/portfolio/buildings/${building.id}`} className="block truncate text-sm font-semibold text-foreground hover:text-primary">
              {building.name}
            </Link>
            <p className="mt-0.5 truncate font-mono text-[10px] text-muted-foreground">{building.reference}</p>
          </div>
          <span className="shrink-0 rounded-md border border-border bg-muted px-2 py-1 text-[10px] font-medium text-muted-foreground">{titleCase(building.category)}</span>
        </div>
        <p className="mt-3 line-clamp-2 min-h-10 text-xs leading-5 text-muted-foreground">
          {[building.houseNumber, building.streetAddress, building.city, building.state].filter(Boolean).join(', ') || 'Address not set'}
        </p>
        <div className="mt-3 grid grid-cols-3 divide-x divide-border rounded-lg border border-border">
          <div className="px-2 py-2.5">
            <p className="font-mono text-sm font-semibold text-foreground">{total}</p>
            <p className="text-[10px] text-muted-foreground">{copyText('common.units')}</p>
          </div>
          <div className="px-2 py-2.5">
            <p className="font-mono text-sm font-semibold text-foreground">{building.floors}</p>
            <p className="text-[10px] text-muted-foreground">{copyText('operations.floors')}</p>
          </div>
          <div className="px-2 py-2.5">
            <p className="font-mono text-sm font-semibold text-foreground">{rate}%</p>
            <p className="text-[10px] text-muted-foreground">{copyText('common.occupied')}</p>
          </div>
        </div>
        <div className="mt-3 flex items-center justify-between gap-3">
          <p className="truncate text-xs text-muted-foreground">{building.estate?.title || 'Standalone'}</p>
          <Link href={`/dashboard/estate-manager/portfolio/buildings/${building.id}`} className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
            {copyText('common.open')} <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </article>
  );
}

function BuildingsTable({
  buildings,
  onAction,
}: {
  buildings: BuildingRecord[];
  onAction: (building: BuildingRecord, action: 'archive' | 'delete') => void;
}) {
  const copyText = useTranslations();

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="overflow-x-auto">
        <table className="em-table w-full text-left text-sm">
          <thead className="border-b border-border bg-muted/50 text-[11px] text-muted-foreground">
            <tr>
              <th className="px-4 py-3 font-semibold">{copyText('workspace.building')}</th>
              <th className="px-4 py-3 font-semibold">Estate & address</th>
              <th className="px-4 py-3 font-semibold">Configuration</th>
              <th className="px-4 py-3 font-semibold">{copyText('operations.inventory')}</th>
              <th className="px-4 py-3 font-semibold">{copyText('common.occupancy')}</th>
              <th className="px-4 py-3 font-semibold">{copyText('common.status')}</th>
              <th className="px-4 py-3 text-right font-semibold">{copyText('common.actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {buildings.map((building) => {
              const total = building.units?.length || 0;
              const occupied = building.units?.filter((unit) => unit.occupancy === 'OCCUPIED').length || 0;
              const vacant = building.units?.filter((unit) => unit.occupancy === 'VACANT').length || 0;
              const rate = total ? Math.round((occupied / total) * 100) : 0;
              return (
                <tr key={building.id} className="hover:bg-muted/30">
                  <td className="px-4 py-3">
                    <div className="em-asset"><Building2 size={18} aria-hidden /><div>
                    <Link href={`/dashboard/estate-manager/portfolio/buildings/${building.id}`} className="font-semibold text-foreground hover:text-primary">{building.name}</Link>
                    <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">{building.reference}</p>
                    </div></div>
                  </td>
                  <td data-label="Estate & address" className="max-w-[260px] px-4 py-3">
                    <p className="truncate text-xs font-medium text-foreground">{building.estate?.title || 'Standalone'}</p>
                    <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{[building.streetAddress, building.city].filter(Boolean).join(', ') || 'Address not set'}</p>
                  </td>
                  <td data-label="Configuration" className="px-4 py-3 text-xs text-muted-foreground">
                    {titleCase(building.category)}<br />{building.floors} floors · {building.blocks} block{building.blocks === 1 ? '' : 's'}
                  </td>
                  <td data-label="Inventory" className="px-4 py-3">
                    <p className="font-mono text-xs text-foreground">{total} total</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{occupied} occupied · {vacant} vacant</p>
                  </td>
                  <td data-label="Occupancy" className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary" style={{ width: `${rate}%` }} /></div>
                      <span className="font-mono text-xs text-foreground">{rate}%</span>
                    </div>
                  </td>
                  <td data-label="Status" className="px-4 py-3"><StatusPill value={building.operationalStatus} /><p className="mt-1 text-[11px] text-muted-foreground">{copyText('workspace.added')} {formatDate(building.createdAt)}</p></td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end">
                      <BuildingActions building={building} onAction={onAction} />
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
