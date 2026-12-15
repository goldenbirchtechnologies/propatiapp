'use client';

import { useTranslations, useLocale } from 'next-intl';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { AlertTriangle, ArrowRight, CalendarDays, CheckCircle2, DoorOpen, MapPin, MoreHorizontal, Pencil, Wallet, Wrench } from 'lucide-react';
import { useActiveOrganizationId } from '@/contexts/ActiveOrganizationContext';
import { useUnit } from '@/hooks/useUnits';
import { useToast } from '@/hooks/use-toast';
import { NoOrgState } from '@/components/organizations/NoOrgState';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { UnitPhotoManager } from '@/components/estate-portfolio/unit-detail/UnitPhotoManager';
import { TenantHistory } from '@/components/estate-portfolio/unit-detail/TenantHistory';
import { UnitEditor } from '@/components/estate-portfolio/unit-detail/UnitEditor';
import { UnitMaintenance, UnitDocuments, UnitInspections, UnitListingMedia } from '@/components/estate-portfolio/unit-detail/UnitOperations';
import { date, Detail, humanize, money, mutedClass, panelClass, StateBadge } from '@/components/estate-portfolio/unit-detail/shared';
import type { UnitDetail } from '@/components/estate-portfolio/unit-detail/types';
import { marketplaceLabel, occupancyLabel } from '@/lib/unit-detail';
import styles from '@/components/estate-portfolio/unit-detail/unit-detail.module.css';

const sections = [
  ['overview', 'Overview'], ['media', 'Media & gallery'], ['tenants', 'Occupancy & tenancy'],
  ['financials', 'Financials'], ['marketplace', 'Marketplace'], ['maintenance', 'Maintenance'],
  ['documents', 'Documents'], ['inspections', 'Inspections & inventory'], ['viewings', 'Viewings & access'], ['activity', 'Activity & audit'],
] as const;
type Section = typeof sections[number][0];
const residential = new Set(['apartment', 'detached_house', 'semi_detached_house', 'terrace', 'duplex', 'studio', 'bungalow', 'house', 'flat']);
const base = '/dashboard/estate-manager';

