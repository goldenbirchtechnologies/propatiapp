'use client';

import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Bath, BedDouble, Building2, ChevronRight, DoorOpen, Layers, MapPin, Pencil, Ruler, Sofa, Wrench } from 'lucide-react';
import { useActiveOrganizationId } from '@/contexts/ActiveOrganizationContext';
import { useUnit } from '@/hooks/useUnits';
import { useOrganizationTickets } from '@/hooks/useOrganizationTickets';
import { useToast } from '@/hooks/use-toast';
import { NoOrgState } from '@/components/organizations/NoOrgState';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { UnitPhotoManager } from '@/components/estate-portfolio/unit-detail/UnitPhotoManager';
import { TenantHistory } from '@/components/estate-portfolio/unit-detail/TenantHistory';
import { UnitEditor } from '@/components/estate-portfolio/unit-detail/UnitEditor';
import { date, Detail, humanize, money, mutedClass, panelClass, StateBadge } from '@/components/estate-portfolio/unit-detail/shared';
import type { UnitDetail } from '@/components/estate-portfolio/unit-detail/types';
import { marketplaceLabel, occupancyLabel } from '@/lib/unit-detail';
import styles from '@/components/estate-portfolio/unit-detail/unit-detail.module.css';

const tabNames = ['overview', 'tenants', 'maintenance'] as const;
type TabName = typeof tabNames[number];

