'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Archive,
  Bath,
  BedDouble,
  ChevronLeft,
  ChevronRight,
  DoorOpen,
  FileText,
  MoreHorizontal,
  Plus,
  SlidersHorizontal,
  Search,
  UserPlus,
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
import { AlertDialog, AlertDialogContent, AlertDialogTitle, AlertDialogDescription, AlertDialogCancel } from '@/components/ui/alert-dialog';
import type { BuildingListResponse, BuildingRecord, EstateOption, UnitRecord, UnitsResponse } from './types';
import {
  EmptyState,
  ErrorPanel,
  LoadingPanel,
  StatusPill,
  fieldClass,
  formatNaira,
  labelClass,
  primaryButtonClass,
  secondaryButtonClass,
  titleCase,
} from './primitives';

const PAGE_SIZE = 24;
const UNIT_TYPES = ['apartment', 'house', 'duplex', 'office', 'shop', 'warehouse', 'land'];

export function UnitsWorkspace({
  orgId,
  estates,
  initialOccupancy,
  initialBuildingId,
  composerRequest,
}: {
  orgId: string;
  estates: EstateOption[];
  initialOccupancy?: string;
  initialBuildingId?: string;
  composerRequest: number;
}) {
  const copyText = useTranslations();

  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [estateId, setEstateId] = useState('');
  const [buildingId, setBuildingId] = useState(initialBuildingId || '');
  const [type, setType] = useState('');
  const [floor, setFloor] = useState('');
  const [occupancy, setOccupancy] = useState(initialOccupancy === 'maintenance' ? '' : initialOccupancy || '');
  const [maintenance, setMaintenance] = useState(initialOccupancy === 'maintenance' ? 'under_maintenance' : '');
  const [sort, setSort] = useState('+unitNumber');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<UnitsResponse | null>(null);
  const [buildings, setBuildings] = useState<BuildingRecord[]>([]);
  const [buildingError, setBuildingError] = useState('');
  const [availabilityError, setAvailabilityError] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [generation, setGeneration] = useState(false);
  const [unitCount, setUnitCount] = useState('1');
  const [startNumber, setStartNumber] = useState('1');
  const [createError, setCreateError] = useState<string | null>(null);
  const createDialogRef = useRef<HTMLDialogElement>(null);
  const handledComposerRequest = useRef(0);
  const [draft, setDraft] = useState({
    buildingId: '',
    unitNumber: '',
    floor: '',
    type: 'apartment',
    unitCategory: 'apartment',
    bedrooms: '1',
    bathrooms: '1',
    sizeSqm: '',
    rent: '',
    cautionDeposit: '',
    serviceCharge: '',
    availability: 'available',
  });

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    let cancelled = false;
    async function loadBuildings() {
      setBuildingError('');
      try {
        const results: BuildingRecord[] = [];
        let page = 1; let pages = 1;
        do {
          const response = await fetch(`/api/orgs/${orgId}/buildings?limit=100&sort=%2Bname&page=${page}`, { cache: 'no-store' });
          if (!response.ok) throw new Error('Could not load building choices.');
          const data: BuildingListResponse = await response.json();
          results.push(...data.data); pages = data.pagination.totalPages; page++;
        } while (page <= pages && !cancelled);
        if (!cancelled) setBuildings(results);
      } catch (error) { if (!cancelled) { setBuildings([]); setBuildingError(error instanceof Error ? error.message : 'Could not load building choices.'); } }
    }
    void loadBuildings();
    return () => { cancelled = true; };
  }, [orgId]);

  const openComposer = useCallback(() => {
    setCreateError(null);
    setDraft((current) => ({
      ...current,
      buildingId: buildingId || buildings[0]?.id || '',
    }));
    setComposerOpen(true);
    requestAnimationFrame(() => createDialogRef.current?.showModal());
  }, [buildingId, buildings]);

  useEffect(() => {
    if (composerRequest > handledComposerRequest.current) {
      handledComposerRequest.current = composerRequest;
      openComposer();
    }
  }, [composerRequest, openComposer]);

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
      if (buildingId) params.set('buildingId', buildingId);
      if (estateId) params.set('estateListingId', estateId);
      if (type) params.set('type', type);
      if (floor) params.set('floor', floor);
      if (occupancy) {
        if (occupancy === 'reserved') params.set('availability', 'reserved');
        else if (occupancy === 'available') params.set('availability', 'available');
        else params.set('occupancy', occupancy);
      }
      if (maintenance) params.set('maintenance', maintenance);

      const response = await fetch(`/api/orgs/${orgId}/units?${params}`, { cache: 'no-store' });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || copyText('workflow.unitsFailed'));
      setData(payload);
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setLoading(false);
    }
  }, [orgId, page, sort, debouncedQuery, buildingId, type, floor, occupancy, maintenance, estateId]);

  useEffect(() => {
    load();
  }, [load]);

  async function createUnit(event: React.FormEvent) {
    event.preventDefault();
    if (!draft.buildingId) {
      setCreateError('Choose a building for this unit.');
      return;
    }
    const count = generation ? Number(unitCount) : 1;
    const start = Number(startNumber);
    if (generation && (!Number.isInteger(count) || count < 1 || count > 100 || !Number.isInteger(start) || start < 0 || start + count > 100000)) { setCreateError('Choose a valid start number and between 1 and 100 units.'); return; }
    setCreating(true);
    setCreateError(null);
    try {
      const response = await fetch(`/api/orgs/${orgId}/buildings/${draft.buildingId}/units`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          units: Array.from({ length: count }, (_, index) => ({
            unitNumber: generation ? `${draft.unitNumber}${start + index}` : draft.unitNumber,
            floor: draft.floor ? Number(draft.floor) : undefined,
            type: draft.type,
            unitCategory: draft.unitCategory,
            bedrooms: Number(draft.bedrooms),
            bathrooms: Number(draft.bathrooms),
            sizeSqm: draft.sizeSqm ? Number(draft.sizeSqm) : undefined,
            rent: Number(draft.rent || 0),
            cautionDeposit: draft.cautionDeposit ? Number(draft.cautionDeposit) : undefined,
            serviceCharge: draft.serviceCharge ? Number(draft.serviceCharge) : undefined,
            availability: draft.availability,
          })),
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Could not add this unit.');
      createDialogRef.current?.close();
      window.dispatchEvent(new Event('estate-portfolio-changed'));
      setComposerOpen(false);
      setDraft((current) => ({ ...current, unitNumber: '', rent: '', cautionDeposit: '', serviceCharge: '', sizeSqm: '' }));
      await load();
    } catch (reason) {
      setCreateError((reason as Error).message);
    } finally {
      setCreating(false);
    }
  }

  async function updateAvailability(unit: UnitRecord, value: string) {
    setAvailabilityError('');
    try {
      const response = await fetch(`/api/orgs/${orgId}/units/${unit.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: value === 'maintenance' ? 'MAINTENANCE' : value === 'unavailable' ? 'UNAVAILABLE' : 'AVAILABLE',
          occupancyState: value === 'maintenance' ? 'under_maintenance' : value === 'unavailable' ? 'out_of_service' : value === 'reserved' ? 'reserved' : 'vacant',
        }),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.error || 'Could not update availability.');
      }
      window.dispatchEvent(new Event('estate-portfolio-changed'));
      await load();
    } catch (reason) {
      setAvailabilityError((reason as Error).message);
    }
  }

  const units = data?.data || [];
  const pagination = data?.pagination || { page: 1, limit: PAGE_SIZE, total: 0, totalPages: 1 };
  const [filtersOpen, setFiltersOpen] = useState(Boolean(initialOccupancy || initialBuildingId));
  const activeFilters = Boolean(debouncedQuery || estateId || buildingId || type || floor || occupancy || maintenance);

  return (
    <div className="space-y-4">
      {availabilityError && <p role="alert" className="rounded-lg border border-red-500/25 bg-red-500/5 p-3 text-sm text-red-700">{availabilityError}</p>}
      <div className="em-filters">
        <div className="em-tools">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Search units</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search units, buildings or residents" className={cn(fieldClass, 'pl-9')} />
          </label>
          <button type="button" aria-expanded={filtersOpen} aria-controls="inventory-filters" className={secondaryButtonClass} onClick={() => setFiltersOpen(!filtersOpen)}>
            <SlidersHorizontal size={15} /> {copyText('common.filters')}
          </button>
          <select aria-label="Sort units" value={sort} onChange={(event) => { setSort(event.target.value); setPage(1); }} className={cn(fieldClass, 'w-40')}>
            <option value="+unitNumber">Unit number</option>
            <option value="+buildingName">Building A–Z</option>
            <option value="-rent">Rent high–low</option>
            <option value="+floor">Floor low–high</option>
            <option value="-createdAt">{copyText('common.newestFirst')}</option>
          </select>
        </div>
        <div id="inventory-filters" hidden={!filtersOpen}>
            <select aria-label="Filter by estate" value={estateId} onChange={(event) => { setEstateId(event.target.value); setBuildingId(''); setPage(1); }} className={cn(fieldClass, 'min-w-0 xl:w-40')}>
              <option value="">All estates</option>
              {estates.map((estate) => <option key={estate.id} value={estate.id}>{estate.title}</option>)}
            </select>
            <select aria-label="Filter by building" value={buildingId} onChange={(event) => { setBuildingId(event.target.value); setPage(1); }} className={cn(fieldClass, 'min-w-0 xl:w-44')}>
              <option value="">All buildings</option>
              {buildings
                .filter((building) => !estateId || building.estateListingId === estateId)
                .map((building) => <option key={building.id} value={building.id}>{building.name}</option>)}
            </select>
            <select aria-label="Filter by unit type" value={type} onChange={(event) => { setType(event.target.value); setPage(1); }} className={cn(fieldClass, 'min-w-0 xl:w-36')}>
              <option value="">{copyText('common.allTypes')}</option>
              {UNIT_TYPES.map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}
            </select>
            <select aria-label="Filter by floor" value={floor} onChange={(event) => { setFloor(event.target.value); setPage(1); }} className={cn(fieldClass, 'min-w-0 xl:w-32')}>
              <option value="">All floors</option>
              <option value="0">{copyText('workflow.floor')}</option>
              {Array.from({ length: 10 }).map((_, index) => <option key={index + 1} value={index + 1}>{copyText('common.floor')} {index + 1}</option>)}
            </select>
            <select aria-label="Filter by occupancy" value={occupancy} onChange={(event) => { setOccupancy(event.target.value); setPage(1); }} className={cn(fieldClass, 'min-w-0 xl:w-36')}>
              <option value="">All occupancy</option>
              <option value="OCCUPIED">{copyText('common.occupied')}</option>
              <option value="VACANT">{copyText('common.vacant')}</option>
              <option value="reserved">{copyText('workflow.reserved')}</option>
              <option value="available">{copyText('common.available')}</option>
            </select>
            <select aria-label="Filter by maintenance status" value={maintenance} onChange={(event) => { setMaintenance(event.target.value); setPage(1); }} className={cn(fieldClass, 'min-w-0 xl:w-40')}>
              <option value="">All maintenance</option>
              <option value="clear">{copyText('common.clear')}</option>
              <option value="under_maintenance">{copyText('workflow.ongoing')}</option>
            </select>
        </div>
        {activeFilters && <div className="mt-3">
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                <span>{pagination.total} matching records</span>
                <button type="button" onClick={() => { setQuery(''); setEstateId(''); setBuildingId(''); setType(''); setFloor(''); setOccupancy(''); setMaintenance(''); setPage(1); }} className="inline-flex items-center gap-1 font-semibold text-primary hover:underline">
                  <X className="h-3 w-3" /> {copyText('common.clearFilters')}
                </button>
          </div>
        </div>}
      </div>

      {loading ? (
        <LoadingPanel rows={7} />
      ) : error ? (
        <ErrorPanel message={error} onRetry={load} />
      ) : units.length === 0 ? (
        <EmptyState
          icon={DoorOpen}
          title="No units have been registered."
          description="Add units individually, generate them automatically from the building wizard, or import existing units from a spreadsheet."
          action={
            <>
              <button type="button" onClick={openComposer} disabled={buildings.length === 0} className={primaryButtonClass}>
                <Plus className="h-4 w-4" /> {copyText('common.addUnit')}
              </button>
              <Link href="/dashboard/estate-manager/bulk-import" className={secondaryButtonClass}>Import units</Link>
            </>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="overflow-x-auto">
            <table className="em-table w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/50 text-[11px] text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-semibold">{copyText('common.unit')}</th>
                  <th className="px-4 py-3 font-semibold">Building & estate</th>
                  <th className="px-4 py-3 font-semibold">Layout</th>
                  <th className="px-4 py-3 text-right font-semibold">{copyText('navigation.rent')}</th>
                  <th className="px-4 py-3 font-semibold">{copyText('common.occupancy')}</th>
                  <th className="px-4 py-3 font-semibold">Resident</th>
                  <th className="px-4 py-3 font-semibold">{copyText('navigation.availability')}</th>
                  <th className="px-4 py-3 text-right font-semibold">{copyText('common.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {units.map((unit) => {
                  const maintenanceActive = unit.status === 'MAINTENANCE' || unit.occupancyState === 'under_maintenance';
                  return (
                    <tr key={unit.id} className="hover:bg-muted/30">
                      <td className="px-4 py-3">
                        <Link href={`/dashboard/estate-manager/units/${unit.id}`} className="font-semibold text-foreground hover:text-primary">{unit.unitNumber}</Link>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">{unit.floor === null || unit.floor === undefined ? 'Floor not set' : unit.floor === 0 ? copyText('workflow.floor') : `Floor ${unit.floor}`}</p>
                      </td>
                      <td data-label="Building & estate" className="max-w-[220px] px-4 py-3">
                        <p className="truncate text-xs font-medium text-foreground">{unit.building?.name || unit.buildingName || 'Unassigned building'}</p>
                        <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{unit.listing?.title || unit.building?.reference || 'No parent estate'}</p>
                      </td>
                      <td data-label="Layout" className="px-4 py-3">
                        <span className="rounded-md border border-border bg-muted px-2 py-1 text-[10px] font-medium text-muted-foreground">{titleCase(unit.unitCategory || unit.type)}</span>
                        <div className="mt-1 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1"><BedDouble className="h-3.5 w-3.5" /> {unit.bedrooms}</span>
                        <span className="mx-1.5 text-border">·</span>
                        <span className="inline-flex items-center gap-1"><Bath className="h-3.5 w-3.5" /> {unit.bathrooms}</span>
                        {unit.sizeSqm && <><span className="mx-1.5 text-border">·</span>{Number(unit.sizeSqm)} m²</>}</div>
                      </td>
                      <td data-label="Rent" className="px-4 py-3 text-right font-semibold text-foreground">{formatNaira(unit.rent)}</td>
                      <td data-label="Occupancy" className="px-4 py-3"><StatusPill value={unit.occupancyState || unit.occupancy} /></td>
                      <td data-label="Resident" className="max-w-[160px] px-4 py-3">
                        {unit.currentTenant ? (
                          <><p className="truncate text-xs font-medium text-foreground">{unit.currentTenant.fullName || unit.currentTenant.email}</p><p className="mt-0.5 truncate text-[10px] text-muted-foreground">{unit.currentTenant.email}</p></>
                        ) : <span className="text-xs text-muted-foreground">{copyText('common.unassigned')}</span>}
                      </td>
                      <td data-label="Availability" className="px-4 py-3">
                        <select
                          aria-label={`Availability for unit ${unit.unitNumber}`}
                          value={unit.occupancyState === 'reserved' ? 'reserved' : unit.occupancyState === 'under_maintenance' ? 'maintenance' : unit.occupancyState === 'out_of_service' ? 'unavailable' : 'available'}
                          onChange={(event) => updateAvailability(unit, event.target.value)}
                          className="min-h-8 rounded-lg border border-border bg-background px-2 text-[11px] text-foreground"
                        >
                          <option value="available">{copyText('common.available')}</option>
                          <option value="reserved">{copyText('workflow.reserved')}</option>
                          <option value="maintenance">{copyText('navigation.maintenance')}</option>
                          <option value="unavailable">{copyText('common.unavailable')}</option>
                        </select>
                        <div className="mt-1 text-[11px] text-muted-foreground">Maintenance · {maintenanceActive
                          ? <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300"><Wrench className="h-3.5 w-3.5" /> {copyText('common.active')}</span>
                          : <span className="text-xs text-muted-foreground">{copyText('common.clear')}</span>}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end">
                          <UnitActions orgId={orgId} unit={unit} onChanged={load} />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!loading && !error && pagination.totalPages > 1 && (
        <div className="flex flex-col items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 sm:flex-row">
          <p className="text-xs text-muted-foreground">{copyText('common.showing')} {(pagination.page - 1) * pagination.limit + 1}–{Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total}</p>
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={page <= 1} className={secondaryButtonClass}><ChevronLeft className="h-4 w-4" /> {copyText('common.previous')}</button>
            <span className="px-2 font-mono text-xs text-muted-foreground">{pagination.page} / {pagination.totalPages}</span>
            <button type="button" onClick={() => setPage((value) => Math.min(pagination.totalPages, value + 1))} disabled={page >= pagination.totalPages} className={secondaryButtonClass}>{copyText('common.next')} <ChevronRight className="h-4 w-4" /></button>
          </div>
        </div>
      )}

      <dialog ref={createDialogRef} onClose={() => setComposerOpen(false)} className="m-auto w-[min(94vw,620px)] rounded-xl border border-border bg-card p-0 text-foreground shadow-xl backdrop:bg-black/45">
        {composerOpen && (
          <form onSubmit={createUnit}>
            <div className="flex items-start justify-between border-b border-border px-5 py-4">
              <div>
                <h2 className="text-base font-semibold">{generation ? 'Generate units' : 'Add a unit'}</h2>
                <p className="mt-0.5 text-xs text-muted-foreground">Registering a unit does not assign a resident or create an agreement.</p>
              </div>
              <button type="button" onClick={() => createDialogRef.current?.close()} className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted" aria-label={copyText('common.close')}><X className="h-4 w-4" /></button>
            </div>
            <div className="grid max-h-[70vh] gap-4 overflow-y-auto p-5 sm:grid-cols-2">
              <label className="sm:col-span-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={generation} onChange={(event) => setGeneration(event.target.checked)} /> Generate a numbered series</label>
              {buildingError && <p role="alert" className="sm:col-span-2 text-sm text-red-700">{buildingError}</p>}
              <label className="sm:col-span-2"><span className={labelClass}>{copyText('workspace.building')}</span><select required value={draft.buildingId} onChange={(event) => setDraft({ ...draft, buildingId: event.target.value })} className={fieldClass}><option value="">Choose a building</option>{buildings.map((building) => <option key={building.id} value={building.id}>{building.name} · {building.reference}</option>)}</select></label>
              <label><span className={labelClass}>{generation ? 'Unit prefix' : 'Unit number'}</span><input required value={draft.unitNumber} onChange={(event) => setDraft({ ...draft, unitNumber: event.target.value })} placeholder="A-101" className={fieldClass} /></label>
              {generation && <><label><span className={labelClass}>Starting number</span><input type="number" min="0" required value={startNumber} onChange={(event) => setStartNumber(event.target.value)} className={fieldClass} /></label><label><span className={labelClass}>Number of units</span><input type="number" min="1" max="100" required value={unitCount} onChange={(event) => setUnitCount(event.target.value)} className={fieldClass} /></label><p className="sm:col-span-2 text-xs text-muted-foreground">Preview: {draft.unitNumber}{startNumber} to {draft.unitNumber}{Number(startNumber) + Number(unitCount) - 1}. Existing unit numbers are checked before saving.</p></>}
              <label><span className={labelClass}>{copyText('common.floor')}</span><input type="number" min="-10" max="200" value={draft.floor} onChange={(event) => setDraft({ ...draft, floor: event.target.value })} className={fieldClass} /></label>
              <label><span className={labelClass}>Unit type</span><select value={draft.type} onChange={(event) => setDraft({ ...draft, type: event.target.value, unitCategory: event.target.value })} className={fieldClass}>{UNIT_TYPES.map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}</select></label>
              <label><span className={labelClass}>Unit category</span><input list="space-categories" value={draft.unitCategory} onChange={(event) => setDraft({ ...draft, unitCategory: event.target.value })} className={fieldClass} /><datalist id="space-categories">{['apartment', 'flat', 'self-contained', 'shop', 'office', 'room', 'shortlet'].map((category) => <option key={category} value={category} />)}</datalist></label>
              <label><span className={labelClass}>{copyText('common.bedrooms')}</span><input required type="number" min="0" max="50" value={draft.bedrooms} onChange={(event) => setDraft({ ...draft, bedrooms: event.target.value })} className={fieldClass} /></label>
              <label><span className={labelClass}>{copyText('common.bathrooms')}</span><input required type="number" min="0" max="50" value={draft.bathrooms} onChange={(event) => setDraft({ ...draft, bathrooms: event.target.value })} className={fieldClass} /></label>
              <label><span className={labelClass}>{copyText('discovery.sizeM')}</span><input type="number" min="1" value={draft.sizeSqm} onChange={(event) => setDraft({ ...draft, sizeSqm: event.target.value })} className={fieldClass} /></label>
              <label><span className={labelClass}>{copyText('navigation.availability')}</span><select value={draft.availability} onChange={(event) => setDraft({ ...draft, availability: event.target.value })} className={fieldClass}><option value="available">{copyText('common.available')}</option><option value="reserved">{copyText('workflow.reserved')}</option><option value="maintenance">{copyText('workflow.ongoing')}</option><option value="unavailable">{copyText('common.unavailable')}</option></select></label>
              <label><span className={labelClass}>Annual rent (₦)</span><input required type="number" min="0" step="1000" value={draft.rent} onChange={(event) => setDraft({ ...draft, rent: event.target.value })} className={fieldClass} /></label>
              <label><span className={labelClass}>Caution deposit (₦)</span><input type="number" min="0" step="1000" value={draft.cautionDeposit} onChange={(event) => setDraft({ ...draft, cautionDeposit: event.target.value })} className={fieldClass} /></label>
              <label><span className={labelClass}>Service charge (₦)</span><input type="number" min="0" step="1000" value={draft.serviceCharge} onChange={(event) => setDraft({ ...draft, serviceCharge: event.target.value })} className={fieldClass} /></label>
              {createError && <p role="alert" className="sm:col-span-2 rounded-lg border border-red-500/20 bg-red-500/5 p-3 text-sm text-red-700 dark:text-red-300">{createError}</p>}
            </div>
            <div className="flex justify-end gap-2 border-t border-border px-5 py-4">
              <button type="button" onClick={() => createDialogRef.current?.close()} disabled={creating} className={secondaryButtonClass}>{copyText('common.cancel')}</button>
              <button type="submit" disabled={creating} className={primaryButtonClass}>{creating ? 'Adding units…' : generation ? 'Generate units' : copyText('common.addUnit')}</button>
            </div>
          </form>
        )}
      </dialog>
    </div>
  );
}

function UnitActions({ orgId, unit, onChanged }: { orgId: string; unit: UnitRecord; onChanged: () => Promise<void> }) {
  const copyText = useTranslations();

  const href = `/dashboard/estate-manager/units/${unit.id}`;
  const [confirming, setConfirming] = useState(false);
  const [archiveError, setArchiveError] = useState('');
  const [archiving, setArchiving] = useState(false);
  async function archive() {
    setArchiving(true); setArchiveError('');
    try {
    const response = await fetch(`/api/orgs/${orgId}/units/${unit.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'archive' }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || copyText('workflow.archiveFailed'));
    setConfirming(false); window.dispatchEvent(new Event('estate-portfolio-changed')); await onChanged();
    } catch (error) { setArchiveError(error instanceof Error ? error.message : copyText('workflow.archiveFailed')); } finally { setArchiving(false); }
  }
  return (
    <>
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" aria-label={`Actions for unit ${unit.unitNumber}`} className="grid h-9 w-9 place-items-center rounded-lg border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"><MoreHorizontal className="h-4 w-4" /></button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem asChild><Link href={href}>View unit details</Link></DropdownMenuItem>
        <DropdownMenuItem asChild><Link href={`${href}?edit=1`}>{copyText('workflow.editUnit')}</Link></DropdownMenuItem>
        <DropdownMenuItem asChild><Link href={`/dashboard/estate-manager/move-in?unitId=${unit.id}`}><UserPlus className="mr-2 h-3.5 w-3.5" /> Assign resident</Link></DropdownMenuItem>
        <DropdownMenuItem asChild><Link href={`/dashboard/estate-manager/agreements?unitId=${unit.id}`}>Tenancy records</Link></DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => { setArchiveError(''); setConfirming(true); }}><Archive className="mr-2 h-3.5 w-3.5" /> {copyText('workspace.archiveUnit')}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
    <AlertDialog open={confirming} onOpenChange={(open) => { if (!open && !archiving) setConfirming(false); }}><AlertDialogContent><AlertDialogTitle>{copyText('workspace.archiveUnit')} {unit.unitNumber}?</AlertDialogTitle><AlertDialogDescription>The unit becomes unavailable and its tenancy and payment history remain intact.</AlertDialogDescription>{archiveError && <p role="alert" className="text-sm text-red-700">{archiveError}</p>}<div className="mt-4 flex justify-end gap-2"><AlertDialogCancel disabled={archiving}>{copyText('common.cancel')}</AlertDialogCancel><button type="button" onClick={() => void archive()} disabled={archiving} className={primaryButtonClass}>{archiving ? 'Archiving...' : copyText('workspace.archiveUnit')}</button></div></AlertDialogContent></AlertDialog>
    </>
  );
}
