'use client';

import { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Activity, ArrowRight, Building2, ChartNoAxesCombined, ChevronRight, DoorOpen, FileText, ImageIcon, Layers3, MapPin, MoreHorizontal, Pencil, Plus, RefreshCw, Users, Wallet, Wrench } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { buildingAddress } from '@/lib/building-workspace';
import { BuildingUnits, addUnitHref } from './BuildingUnits';
import { BuildingMedia } from './BuildingMedia';
import { BuildingEditor } from './BuildingEditor';
import { BuildingActivity, BuildingFinancials, BuildingInformation, BuildingMaintenance, Panel, type BuildingData } from './BuildingPanels';
import { ErrorPanel, LoadingPanel, StatusPill, primaryButtonClass, secondaryButtonClass, titleCase } from './primitives';

const tabs = [
  { id: 'overview', label: 'Overview', Icon: Building2 },
  { id: 'units', label: 'Units & Spaces', Icon: Layers3 },
  { id: 'media', label: 'Photos & Documents', Icon: ImageIcon },
  { id: 'maintenance', label: 'Maintenance', Icon: Wrench },
  { id: 'financials', label: 'Financials', Icon: Wallet },
  { id: 'activity', label: 'Activity Log', Icon: Activity },
];

export function BuildingDetailsWorkspace({ orgId, buildingId }: { orgId: string; buildingId: string }) {
  const searchParams = useSearchParams();
  const [data, setData] = useState<BuildingData | null>(null);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [actionError, setActionError] = useState('');
  const [acting, setActing] = useState(false);
  const [inventoryFilter, setInventoryFilter] = useState('');
  const [inventoryVersion, setInventoryVersion] = useState(0);
  const [retry, setRetry] = useState(0);
  const requestedTab = searchParams.get('tab') || 'overview';
  const tab = tabs.some((item) => item.id === requestedTab) && (requestedTab !== 'financials' || data?.permissions.canViewFinancials) ? requestedTab : 'overview';
  const editing = searchParams.get('edit') === '1' && !!data?.permissions.canManage;
  const base = `/api/orgs/${orgId}/buildings/${buildingId}`;
  const fetchData = useCallback(async (signal?: AbortSignal) => {
    const response = await fetch(base, { cache: 'no-store', signal });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.data) throw new Error(result?.error || 'Could not load this building. Please try again.');
    return result.data as BuildingData;
  }, [base]);
  useEffect(() => {
    const controller = new AbortController(); setError('');
    fetchData(controller.signal).then(setData).catch((reason) => { if (!controller.signal.aborted) setError(reason.message); });
    return () => controller.abort();
  }, [fetchData, retry]);
  async function refresh() {
    setRefreshing(true);
    try { setData(await fetchData()); setError(''); window.dispatchEvent(new Event('estate-portfolio-changed')); }
    finally { setRefreshing(false); }
  }
  function setQuery(key: string, value: string | null) {
    const url = new URL(window.location.href);
    if (value) url.searchParams.set(key, value); else url.searchParams.delete(key);
    window.history.pushState(null, '', `${url.pathname}${url.search}`);
  }
  function selectTab(value: string) { setQuery('tab', value); }
  function openUnits(filter = '') {
    setInventoryFilter(filter); setInventoryVersion((v) => v + 1); selectTab('units');
    requestAnimationFrame(() => document.getElementById('building-sections')?.scrollIntoView({ block: 'start' }));
  }
  async function archive() {
    if (!data) return;
    setActing(true); setActionError('');
    try {
      const response = await fetch(base, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: data.building.isArchived ? 'restore' : 'archive' }) });
      const result = await response.json(); if (!response.ok) throw new Error(result.error || 'Could not update this building.');
      await refresh(); setArchiveOpen(false);
    } catch (reason) { setActionError(reason instanceof Error ? reason.message : 'Please try again.'); }
    finally { setActing(false); }
  }
  if (error && !data) return <div className="mx-auto max-w-7xl space-y-5"><Link href="/dashboard/estate-manager/portfolio?tab=buildings" className="text-sm text-primary hover:underline">Back to buildings</Link><ErrorPanel message={error} onRetry={() => setRetry((v) => v + 1)} /></div>;
  if (!data) return <div className="mx-auto max-w-7xl space-y-5" aria-label="Loading building workspace"><div className="h-28 animate-pulse rounded-btn bg-muted motion-reduce:animate-none" /><LoadingPanel rows={5} /></div>;
  const b = data.building; const m = data.metrics; const canManage = data.permissions.canManage;
  const photos = [...new Set([...(b.coverImageUrl ? [b.coverImageUrl] : []), ...(b.gallery || [])])];
  const kpis = [
    { label: 'Total units', value: m.totalUnits, detail: 'Registered in this building', Icon: Layers3, filter: '' },
    { label: 'Occupied units', value: m.occupiedUnits, detail: 'Currently occupied', Icon: Users, filter: 'OCCUPIED' },
    { label: 'Vacant units', value: m.vacantUnits, detail: 'Occupancy marked vacant', Icon: DoorOpen, filter: 'VACANT' },
    { label: 'Under maintenance', value: m.maintenanceUnits, detail: 'Physical unit status', Icon: Wrench, filter: 'maintenance' },
    { label: 'Occupancy rate', value: `${m.occupancyRate}%`, detail: `${m.occupiedUnits} of ${m.totalUnits} units occupied`, Icon: ChartNoAxesCombined, filter: 'OCCUPIED' },
  ];
  return <div className="building-workspace mx-auto w-full max-w-[1440px] space-y-6 pb-4 text-foreground">
    <nav aria-label="Building breadcrumb"><ol className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground"><li><Link href="/dashboard/estate-manager/portfolio" className="hover:text-primary">Portfolio</Link></li><li><ChevronRight className="h-3.5 w-3.5" aria-hidden="true" /></li><li><Link href="/dashboard/estate-manager/portfolio?tab=buildings" className="hover:text-primary">Buildings</Link></li><li><ChevronRight className="h-3.5 w-3.5" aria-hidden="true" /></li><li className="font-medium text-foreground" aria-current="page">{b.name}</li></ol></nav>
    <header className="flex flex-col justify-between gap-5 xl:flex-row xl:items-center">
      <div className="flex min-w-0 items-center gap-4 sm:gap-5">
        {b.coverImageUrl ? <div className="relative hidden h-24 w-32 shrink-0 overflow-hidden rounded-btn bg-muted sm:block"><Image fill unoptimized sizes="128px" src={b.coverImageUrl} alt={b.name} className="object-cover" priority /></div> : <div className="hidden h-24 w-24 shrink-0 place-items-center rounded-btn border border-border bg-card text-primary sm:grid"><Building2 className="h-9 w-9" strokeWidth={1.4} /></div>}
        <div className="min-w-0"><div className="flex flex-wrap items-center gap-x-3 gap-y-2"><h1 className="break-words text-2xl font-semibold tracking-tight sm:text-3xl">{b.name}</h1><StatusPill value={b.isArchived ? 'archived' : b.operationalStatus} /></div><p className="mt-1.5 text-xs font-medium tracking-wide text-muted-foreground">{b.reference}</p>{buildingAddress(b) && <p className="mt-2 flex items-start gap-1.5 text-sm leading-6"><MapPin className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" />{buildingAddress(b)}</p>}<p className="mt-1 text-sm text-muted-foreground">{titleCase(b.category)}<span className="px-2" aria-hidden="true">·</span>{b.floors} {b.floors === 1 ? 'floor' : 'floors'}<span className="px-2" aria-hidden="true">·</span>{m.totalUnits} units</p></div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2"><button className={primaryButtonClass} onClick={() => openUnits()}><Layers3 className="h-4 w-4" />{canManage ? 'Manage units' : 'View units'}</button>{canManage && <button className={secondaryButtonClass} onClick={() => setQuery('edit', '1')}><Pencil className="h-4 w-4" />Edit building</button>}<DropdownMenu><DropdownMenuTrigger asChild><button className={`${secondaryButtonClass} px-3`} aria-label="More building actions"><MoreHorizontal className="h-4 w-4" /></button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem disabled={refreshing} onSelect={() => void refresh().catch((reason) => setError(reason.message))}><RefreshCw className="mr-2 h-4 w-4" />Refresh records</DropdownMenuItem><DropdownMenuItem onSelect={() => selectTab('activity')}>View activity log</DropdownMenuItem>{canManage && <DropdownMenuItem onSelect={() => { setActionError(''); setArchiveOpen(true); }}>{b.isArchived ? 'Restore building' : 'Archive building'}</DropdownMenuItem>}</DropdownMenuContent></DropdownMenu></div>
    </header>
    {error && <ErrorPanel message={error} onRetry={() => void refresh().catch((reason) => setError(reason.message))} />}
    <section aria-label="Building performance" className="grid grid-cols-2 gap-3 lg:grid-cols-5">{kpis.map(({ label, value, detail, Icon, filter }) => <button key={label} onClick={() => openUnits(filter)} className={`group min-h-24 flex-col rounded-card border border-border bg-card p-3 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none sm:min-h-32 sm:p-4 ${label === 'Occupancy rate' ? 'hidden lg:flex' : 'flex'}`}><div className="flex min-h-10 w-full items-start justify-between gap-2 sm:min-h-0 sm:items-center"><span className="text-sm font-medium text-muted-foreground">{label}</span><Icon className="h-4 w-4 shrink-0 text-primary" /></div><span className="mt-1 text-2xl font-semibold tabular-nums sm:mt-3">{value}</span><span className="mt-1 hidden text-xs leading-5 text-muted-foreground sm:block">{detail}</span></button>)}<button onClick={() => openUnits('OCCUPIED')} className="col-span-2 flex items-center gap-3 rounded-card border border-border bg-card px-4 py-3 text-left lg:hidden"><ChartNoAxesCombined className="h-5 w-5 text-primary" /><span className="flex-1"><span className="block text-sm font-medium">Occupancy rate</span><span className="mt-1 block text-xs text-muted-foreground">{m.occupiedUnits} of {m.totalUnits} units occupied</span></span><span className="text-2xl font-semibold tabular-nums">{m.occupancyRate}%</span></button></section>
    <Tabs id="building-sections" value={tab} onValueChange={selectTab} className="scroll-mt-4 gap-5">
      <div className="overflow-x-auto border-b border-border"><TabsList variant="line" aria-label="Building sections" className="h-12 justify-start gap-1 rounded-none p-0">{tabs.filter((item) => item.id !== 'financials' || data.permissions.canViewFinancials).map(({ id, label, Icon }) => <TabsTrigger key={id} value={id} className="min-h-12 flex-none gap-2 rounded-none px-4 text-sm text-muted-foreground after:bottom-0 after:bg-primary data-[state=active]:text-primary dark:data-[state=active]:text-primary"><Icon className="h-4 w-4" />{label}</TabsTrigger>)}</TabsList></div>
      <TabsContent value="overview"><div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-5"><BuildingUnits units={b.units} buildingId={b.id} canManage={canManage} preview onViewAll={() => openUnits()} />
          <div className="grid items-start gap-5 2xl:grid-cols-2"><BuildingActivity data={data} preview onViewAll={() => selectTab('activity')} /><Panel title="Maintenance overview" action={<button onClick={() => selectTab('maintenance')} className="text-sm font-medium text-primary hover:underline">View requests</button>}><div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-btn bg-muted text-primary"><Wrench className="h-5 w-5" /></span><div><p className="text-2xl font-semibold tabular-nums">{m.openMaintenance}</p><p className="text-sm text-muted-foreground">Open maintenance requests</p></div></div><p className="mt-4 text-sm leading-6 text-muted-foreground">{m.openMaintenance ? 'Review requests, follow up with assigned staff and track work through completion.' : 'No open requests linked to this building or its unit listings.'}</p><p className="mt-4 border-t border-border pt-3 text-sm">{m.maintenanceUnits} {m.maintenanceUnits === 1 ? 'unit is' : 'units are'} marked under maintenance.</p></Panel></div>
          <Panel title="Building photographs" action={<button className="text-sm font-medium text-primary hover:underline" onClick={() => selectTab('media')}>{photos.length ? 'Manage photos' : 'Add photos'}</button>}>{photos.length ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{photos.slice(0, 3).map((url, i) => <button key={url} onClick={() => selectTab('media')} aria-label={`View building photograph ${i + 1}`} className="relative aspect-[4/3] overflow-hidden rounded-btn bg-muted"><Image unoptimized fill sizes="(max-width: 640px) 50vw, 25vw" src={url} alt={`${b.name}, photograph ${i + 1}`} className="object-cover" /></button>)}</div> : <div className="flex items-center gap-4 py-3"><ImageIcon className="h-8 w-8 shrink-0 text-muted-foreground" /><p className="text-sm leading-6 text-muted-foreground">Add exterior and shared-space photographs to help your team identify this building.</p></div>}</Panel>
        </div>
        <aside className="space-y-5"><Panel title="Quick actions"><div className="-mx-2 -my-2 divide-y divide-border">{canManage && <Link href={addUnitHref(b.id)} className="flex min-h-11 items-center gap-3 px-2 text-sm hover:text-primary"><Plus className="h-4 w-4" />Add unit<ChevronRight className="ml-auto h-4 w-4" /></Link>}{[{ label: 'Photos & documents', id: 'media', Icon: FileText }, { label: 'Maintenance requests', id: 'maintenance', Icon: Wrench }, ...(data.permissions.canViewFinancials ? [{ label: 'Building financials', id: 'financials', Icon: Wallet }] : [])].map(({ label, id, Icon }) => <button key={id} onClick={() => selectTab(id)} className="flex min-h-11 w-full items-center gap-3 px-2 text-left text-sm hover:text-primary"><Icon className="h-4 w-4" />{label}<ChevronRight className="ml-auto h-4 w-4" /></button>)}</div></Panel><BuildingInformation data={data} onEdit={() => setQuery('edit', '1')} /><Panel title="Document summary"><p className="text-sm text-muted-foreground">{b.documents.length} private {b.documents.length === 1 ? 'document' : 'documents'} on file.</p><button onClick={() => selectTab('media')} className="mt-3 inline-flex min-h-9 items-center gap-2 text-sm font-medium text-primary">View documents <ArrowRight className="h-4 w-4" /></button></Panel></aside>
      </div></TabsContent>
      <TabsContent value="units"><BuildingUnits key={inventoryVersion} units={b.units} buildingId={b.id} canManage={canManage} initialFilter={inventoryFilter} /></TabsContent>
      <TabsContent value="media"><BuildingMedia building={b} orgId={orgId} canManage={canManage} onChanged={refresh} /></TabsContent>
      <TabsContent value="maintenance"><BuildingMaintenance data={data} /></TabsContent>
      {data.permissions.canViewFinancials && <TabsContent value="financials"><BuildingFinancials data={data} /></TabsContent>}
      <TabsContent value="activity"><BuildingActivity data={data} /></TabsContent>
    </Tabs>
    {canManage && <BuildingEditor data={data} orgId={orgId} open={editing} onClose={() => setQuery('edit', null)} onSaved={refresh} />}
    <AlertDialog open={archiveOpen} onOpenChange={(open) => { if (!acting) setArchiveOpen(open); }}><AlertDialogContent><AlertDialogTitle>{b.isArchived ? 'Restore' : 'Archive'} {b.name}?</AlertDialogTitle><AlertDialogDescription>{b.isArchived ? 'The building returns to the active portfolio. Its listings remain unpublished until reviewed.' : 'The building becomes inactive and its active listings are suspended. Units, documents, tenancies and history are preserved.'}</AlertDialogDescription>{actionError && <p role="alert" className="text-sm text-red-700">{actionError}</p>}<div className="mt-4 flex justify-end gap-2"><AlertDialogCancel disabled={acting}>Cancel</AlertDialogCancel><button className={primaryButtonClass} disabled={acting} onClick={() => void archive()}>{acting ? 'Saving…' : b.isArchived ? 'Restore building' : 'Archive building'}</button></div></AlertDialogContent></AlertDialog>
  </div>;
}