export default function UnitDetailPage() {
  const { unitId } = useParams<{ unitId: string }>();
  const searchParams = useSearchParams();
  const { orgId, loading: orgsLoading } = useActiveOrganizationId();
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const requestedTab = searchParams.get('tab');
  const [tab, setTab] = useState<TabName>(tabNames.includes(requestedTab as TabName) ? requestedTab as TabName : 'overview');
  useEffect(() => {
    setEditing(searchParams.get('edit') === '1');
    const value = searchParams.get('tab');
    if (tabNames.includes(value as TabName)) setTab(value as TabName);
  }, [searchParams]);
  const { data, isLoading, error, refetch } = useUnit(orgId || '', unitId);
  const unit: UnitDetail | undefined = data?.data;
  const { data: ticketsData, isLoading: ticketsLoading, error: ticketsError, refetch: refetchTickets } = useOrganizationTickets(
    orgId || '', unit?.listingId ? { listingId: unit.listingId, limit: 20 } : undefined, !!orgId && !!unit?.listingId,
  );
  const tickets = ticketsData?.data || [];

  function changeTab(value: string) {
    setTab(value as TabName);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', value);
    window.history.replaceState(null, '', url);
  }

  if (!orgsLoading && !orgId) return <NoOrgState title="No organisation selected" description="Select or create an organisation to view its units." actionLabel="Create organisation" actionHref="/dashboard/estate-manager/organizations/new" />;
  if (orgsLoading || isLoading) return <div className="mx-auto w-full max-w-7xl space-y-6" aria-busy="true" aria-label="Loading unit details"><Skeleton className="h-5 w-44" /><Skeleton className="h-24 w-full rounded-xl" /><Skeleton className="h-40 w-full rounded-xl" /><Skeleton className="h-64 w-full rounded-xl" /></div>;
  if (error || !unit) return <div className={`${panelClass} mx-auto max-w-2xl p-6`} role="alert"><h1 className="text-xl font-semibold">Unable to load unit details</h1><p className={`mt-2 text-sm ${mutedClass}`}>{error instanceof Error ? error.message : 'This unit could not be found in the selected organisation.'}</p><div className="mt-5 flex flex-wrap gap-2"><Button variant="outline" onClick={() => void refetch()}>Try again</Button><Button variant="outline" asChild><Link href="/dashboard/estate-manager/portfolio?tab=units">Back to units</Link></Button></div></div>;

  const propertyName = unit.building?.name || unit.buildingName || unit.listing?.title;
  const address = unit.building?.streetAddress
    ? [[unit.building.houseNumber, unit.building.streetAddress].filter(Boolean).join(' '), unit.building.city, unit.building.state].filter(Boolean).join(', ')
    : [unit.listing?.address, unit.listing?.area, unit.listing?.state].filter(Boolean).join(', ');
  const occupancy = occupancyLabel(unit);
  const listingStatus = marketplaceLabel(unit.listings || []);
  const furnishing = unit.categoryAttributes?.furnishingStatus ?? unit.categoryAttributes?.furnished;
  const specs = [
    { icon: Building2, label: 'Unit type', value: humanize(unit.unitCategory || unit.type) },
    ...(unit.bedrooms != null ? [{ icon: BedDouble, label: 'Bedrooms', value: String(unit.bedrooms) }] : []),
    ...(unit.bathrooms != null ? [{ icon: Bath, label: 'Bathrooms', value: String(unit.bathrooms) }] : []),
    ...(unit.sizeSqm != null ? [{ icon: Ruler, label: 'Floor area', value: `${Number(unit.sizeSqm).toLocaleString()} m²` }] : []),
    ...(typeof furnishing === 'boolean' || typeof furnishing === 'string' && furnishing ? [{ icon: Sofa, label: 'Furnishing', value: typeof furnishing === 'boolean' ? furnishing ? 'Furnished' : 'Unfurnished' : humanize(furnishing) }] : []),
    ...(unit.floor != null ? [{ icon: Layers, label: 'Floor', value: unit.floor === 0 ? 'Ground floor' : String(unit.floor) }] : []),
  ];

  // The estate-manager layout owns the global header, search and sidebar.
  return <div className={`${styles.workspace} mx-auto w-full min-w-0 max-w-7xl space-y-6 pb-6 text-zinc-900 dark:text-zinc-100`}>
    <header className="space-y-5">
      <nav aria-label="Unit breadcrumb" className={`text-xs ${mutedClass}`}>
        <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-2">
          <li><Link href="/dashboard/estate-manager/portfolio?tab=units" className="hover:underline">Property units</Link></li>
          {propertyName && <li className="flex min-w-0 items-center gap-1.5"><ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />{unit.buildingId ? <Link className="max-w-[240px] truncate hover:underline" href={`/dashboard/estate-manager/portfolio/buildings/${unit.buildingId}`}>{propertyName}</Link> : <span className="max-w-[240px] truncate">{propertyName}</span>}</li>}
          <li className="flex items-center gap-1.5"><ChevronRight className="h-3.5 w-3.5" aria-hidden="true" /><span aria-current="page" className="font-medium text-zinc-900 dark:text-zinc-100">Unit {unit.unitNumber}</span></li>
        </ol>
      </nav>
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div className="min-w-0">
          <h1 className="break-words text-2xl font-semibold tracking-tight">{propertyName || 'Property unit'}<span className="mx-2 font-normal text-zinc-300 dark:text-zinc-600" aria-hidden="true">/</span><span>Unit {unit.unitNumber}</span></h1>
          {address && <p className={`mt-2 flex items-start gap-1.5 text-sm ${mutedClass}`}><MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{address}</p>}
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
            <div className="flex items-center gap-2"><span className={`text-xs ${mutedClass}`}>Occupancy</span><StateBadge tone={occupancy === 'Occupied' ? 'green' : ['Under maintenance', 'Reserved', 'Notice given'].includes(occupancy) ? 'amber' : 'neutral'}>{occupancy}</StateBadge></div>
            <div className="flex items-center gap-2"><span className={`text-xs ${mutedClass}`}>Marketplace</span><StateBadge tone={listingStatus === 'Published' ? 'green' : 'neutral'}>{listingStatus}</StateBadge></div>
          </div>
        </div>
        {unit.canManage && <Button variant="outline" size="sm" className="shrink-0 self-start bg-white dark:bg-zinc-950" aria-expanded={editing} onClick={() => setEditing(!editing)}><Pencil className="mr-2 h-3.5 w-3.5" />{editing ? 'Close editor' : 'Edit Unit'}</Button>}
      </div>
      <dl className="flex flex-wrap gap-x-8 gap-y-4 border-y border-zinc-200 py-4 dark:border-zinc-800">
        {specs.map(({ icon: Icon, label, value }) => <div key={label} className="flex items-center gap-3"><Icon className="h-4 w-4 shrink-0 text-zinc-500" aria-hidden="true" /><div><dt className={`text-xs ${mutedClass}`}>{label}</dt><dd className="mt-0.5 text-sm font-medium">{value}</dd></div></div>)}
      </dl>
    </header>
    {editing && unit.canManage && <UnitEditor unit={unit} orgId={orgId!} onClose={() => setEditing(false)} onSave={async () => { await refetch(); toast({ title: 'Unit updated', description: 'Your changes have been saved.' }); }} />}
    <UnitPhotoManager key={`${orgId}-${unit.id}`} orgId={orgId!} unitId={unit.id} unitNumber={unit.unitNumber} photos={unit.images || []} canManage={unit.canManage} onChange={refetch} />
    <Tabs value={tab} onValueChange={changeTab} className="gap-0">
      <div className="overflow-x-auto border-b border-zinc-200 dark:border-zinc-800">
        <TabsList variant="line" aria-label="Unit sections" className="h-12 min-w-max gap-6 rounded-none border-0 bg-transparent p-0 group-data-horizontal/tabs:h-12">
          {tabNames.map((name) => <TabsTrigger key={name} value={name} className="h-12 flex-none rounded-none px-1 text-sm text-zinc-600 after:bottom-0 after:bg-emerald-900 data-[state=active]:text-emerald-900 dark:text-zinc-400 dark:after:bg-emerald-400 dark:data-[state=active]:text-emerald-300">{humanize(name)}</TabsTrigger>)}
        </TabsList>
      </div>
      <TabsContent value="overview" className="mt-6 space-y-6">
        <div className="grid gap-6 lg:grid-cols-2">
          <section className={`${panelClass} p-5 sm:p-6`}>
            <h2 className="text-base font-semibold">Rental details</h2>
            <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-5"><Detail label={unit.listingType === 'sale' ? 'Asking price' : 'Advertised rent'}>{money(unit.rent)}{unit.pricePeriod && <span className={`ml-1 font-normal ${mutedClass}`}>/ {unit.pricePeriod}</span>}</Detail><Detail label="Rental arrangement">{humanize(unit.rentalArrangement)}</Detail>{unit.cautionDeposit != null && <Detail label="Security deposit">{money(unit.cautionDeposit)}</Detail>}{unit.serviceCharge != null && <Detail label="Service charge">{money(unit.serviceCharge)}</Detail>}</dl>
          </section>
          <section className={`${panelClass} p-5 sm:p-6`}>
            <h2 className="text-base font-semibold">Current tenancy</h2>
            {unit.currentTenant ? <><p className="mt-5 text-sm font-medium">{unit.currentTenant.fullName}</p><p className={`mt-1 break-words text-sm ${mutedClass}`}>{[unit.currentTenant.email, unit.currentTenant.phone].filter(Boolean).join(' · ')}</p><dl className="mt-4 grid grid-cols-2 gap-4"><Detail label="Lease start">{date(unit.leaseStartDate)}</Detail><Detail label="Lease end">{date(unit.leaseEndDate)}</Detail></dl></> : <div className="mt-5 flex items-start gap-3"><DoorOpen className="mt-0.5 h-5 w-5 shrink-0 text-zinc-500" /><div><p className="text-sm font-medium">{occupancy === 'Vacant' ? 'Ready for its next tenant' : occupancy}</p><p className={`mt-1 text-sm ${mutedClass}`}>No tenant is currently assigned to this unit.</p></div></div>}
            <button className="mt-5 rounded text-sm font-medium text-emerald-900 hover:underline focus-visible:ring-2 focus-visible:ring-emerald-700 dark:text-emerald-300" onClick={() => changeTab('tenants')}>View tenant history<ChevronRight className="ml-1 inline h-4 w-4" /></button>
          </section>
        </div>
        {(unit.lastMaintenanceDate || unit.nextMaintenanceDate) && <section className={`${panelClass} p-5 sm:p-6`}><h2 className="text-base font-semibold">Maintenance schedule</h2><dl className="mt-4 grid gap-4 sm:grid-cols-2">{unit.lastMaintenanceDate && <Detail label="Last maintenance">{date(unit.lastMaintenanceDate)}</Detail>}{unit.nextMaintenanceDate && <Detail label="Next maintenance">{date(unit.nextMaintenanceDate)}</Detail>}</dl></section>}
      </TabsContent>
      <TabsContent value="tenants" className="mt-6"><TenantHistory key={`${orgId}-${unit.id}`} orgId={orgId!} unit={unit} /></TabsContent>
      <TabsContent value="maintenance" className="mt-6">
        <section className={`${panelClass} p-5 sm:p-6`}>
          <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-base font-semibold">Maintenance history</h2><p className={`mt-1 text-sm ${mutedClass}`}>Requests linked to this unit’s property listing.</p></div><Button variant="outline" size="sm" asChild><Link href="/dashboard/estate-manager/maintenance">Open maintenance workspace</Link></Button></div>
          {ticketsLoading && unit.listingId ? <div className="mt-5 space-y-3" aria-busy="true">{[1, 2, 3].map((key) => <Skeleton key={key} className="h-14 w-full" />)}</div> : ticketsError ? <div className="mt-5" role="alert"><p className="text-sm text-red-700 dark:text-red-300">Could not load maintenance history.</p><Button size="sm" variant="outline" className="mt-3" onClick={() => void refetchTickets()}>Retry</Button></div> : tickets.length ? <ul className="mt-5 divide-y divide-zinc-200 dark:divide-zinc-800">{tickets.map((ticket) => <li className="flex flex-wrap items-center justify-between gap-3 py-4" key={ticket.id}><div className="min-w-0"><Link href={`/dashboard/estate-manager/maintenance/${ticket.id}`} className="text-sm font-medium hover:underline">{ticket.title}</Link><p className={`mt-1 text-xs ${mutedClass}`}>{humanize(ticket.category)} · {date(ticket.createdAt)}</p></div><div className="flex gap-2"><StateBadge tone={['high', 'urgent'].includes(ticket.priority) ? 'amber' : 'neutral'}>{humanize(ticket.priority)}</StateBadge><StateBadge>{humanize(ticket.status)}</StateBadge></div></li>)}</ul> : <div className="mt-6 flex items-start gap-3 py-3"><Wrench className="h-5 w-5 shrink-0 text-zinc-500" /><div><h3 className="text-sm font-medium">No maintenance requests yet</h3><p className={`mt-1 text-sm ${mutedClass}`}>Repairs and service requests will appear here when they are recorded.</p></div></div>}
        </section>
      </TabsContent>
    </Tabs>
  </div>;
}
