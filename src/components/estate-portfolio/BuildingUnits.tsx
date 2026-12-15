'use client';

import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowDownToLine, ArrowRight, ChevronLeft, ChevronRight, DoorOpen, MoreHorizontal, Plus, Search } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { compareUnitNumbers, isUnitUnderMaintenance, unitListingStatus } from '@/lib/building-workspace';
import { EmptyState, StatusPill, fieldClass, formatNaira, primaryButtonClass, secondaryButtonClass, titleCase } from './primitives';
import type { UnitRecord } from './types';

export const unitHref = (unit: UnitRecord) => `/dashboard/estate-manager/units/${unit.id}`;
export const addUnitHref = (buildingId: string) => `/dashboard/estate-manager/portfolio?tab=units&buildingId=${encodeURIComponent(buildingId)}&addUnit=1`;

export function BuildingUnits({ units, buildingId, canManage, initialFilter = '', preview = false, onViewAll }: {
  units: UnitRecord[]; buildingId: string; canManage: boolean; initialFilter?: string; preview?: boolean; onViewAll?: () => void;
}) {
  const copyText = useTranslations();

  const [query, setQuery] = useState('');
  const [occupancy, setOccupancy] = useState(initialFilter === 'maintenance' ? '' : initialFilter);
  const [maintenance, setMaintenance] = useState(initialFilter === 'maintenance');
  const [type, setType] = useState('');
  const [floor, setFloor] = useState('');
  const [listing, setListing] = useState('');
  const [sort, setSort] = useState('reference');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const results = useMemo(() => units.filter((unit) =>
    unit.unitNumber.toLowerCase().includes(query.trim().toLowerCase()) &&
    (!occupancy || unit.occupancy === occupancy) && (!maintenance || isUnitUnderMaintenance(unit)) &&
    (!type || (unit.unitCategory || unit.type) === type) && (!floor || String(unit.floor) === floor) &&
    (!listing || unitListingStatus(unit) === listing)
  ).sort((a, b) => {
    const fallback = compareUnitNumbers(a.unitNumber, b.unitNumber);
    if (sort === 'reference-desc') return -fallback;
    if (sort === 'rent') return Number(a.rent) - Number(b.rent) || fallback;
    if (sort === 'rent-desc') return Number(b.rent) - Number(a.rent) || fallback;
    if (sort === 'floor') return (a.floor ?? Infinity) - (b.floor ?? Infinity) || fallback;
    return fallback;
  }), [units, query, occupancy, maintenance, type, floor, listing, sort]);
  const pages = Math.max(1, Math.ceil(results.length / pageSize));
  const currentPage = Math.min(page, pages);
  const rows = preview ? results.slice(0, 5) : results.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const filtered = Boolean(query || occupancy || maintenance || type || floor || listing);
  const reset = () => { setQuery(''); setOccupancy(''); setMaintenance(false); setType(''); setFloor(''); setListing(''); setPage(1); setSelected(new Set()); };
  const change = (setter: (value: string) => void, value: string) => { setter(value); setPage(1); setSelected(new Set()); };
  const toggle = (id: string) => setSelected((previous) => { const next = new Set(previous); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const allSelected = rows.length > 0 && rows.every((unit) => selected.has(unit.id));
  function exportSelection() {
    const escape = (value: unknown) => `"${String(value ?? '').replace(/^[=+@-]/, "'$&").replace(/"/g, '""')}"`;
    const csv = [['Unit reference', 'Type', 'Bedrooms', 'Bathrooms', 'Floor', 'Rent (NGN)', 'Rent period', 'Occupancy', 'Listing status'],
      ...units.filter((u) => selected.has(u.id)).map((u) => [u.unitNumber, u.unitCategory || u.type, u.bedrooms, u.bathrooms, u.floor, u.rent, u.pricePeriod, u.occupancy, unitListingStatus(u)])]
      .map((row) => row.map(escape).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = 'building-unit-inventory.csv'; link.click(); URL.revokeObjectURL(url);
  }
  return <section className="min-w-0 overflow-hidden rounded-card border border-border bg-card" aria-label={copyText('workflow.inventory')}>
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
      <div><h2 className="text-base font-semibold">{preview ? copyText('workflow.inventory') : copyText('sections.unitsAndSpaces')} <span className="ml-1 text-sm font-normal text-muted-foreground">{units.length}</span></h2><p className="mt-1 text-sm text-muted-foreground">{preview ? 'A snapshot of the spaces in this building.' : 'Occupancy, asking rents and marketplace availability.'}</p></div>
      {preview ? <button className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-primary hover:underline" onClick={onViewAll}>View all units <ArrowRight className="h-4 w-4" /></button> : canManage && <Link className={primaryButtonClass} href={addUnitHref(buildingId)}><Plus className="h-4 w-4" /> {copyText('common.addUnit')}</Link>}
    </div>
    {!preview && <div className="space-y-3 border-b border-border p-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <label className="relative min-w-0 flex-1"><span className="sr-only">Search unit reference</span><Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><input className={`${fieldClass} pl-9`} placeholder="Search unit reference…" value={query} onChange={(e) => change(setQuery, e.target.value)} /></label>
        <select aria-label="Sort units" className={`${fieldClass} sm:w-52`} value={sort} onChange={(e) => change(setSort, e.target.value)}><option value="reference">Unit number · ascending</option><option value="reference-desc">Unit number · descending</option><option value="floor">Floor · ascending</option><option value="rent">Rent · low to high</option><option value="rent-desc">Rent · high to low</option></select>
      </div>
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        <select aria-label="Occupancy filter" className={fieldClass} value={occupancy} onChange={(e) => change(setOccupancy, e.target.value)}><option value="">All occupancy</option>{['OCCUPIED', 'VACANT', 'NOTICE_GIVEN'].map((v) => <option key={v} value={v}>{titleCase(v)}</option>)}</select>
        <select aria-label="Unit type filter" className={fieldClass} value={type} onChange={(e) => change(setType, e.target.value)}><option value="">All unit types</option>{[...new Set(units.map((u) => u.unitCategory || u.type))].sort().map((v) => <option key={v} value={v}>{titleCase(v)}</option>)}</select>
        <select aria-label="Floor filter" className={fieldClass} value={floor} onChange={(e) => change(setFloor, e.target.value)}><option value="">All floors</option>{[...new Set(units.flatMap((u) => u.floor == null ? [] : [u.floor]))].sort((a, b) => a - b).map((v) => <option key={v} value={v}>{v === 0 ? copyText('workflow.floor') : `Floor ${v}`}</option>)}</select>
        <select aria-label="Listing status filter" className={fieldClass} value={listing} onChange={(e) => change(setListing, e.target.value)}><option value="">All listing statuses</option>{[...new Set(units.map(unitListingStatus))].sort().map((v) => <option key={v} value={v}>{titleCase(v)}</option>)}</select>
      </div>
      <div className="flex flex-wrap items-center gap-4 text-sm"><label className="flex min-h-8 items-center gap-2"><input type="checkbox" className="h-4 w-4 accent-emerald-700" checked={maintenance} onChange={(e) => { setMaintenance(e.target.checked); setPage(1); setSelected(new Set()); }} /> Units under maintenance</label>{filtered && <button className="min-h-8 font-semibold text-primary hover:underline" onClick={reset}>{copyText('common.clearFilters')}</button>}
        {selected.size > 0 && <button onClick={exportSelection} className={`${secondaryButtonClass} sm:ml-auto`}><ArrowDownToLine className="h-4 w-4" /> {copyText('common.export')} {selected.size} selected</button>}
      </div>
    </div>}
    {!rows.length ? <div className="p-5"><EmptyState compact icon={DoorOpen} title={filtered ? 'No units match these filters' : 'This building is ready for its first unit'} description={filtered ? 'Try another reference or clear the filters to see the full inventory.' : 'Register a unit to start managing its tenancy, rent and availability.'} action={filtered ? <button className={secondaryButtonClass} onClick={reset}>{copyText('common.clearFilters')}</button> : canManage ? <Link href={addUnitHref(buildingId)} className={primaryButtonClass}>{copyText('common.addUnit')}</Link> : undefined} /></div> : <>
      <div className="hidden overflow-x-auto md:block" tabIndex={0} role="region" aria-label="Scrollable unit inventory">
        <table className="w-full text-left text-sm"><caption className="sr-only">Units in this building, ordered by numeric unit reference</caption><thead className="bg-muted/40 text-xs text-muted-foreground"><tr>
          {!preview && <th className="px-4 py-3"><input type="checkbox" aria-label="Select all units on this page" checked={allSelected} onChange={() => setSelected((prev) => { const next = new Set(prev); rows.forEach((u) => allSelected ? next.delete(u.id) : next.add(u.id)); return next; })} className="h-4 w-4 accent-emerald-700" /></th>}
          {(preview ? ['Unit reference', 'Type', 'Occupancy', 'Rent', ''] : ['Unit reference', 'Unit type', 'Beds / Baths', 'Floor', 'Rent amount', 'Period', 'Occupancy', 'Listing status', 'Actions']).map((label, i) => <th key={label || i} scope="col" className="whitespace-nowrap px-4 py-3 font-medium">{label}</th>)}
        </tr></thead><tbody className="divide-y divide-border">{rows.map((unit) => <tr key={unit.id} className="hover:bg-muted/30">
          {!preview && <td className="px-4 py-3"><input aria-label={`Select ${unit.unitNumber}`} type="checkbox" checked={selected.has(unit.id)} onChange={() => toggle(unit.id)} className="h-4 w-4 accent-emerald-700" /></td>}
          <th scope="row" className="px-4 py-4"><Link href={unitHref(unit)} className="whitespace-nowrap font-semibold text-foreground hover:text-primary hover:underline">{unit.unitNumber}</Link>{isUnitUnderMaintenance(unit) && <span className="mt-1 block whitespace-nowrap text-xs font-normal text-amber-800 dark:text-amber-300">{copyText('workflow.ongoing')}</span>}</th>
          <td className="whitespace-nowrap px-4 py-3">{titleCase(unit.unitCategory || unit.type)}</td>
          {preview ? <><td className="px-4 py-3"><StatusPill value={unit.occupancy} /></td><td className="whitespace-nowrap px-4 py-3 tabular-nums">{formatNaira(unit.rent)}{unit.pricePeriod && <span className="text-xs text-muted-foreground"> / {unit.pricePeriod}</span>}</td></> : <><td className="px-4 py-3 tabular-nums">{unit.bedrooms} / {unit.bathrooms}</td><td className="px-4 py-3">{unit.floor ?? '—'}</td><td className="whitespace-nowrap px-4 py-3 tabular-nums">{formatNaira(unit.rent)}</td><td className="px-4 py-3">{unit.pricePeriod ? titleCase(unit.pricePeriod) : '—'}</td><td className="px-4 py-3"><StatusPill value={unit.occupancy} /></td><td className="px-4 py-3"><StatusPill value={unitListingStatus(unit)} /></td></>}
          <td className="px-4 py-3">{preview ? <Link href={unitHref(unit)} aria-label={copyText('workflow.view', { value: unit.unitNumber })} className="inline-flex min-h-9 items-center gap-1 text-sm font-medium text-primary">{copyText('common.view')} <ArrowRight className="h-3.5 w-3.5" /></Link> : <UnitActions unit={unit} canManage={canManage} />}</td>
        </tr>)}</tbody></table>
      </div>
      <ul className="divide-y divide-border md:hidden">{rows.map((unit) => <li key={unit.id} className="space-y-3 p-4"><div className="flex items-center gap-3">{!preview && <input aria-label={`Select ${unit.unitNumber}`} type="checkbox" className="h-4 w-4 accent-emerald-700" checked={selected.has(unit.id)} onChange={() => toggle(unit.id)} />}<Link className="min-w-0 flex-1 break-all font-semibold hover:underline" href={unitHref(unit)}>{unit.unitNumber}</Link><UnitActions unit={unit} canManage={canManage} /></div><div className="flex flex-wrap gap-2"><StatusPill value={unit.occupancy} /><StatusPill value={unitListingStatus(unit)} />{isUnitUnderMaintenance(unit) && <StatusPill value="Under maintenance" />}</div><dl className="grid grid-cols-2 gap-2 text-sm"><div><dt className="text-xs text-muted-foreground">Type · beds / baths</dt><dd>{titleCase(unit.unitCategory || unit.type)} · {unit.bedrooms} / {unit.bathrooms}</dd></div><div><dt className="text-xs text-muted-foreground">{copyText('navigation.rent')}{unit.floor != null ? ` · floor ${unit.floor}` : ''}</dt><dd className="tabular-nums">{formatNaira(unit.rent)}{unit.pricePeriod && ` / ${unit.pricePeriod}`}</dd></div></dl></li>)}</ul>
    </>}
    {!preview && <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-sm"><p aria-live="polite" className="text-muted-foreground">{results.length ? (currentPage - 1) * pageSize + 1 : 0}–{Math.min(currentPage * pageSize, results.length)} of {results.length} units{filtered ? ` (${units.length} total)` : ''}</p><div className="flex items-center gap-2"><select aria-label="Units per page" value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }} className={`${fieldClass} w-24`}>{[10, 25, 50].map((n) => <option key={n} value={n}>{n} / page</option>)}</select><button aria-label={copyText('common.previousPage')} className={`${secondaryButtonClass} px-2`} disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft className="h-4 w-4" /></button><span>{currentPage} / {pages}</span><button aria-label={copyText('common.nextPage')} className={`${secondaryButtonClass} px-2`} disabled={currentPage === pages} onClick={() => setPage(currentPage + 1)}><ChevronRight className="h-4 w-4" /></button></div></div>}
  </section>;
}

function UnitActions({ unit, canManage }: { unit: UnitRecord; canManage: boolean }) {
  const copyText = useTranslations();

  return <DropdownMenu><DropdownMenuTrigger asChild><button aria-label={copyText('workflow.actions', { value: unit.unitNumber })} className="grid h-10 w-10 place-items-center rounded-md border border-border hover:bg-muted"><MoreHorizontal className="h-4 w-4" /></button></DropdownMenuTrigger><DropdownMenuContent align="end">
    <DropdownMenuItem asChild><Link href={unitHref(unit)}>{copyText('operations.viewUnit')}</Link></DropdownMenuItem>
    {canManage && <DropdownMenuItem asChild><Link href={`${unitHref(unit)}?edit=1`}>{copyText('workflow.editUnit')}</Link></DropdownMenuItem>}
    <DropdownMenuItem asChild><Link href={`${unitHref(unit)}?tab=tenants`}>{canManage ? 'Manage tenancy' : 'View tenancy'}</Link></DropdownMenuItem>
    <DropdownMenuItem asChild><Link href={`${unitHref(unit)}?tab=maintenance`}>View maintenance</Link></DropdownMenuItem>
    {canManage && <DropdownMenuItem asChild><Link href={unit.listing ? `/dashboard/estate-manager/portfolio?tab=listings&q=${encodeURIComponent(unit.listing.title)}` : `/dashboard/estate-manager/listings/new?buildingId=${unit.buildingId || ''}&unitId=${unit.id}&unitReference=${encodeURIComponent(unit.unitNumber)}`}>{copyText('workflow.listing')}</Link></DropdownMenuItem>}
  </DropdownMenuContent></DropdownMenu>;
}