function Panel({ title, description, action, children }: { title: string; description?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return <section className={`${panelClass} min-w-0 p-5 sm:p-6`}><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-base font-semibold">{title}</h2>{description && <p className={`mt-1 text-sm ${mutedClass}`}>{description}</p>}</div>{action}</div><div className="mt-5">{children}</div></section>;
}
function Empty({ title, description, action }: { title: string; description: string; action?: React.ReactNode }) {
  return <div className="py-6"><h3 className="text-sm font-semibold">{title}</h3><p className={`mt-1 max-w-xl text-sm leading-6 ${mutedClass}`}>{description}</p>{action && <div className="mt-4">{action}</div>}</div>;
}
function TextLink({ href, children }: { href: string; children: React.ReactNode }) {
  return <Link href={href} className="inline-flex items-center gap-1 rounded text-sm font-medium text-emerald-900 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-700 dark:text-emerald-300">{children}<ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>;
}
function Attribute({ label, value }: { label: string; value: unknown }) {
  const copyText = useTranslations();

  if (value == null || value === '' || typeof value === 'object') return null;
  return <Detail label={label}>{typeof value === 'boolean' ? value ? copyText('common.yes') : copyText('common.no') : humanize(String(value))}</Detail>;
}

export default function UnitDetailPage() {
  const copyText = useTranslations();
  const regionTag = useLocale() + '-NG';

  const { unitId } = useParams<{ unitId: string }>();
  const searchParams = useSearchParams();
  const { orgId, loading: orgsLoading } = useActiveOrganizationId();
  const { toast } = useToast();
  const requested = searchParams.get('tab');
  const [tab, setTab] = useState<Section>(sections.some(([id]) => id === requested) ? requested as Section : 'overview');
  const [editing, setEditing] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [acting, setActing] = useState(false);
  const [actionError, setActionError] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState('');
  useEffect(() => {
    setEditing(searchParams.get('edit') === '1');
    const value = searchParams.get('tab');
    if (sections.some(([id]) => id === value)) setTab(value as Section);
  }, [searchParams]);
  const { data, isLoading, error, refetch } = useUnit(orgId || '', unitId);
  const unit: UnitDetail | undefined = data?.data;
  useEffect(() => {
    if (unit && !unit.canViewFinancials && tab === 'financials') {
      setTab('overview');
      const url = new URL(window.location.href);
      url.searchParams.set('tab', 'overview');
      window.history.replaceState(null, '', url);
    }
  }, [tab, unit]);
  function changeTab(value: string) {
    setTab(value as Section);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', value);
    window.history.replaceState(null, '', url);
  }
  async function archive() {
    if (!orgId || !unit) return;
    setActing(true); setActionError('');
    try {
      const response = await fetch(`/api/orgs/${orgId}/units/${unit.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'archive' }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || copyText('workflow.archiveFailed'));
      await refetch(); setArchiveOpen(false);
      toast({ title: 'Unit archived', description: 'The unit is unavailable and its live listing has been suspended.' });
    } catch (reason) { setActionError(reason instanceof Error ? reason.message : copyText('workflow.archiveFailed')); }
    finally { setActing(false); }
  }
  async function publish(listingId: string) {
    if (!orgId) return;
    setPublishing(true); setPublishError('');
    try {
      const response = await fetch(`/api/orgs/${orgId}/inventory-listings`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ listingId, action: 'publish' }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Could not publish listing.');
      await refetch();
      toast({ title: 'Listing published', description: 'The marketplace listing is now active.' });
    } catch (reason) { setPublishError(reason instanceof Error ? reason.message : 'Could not publish listing.'); }
    finally { setPublishing(false); }
  }
  if (!orgsLoading && !orgId) return <NoOrgState title="No organisation selected" description="Select or create an organisation to view its units." actionLabel={copyText('operations.createOrganisation')} actionHref="/dashboard/estate-manager/organizations/new" />;
  if (orgsLoading || isLoading) return <div className="mx-auto w-full max-w-7xl space-y-5" aria-busy="true" aria-label="Loading unit workspace"><Skeleton className="h-5 w-56" /><Skeleton className="h-36 w-full rounded-xl" /><Skeleton className="h-12 w-full" /><Skeleton className="h-72 w-full rounded-xl" /></div>;
  if (error || !unit) return <div className={`${panelClass} mx-auto max-w-2xl p-6`} role="alert"><h1 className="text-xl font-semibold">Unable to load unit details</h1><p className={`mt-2 text-sm ${mutedClass}`}>{error instanceof Error ? error.message : 'This unit could not be found in the selected organisation.'}</p><div className="mt-5 flex gap-2"><Button variant="outline" onClick={() => void refetch()}>{copyText('common.tryAgain')}</Button><Button variant="outline" asChild><Link href={`${base}/portfolio?tab=units`}>Back to units</Link></Button></div></div>;

  const b = unit.building;
  const estateName = b?.estate?.title || b?.name || unit.buildingName || 'Unassigned property';
  const address = b ? [[b.houseNumber, b.streetAddress].filter(Boolean).join(' '), b.city, b.state, b.country].filter(Boolean).join(', ') : [unit.listing?.address, unit.listing?.area, unit.listing?.state].filter(Boolean).join(', ');
  const occupancy = occupancyLabel(unit);
  const availability = ['MAINTENANCE', 'UNAVAILABLE'].includes(unit.status) ? humanize(unit.status) : humanize(unit.occupancyState === 'vacant' ? 'available' : unit.occupancyState);
  const marketplace = unit.listings.some((item) => item.status === 'active') ? 'Published' : unit.listings.some((item) => item.verification?.overallStatus === 'in_progress') ? 'Pending review' : unit.listings.some((item) => item.verification?.overallStatus === 'rejected') ? 'Rejected' : unit.listings.some((item) => item.status === 'draft') ? 'Draft' : unit.listings.some((item) => item.status === 'suspended') ? 'Paused' : marketplaceLabel(unit.listings);
  const attrs = unit.categoryAttributes || {};
  const isResidential = residential.has(unit.unitCategory?.toLowerCase() || '') || (!unit.unitCategory && b?.category === 'residential');
  const isShortlet = ['shortlet', 'hospitality'].includes(unit.rentalArrangement) || unit.listingType === 'short_let';
  const activeTickets = unit.workspace.tickets.filter((ticket) => !['resolved', 'closed'].includes(ticket.status));
  const upcomingViewings = unit.workspace.viewings.filter((viewing) => viewing.status === 'scheduled' && new Date(viewing.startAt).getTime() > Date.now());
  const listing = unit.listings.find((item) => item.status === 'active') || unit.listings[0];
  const listingHref = listing ? `${base}/portfolio?tab=listings&q=${encodeURIComponent(listing.title)}` : `${base}/listings/new?unitId=${encodeURIComponent(unit.id)}`;
  const agreement = unit.workspace.currentAgreement;
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const outstanding = unit.workspace.schedules.filter((schedule) => schedule.dueDate <= today && schedule.status !== 'paid');
  const alerts = [
    ...(listing && listing.status !== 'active' && listing.readinessIssues.length ? [{ label: 'Listing needs attention', detail: listing.readinessIssues[0], tab: 'marketplace' as Section }] : []),
    ...(activeTickets.length ? [{ label: `${activeTickets.length} active maintenance ${activeTickets.length === 1 ? 'request' : 'requests'}`, detail: 'Review work orders and priorities.', tab: 'maintenance' as Section }] : []),
    ...(agreement?.endDate && new Date(agreement.endDate).getTime() < Date.now() + 30 * 86400000 ? [{ label: 'Agreement nearing its end', detail: `Current agreement ends ${date(agreement.endDate)}.`, tab: 'tenants' as Section }] : []),
    ...(outstanding.length ? [{ label: `${outstanding.length} due rent ${outstanding.length === 1 ? 'obligation' : 'obligations'}`, detail: 'Review the contractual payment schedule.', tab: 'financials' as Section }] : []),
  ];

  return <div className={`${styles.workspace} mx-auto w-full min-w-0 max-w-7xl space-y-6 pb-8 text-zinc-900 dark:text-zinc-100`}>

    <header className="flex flex-col justify-between gap-5 border-b border-zinc-200 pb-6 lg:flex-row lg:items-start dark:border-zinc-800">
      <div className="min-w-0"><p className={`text-xs font-semibold uppercase tracking-[0.12em] ${mutedClass}`}>Unit management workspace</p><h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">{copyText('common.unit')} {unit.unitNumber}</h1><p className={`mt-2 flex items-start gap-1.5 text-sm ${mutedClass}`}><MapPin className="mt-0.5 h-4 w-4 shrink-0" />{[estateName, humanize(unit.unitCategory || unit.type), address].filter(Boolean).join(' · ')}</p><div className="mt-4 flex flex-wrap gap-x-5 gap-y-2">{[['Occupancy', occupancy, occupancy === 'Occupied' ? 'green' : occupancy === 'Vacant' ? 'neutral' : 'amber'], ['Listing', marketplace, marketplace === 'Published' ? 'green' : 'neutral'], ['Availability', availability, availability === 'Available' ? 'green' : 'amber'], ['Condition', typeof attrs.condition === 'string' ? humanize(attrs.condition) : 'Not assessed', 'neutral']].map(([label, value, tone]) => <span key={label} className="flex items-center gap-2"><span className={`text-xs ${mutedClass}`}>{label}</span><StateBadge tone={tone as 'green' | 'amber' | 'neutral'}>{value}</StateBadge></span>)}</div></div>
      {unit.canManage && <div className="flex flex-wrap items-center gap-2"><Button size="sm" variant="outline" aria-expanded={editing} onClick={() => setEditing(!editing)}><Pencil className="mr-2 h-4 w-4" />{editing ? 'Close editor' : copyText('workflow.editUnit')}</Button><Button size="sm" asChild><Link href={listingHref}>{listing ? listing.status === 'active' ? copyText('workflow.listing') : 'Continue listing' : copyText('common.createListing')}</Link></Button><DropdownMenu><DropdownMenuTrigger asChild><Button variant="outline" size="icon-sm" aria-label="More unit actions"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger><DropdownMenuContent align="end">{!isShortlet && unit.occupancy === 'VACANT' && <DropdownMenuItem onSelect={() => changeTab('tenants')}>Assign tenant / tenancy</DropdownMenuItem>}{!isShortlet && listing && <DropdownMenuItem asChild><Link href={`${base}/agreements/new?listingId=${encodeURIComponent(listing.id)}`}>{copyText('workspace.createAgreement')}</Link></DropdownMenuItem>}<DropdownMenuItem onSelect={() => changeTab('maintenance')}>{copyText('workflow.maintenance')}</DropdownMenuItem>{b && <DropdownMenuItem onSelect={() => changeTab('inspections')}>{copyText('common.scheduleInspection')}</DropdownMenuItem>}{b && <DropdownMenuItem onSelect={() => changeTab('documents')}>{copyText('onboarding.uploadDocument')}</DropdownMenuItem>}{isShortlet && <DropdownMenuItem asChild><Link href={`${base}/shortlets/properties`}>Open shortlet workspace</Link></DropdownMenuItem>}<DropdownMenuItem disabled={unit.status === 'UNAVAILABLE'} onSelect={() => setArchiveOpen(true)} className="text-red-700 dark:text-red-300">{copyText('workspace.archiveUnit')}</DropdownMenuItem></DropdownMenuContent></DropdownMenu></div>}
    </header>
    {editing && unit.canManage && <UnitEditor unit={unit} orgId={orgId!} onClose={() => setEditing(false)} onSave={async () => { await refetch(); toast({ title: 'Unit updated', description: 'Your changes have been saved.' }); }} />}
    <Tabs value={tab} onValueChange={changeTab}>
      <div className="overflow-x-auto border-b border-zinc-200 dark:border-zinc-800"><TabsList variant="line" aria-label="Unit sections" className="h-12 min-w-max gap-5 rounded-none border-0 bg-transparent p-0 group-data-horizontal/tabs:h-12">{sections.filter(([id]) => id !== 'financials' || unit.canViewFinancials).map(([id, label]) => <TabsTrigger key={id} value={id} className="h-12 flex-none rounded-none px-1 text-sm text-zinc-600 after:bottom-0 after:bg-emerald-900 data-[state=active]:text-emerald-900 dark:text-zinc-400 dark:after:bg-emerald-400 dark:data-[state=active]:text-emerald-300">{label}</TabsTrigger>)}</TabsList></div>
      <TabsContent value="overview" className="mt-6 space-y-5">
        <div className={`${panelClass} grid gap-0 overflow-hidden md:grid-cols-4`}>{[
          { label: 'Occupancy', value: occupancy, detail: unit.currentTenant ? unit.currentTenant.fullName : 'No current tenant', icon: DoorOpen, tab: 'tenants' },
          { label: 'Advertised price', value: money(listing?.price ?? unit.rent), detail: listing?.pricePeriod || unit.pricePeriod || 'Price period not set', icon: Wallet, tab: 'marketplace' },
          { label: 'Maintenance', value: String(activeTickets.length), detail: 'Active requests', icon: Wrench, tab: 'maintenance' },
          { label: 'Viewings', value: String(upcomingViewings.length), detail: 'Upcoming appointments', icon: CalendarDays, tab: 'viewings' },
        ].map(({ label, value, detail, icon: Icon, tab: target }) => <button key={label} onClick={() => changeTab(target)} className="min-w-0 border-b border-zinc-200 p-5 text-left transition-colors hover:bg-zinc-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-700 md:border-b-0 md:border-r md:last:border-r-0 dark:border-zinc-800 dark:hover:bg-zinc-900"><div className="flex items-center gap-2"><Icon className="h-4 w-4 text-emerald-800 dark:text-emerald-300" /><span className={`text-xs ${mutedClass}`}>{label}</span></div><strong className="mt-3 block truncate text-lg font-semibold">{value}</strong><span className={`mt-1 block truncate text-xs ${mutedClass}`}>{detail}</span></button>)}</div>
        {alerts.length > 0 && <section className="border-l-2 border-amber-500 bg-amber-50/70 px-5 py-4 dark:bg-amber-950/20"><h2 className="flex items-center gap-2 text-sm font-semibold"><AlertTriangle className="h-4 w-4" />{copyText('common.needsAttention')}</h2><ul className="mt-3 grid gap-3 md:grid-cols-2">{alerts.map((alert) => <li key={alert.label}><button className="text-left text-sm font-medium text-emerald-900 hover:underline dark:text-emerald-300" onClick={() => changeTab(alert.tab)}>{alert.label} <ArrowRight className="inline h-3.5 w-3.5" /></button><p className={`text-xs ${mutedClass}`}>{alert.detail}</p></li>)}</ul></section>}
        <div className="grid gap-5 xl:grid-cols-[1.3fr_1fr]"><Panel title="Unit profile" description="Recorded physical and operational details." action={unit.canManage && <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>{copyText('workflow.edit')}</Button>}><dl className="grid gap-x-5 gap-y-5 sm:grid-cols-2 lg:grid-cols-3"><Detail label="Unit reference">{unit.unitNumber}</Detail><Detail label={copyText('common.estate')}>{estateName}</Detail><Detail label="Building / block">{b?.name || unit.buildingName || copyText('common.notAssigned')}</Detail><Detail label="Unit type">{humanize(unit.unitCategory || unit.type)}</Detail><Detail label={copyText('discovery.propertyCategory')}>{humanize(b?.category || unit.type)}</Detail><Detail label={copyText('common.floor')}>{unit.floor == null ? copyText('common.notRecorded') : unit.floor === 0 ? copyText('workflow.floor') : unit.floor}</Detail>{isResidential && <><Detail label={copyText('common.bedrooms')}>{unit.bedrooms}</Detail><Detail label={copyText('common.bathrooms')}>{unit.bathrooms}</Detail></>}<Detail label="Total area">{unit.sizeSqm == null ? copyText('common.notRecorded') : `${Number(unit.sizeSqm).toLocaleString(regionTag)} m²`}</Detail><Attribute label={copyText('common.furnishing')} value={attrs.furnishingStatus ?? attrs.furnished} /><Attribute label={copyText('common.parking')} value={attrs.parkingSpaces ?? attrs.parking} /><Attribute label="Balcony" value={attrs.balcony} /><Attribute label="Accessibility" value={attrs.accessibility} /></dl><details className="mt-6 border-t border-zinc-200 pt-4 dark:border-zinc-800"><summary className="cursor-pointer text-sm font-medium text-emerald-900 dark:text-emerald-300">Additional specifications & utilities</summary><div className="mt-4 grid gap-4 sm:grid-cols-2"><Attribute label={copyText('workspace.condition')} value={attrs.condition} /><Attribute label={copyText('navigation.electricity')} value={(b?.utilities as Record<string, unknown> | null)?.electricity} /><Attribute label="Water" value={(b?.utilities as Record<string, unknown> | null)?.water} /><Attribute label="Waste" value={(b?.utilities as Record<string, unknown> | null)?.waste} /><Detail label="Unit amenities">{Array.isArray(attrs.amenities) && attrs.amenities.length ? attrs.amenities.join(', ') : copyText('common.notRecorded')}</Detail><Detail label="Shared amenities">{Array.isArray(b?.sharedAmenities) && b.sharedAmenities.length ? b.sharedAmenities.join(', ') : copyText('common.notRecorded')}</Detail></div></details></Panel>
        <div className="space-y-5"><Panel title={copyText('common.location')} description="Inherited from the registered building."><dl className="grid gap-4 sm:grid-cols-2"><Detail label="Full address">{address || copyText('common.notRecorded')}</Detail><Detail label="Locality">{b?.lga || b?.landmark || copyText('common.notRecorded')}</Detail><Detail label="City / state">{[b?.city, b?.state].filter(Boolean).join(', ') || copyText('common.notRecorded')}</Detail><Detail label={copyText('common.country')}>{b?.country || copyText('common.notRecorded')}</Detail></dl>{address && <div className="mt-4"><a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`} target="_blank" rel="noreferrer" className="text-sm font-medium text-emerald-900 hover:underline dark:text-emerald-300">Open directions <ArrowRight className="inline h-4 w-4" /></a></div>}</Panel><Panel title="Management" description="Responsibility inherited from the building record."><dl className="grid gap-4 sm:grid-cols-2"><Detail label={copyText('operations.assignedManager')}>{unit.workspace.managerName || copyText('common.notAssigned')}</Detail><Detail label="Building reference">{b?.reference || copyText('common.notAssigned')}</Detail></dl>{b && <div className="mt-4"><TextLink href={`${base}/portfolio/buildings/${b.id}`}>Open building record</TextLink></div>}</Panel></div></div>
        {isShortlet && <Panel title={copyText('operations.shortletOperations')} description="Linked bookings and turnover tasks from the shortlet workspace.">{unit.workspace.shortlet ? <dl className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-5"><Detail label="Current stays">{unit.workspace.shortlet.currentStays}</Detail><Detail label="Upcoming reservations">{unit.workspace.shortlet.upcomingReservations}</Detail><Detail label="Pending requests">{unit.workspace.shortlet.pendingRequests}</Detail><Detail label="Next check-in">{unit.workspace.shortlet.nextCheckIn || 'None scheduled'}</Detail><Detail label="Open turnover tasks">{unit.workspace.shortlet.openTurnovers}</Detail></dl> : <p className={`mb-4 text-sm ${mutedClass}`}>No shortlet listing is linked to this unit yet.</p>}<TextLink href={`${base}/shortlets/properties`}>Open shortlet properties</TextLink></Panel>}
      </TabsContent>
      <TabsContent value="media" className="mt-6"><UnitPhotoManager key={`${orgId}-${unit.id}`} orgId={orgId!} unitId={unit.id} unitNumber={unit.unitNumber} photos={unit.images || []} canManage={unit.canManage} onChange={refetch} /></TabsContent>
      <TabsContent value="tenants" className="mt-6 space-y-5"><Panel title="Occupancy & tenancy" description="Physical occupancy is recorded separately from agreements and marketplace publication."><dl className="grid gap-4 sm:grid-cols-3"><Detail label={copyText('common.occupancy')}>{occupancy}</Detail><Detail label="Current tenant">{unit.currentTenant?.fullName || copyText('operations.noTenantAssigned')}</Detail><Detail label="Lease end">{date(unit.leaseEndDate)}</Detail></dl>{!unit.currentTenant && <p className={`mt-4 text-sm ${mutedClass}`}>Create a tenancy through the existing application and agreement workflow when a tenant is ready.</p>}{unit.canManage && !isShortlet && <div className="mt-4"><TextLink href={`${base}/applications?unitId=${encodeURIComponent(unit.id)}`}>Review applications for this unit</TextLink></div>}</Panel>{isShortlet ? <Panel title="Shortlet guest lifecycle" description="Bookings and check-in records are managed separately from long-term tenancy."><TextLink href={`${base}/shortlets/reservations`}>Open reservations</TextLink></Panel> : <TenantHistory key={`${orgId}-${unit.id}`} orgId={orgId!} unit={unit} />}</TabsContent>
      <TabsContent value="financials" className="mt-6 space-y-5">{unit.canViewFinancials && <><div className="grid gap-5 lg:grid-cols-2"><Panel title="Pricing & contract" description="Advertised pricing and signed rent have different sources."><dl className="grid gap-4 sm:grid-cols-2"><Detail label={unit.listingType === 'sale' ? copyText('workflow.asking') : copyText('workflow.rent')}>{money(listing?.price ?? unit.rent)}{(listing?.pricePeriod || unit.pricePeriod) && ` / ${listing?.pricePeriod || unit.pricePeriod}`}</Detail><Detail label="Contractual rent">{agreement ? money(agreement.rentAmount) : 'No active signed agreement'}{agreement?.rentPeriod && ` / ${agreement.rentPeriod}`}</Detail><Detail label="Unit caution deposit">{money(unit.cautionDeposit)}</Detail><Detail label="Unit service charge">{money(unit.serviceCharge)}</Detail>{agreement && <Detail label="Agreement deposit">{money(agreement.cautionDeposit)}</Detail>}</dl></Panel><Panel title="Rent obligations" description="Due amounts come from recorded agreement schedules.">{unit.workspace.schedules.length ? <><dl className="grid gap-4 sm:grid-cols-2"><Detail label="Due and unpaid">{money(outstanding.reduce((sum, item) => sum + Number(item.amount), 0))}</Detail><Detail label="Next due">{date(unit.workspace.schedules.find((item) => item.dueDate > today && item.status !== 'paid')?.dueDate)}</Detail></dl><p className={`mt-4 text-xs ${mutedClass}`}>Only recorded schedule entries are included; this is not a full account statement.</p></> : <Empty title="No payment schedule recorded" description="Contractual obligations appear here when a signed agreement has a rent schedule." />}</Panel></div><Panel title={copyText('workspace.recentTransactions')} description="Amounts received are recorded payment transactions, shown in naira from stored kobo.">{unit.workspace.transactions.length ? <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Recent unit transactions"><table className="w-full min-w-[620px] text-left text-sm"><thead className={`border-b border-zinc-200 text-xs ${mutedClass} dark:border-zinc-800`}><tr>{['Date', 'Type', 'Reference', 'Status', 'Amount'].map((label) => <th key={label} className="pb-3 pr-4 font-medium">{label}</th>)}</tr></thead><tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">{unit.workspace.transactions.map((transaction) => <tr key={transaction.id}><td className="py-3 pr-4">{date(transaction.paidAt || transaction.createdAt)}</td><td className="pr-4">{humanize(transaction.type)}</td><td className="pr-4">{transaction.reference || '—'}</td><td className="pr-4">{humanize(transaction.status)}</td><td className="tabular-nums">{money(Number(transaction.amount) / 100, transaction.currency || 'NGN')}</td></tr>)}</tbody></table></div> : <Empty title="No transactions linked to this unit" description="Payment activity will appear when transactions are recorded against this unit’s listing." />}</Panel></>}</TabsContent>
      <TabsContent value="marketplace" className="mt-6 space-y-5"><Panel title={copyText('sections.marketplaceListing')} description="Publication is managed independently from physical occupancy."><div className="flex flex-wrap items-center justify-between gap-3"><StateBadge tone={marketplace === 'Published' ? 'green' : 'neutral'}>{marketplace}</StateBadge>{unit.canManage && <Button size="sm" variant="outline" asChild><Link href={listingHref}>{listing ? 'Open listing management' : copyText('common.createListing')}<ArrowRight className="ml-2 h-4 w-4" /></Link></Button>}</div>{listing ? <dl className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4"><Detail label={copyText('common.title')}>{listing.title}</Detail><Detail label={copyText('operations.purpose')}>{humanize(listing.listingType)}</Detail><Detail label="Advertised price">{money(listing.price)}</Detail><Detail label="Published">{date(listing.publishedAt)}</Detail><Detail label={copyText('discovery.availableFrom2')}>{date(listing.availableFrom)}</Detail><Detail label={copyText('common.expires')}>{date(listing.expiresAt)}</Detail><Detail label={copyText('discovery.views')}>{listing.viewsCount.toLocaleString(regionTag)}</Detail><Detail label="Listing photos">{listing.imageCount}</Detail><Detail label={copyText('common.address')}>{[listing.address, listing.area, listing.state].filter(Boolean).join(', ')}</Detail></dl> : <Empty title="No marketplace listing" description="Create a draft from this unit. Approved media can be copied into the listing; internal photos stay private." action={unit.canManage && <TextLink href={listingHref}>Start a listing draft</TextLink>} />}</Panel>{listing && <UnitListingMedia listing={listing} orgId={orgId!} canManage={unit.canManage && listing.unitId === unit.id} onChange={refetch} />}{listing && <Panel title="Listing readiness" description="Checks mirror the current publication rules. The publish action runs server validation again."><div className="flex flex-wrap items-center gap-3"><strong className="text-2xl tabular-nums">{listing.readinessPercent}%</strong><span className={mutedClass}>of publication checks satisfied</span></div><div className="mt-4 h-1.5 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800" role="progressbar" aria-valuenow={listing.readinessPercent} aria-valuemin={0} aria-valuemax={100} aria-label="Listing readiness"><div className="h-full bg-emerald-800 dark:bg-emerald-400" style={{ width: `${listing.readinessPercent}%` }} /></div>{listing.readinessIssues.length ? <ul className="mt-4 space-y-2">{listing.readinessIssues.map((issue) => <li key={issue} className="flex items-start gap-2 text-sm"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />{issue}</li>)}</ul> : <p className="mt-4 flex items-center gap-2 text-sm text-emerald-800 dark:text-emerald-300"><CheckCircle2 className="h-4 w-4" />Recorded fields meet the visible publication checks.</p>}<div className="mt-5 flex flex-wrap items-center gap-3"><TextLink href={listingHref}>Edit listing details</TextLink>{unit.canManage && listing.status !== "active" && listing.status !== "deleted" && <Button size="sm" disabled={publishing || listing.readinessIssues.length > 0} onClick={() => void publish(listing.id)}>{publishing ? "Publishing…" : copyText('operations.publishListing')}</Button>}</div>{publishError && <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-300">{publishError}</p>}</Panel>}</TabsContent>
      <TabsContent value="maintenance" className="mt-6"><UnitMaintenance unit={unit} orgId={orgId!} onChange={refetch} /></TabsContent>
      <TabsContent value="documents" className="mt-6"><UnitDocuments unit={unit} orgId={orgId!} onChange={refetch} /></TabsContent>
      <TabsContent value="inspections" className="mt-6"><UnitInspections unit={unit} orgId={orgId!} onChange={refetch} /></TabsContent>
      <TabsContent value="viewings" className="mt-6"><Panel title="Viewings & appointments" description="Appointments explicitly linked to this unit.">{unit.workspace.viewings.length ? <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">{unit.workspace.viewings.map((viewing) => <li key={viewing.id} className="flex flex-wrap justify-between gap-3 py-4"><div><p className="text-sm font-medium">{viewing.title || humanize(viewing.appointmentType)}</p><p className={`mt-1 text-xs ${mutedClass}`}>{new Date(viewing.startAt).toLocaleString(regionTag, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Lagos' })} · {viewing.agent.fullName} · {humanize(viewing.meetingType)}</p></div><StateBadge>{humanize(viewing.status)}</StateBadge></li>)}</ul> : <Empty title="No viewings linked to this unit" description="Scheduled viewing records will appear when an agent links an appointment to this unit." />}</Panel></TabsContent>
      <TabsContent value="activity" className="mt-6"><Panel title={copyText('operations.unitActivity')} description="Recorded unit events from the building activity log. Formal audit records remain in the platform audit system.">{unit.workspace.activity.length ? <ol className="divide-y divide-zinc-200 dark:divide-zinc-800">{unit.workspace.activity.map((event) => <li key={event.id} className="grid gap-1 py-4 sm:grid-cols-[145px_1fr]"><time className={`text-xs ${mutedClass}`}>{new Date(event.createdAt).toLocaleString(regionTag, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Lagos' })}</time><div><p className="text-sm font-medium">{event.summary}</p><p className={`mt-1 text-xs ${mutedClass}`}>{event.actorName || copyText('navigation.system')} · {humanize(event.action)}</p></div></li>)}</ol> : <Empty title="No unit activity recorded yet" description="Changes made through linked unit workflows will appear here when they create an activity entry." />}</Panel></TabsContent>
    </Tabs>
    <AlertDialog open={archiveOpen} onOpenChange={(open) => { if (!acting) setArchiveOpen(open); }}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{copyText('workspace.archiveUnit')} {unit.unitNumber}?</AlertDialogTitle><AlertDialogDescription>This makes the unit unavailable and suspends its active listing. Historical records remain accessible.</AlertDialogDescription></AlertDialogHeader>{actionError && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{actionError}</p>}<div className="flex justify-end gap-2"><AlertDialogCancel disabled={acting}>{copyText('common.cancel')}</AlertDialogCancel><AlertDialogAction disabled={acting} onClick={(event) => { event.preventDefault(); void archive(); }}>{acting ? 'Archiving…' : copyText('workspace.archiveUnit')}</AlertDialogAction></div></AlertDialogContent></AlertDialog>
  </div>;
}
