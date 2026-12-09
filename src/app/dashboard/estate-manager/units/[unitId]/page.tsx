'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useActiveOrganizationId } from '@/contexts/ActiveOrganizationContext';
import { fieldClass, labelClass, primaryButtonClass, secondaryButtonClass } from '@/components/estate-portfolio/primitives';
import { useUnit } from '@/hooks/useUnits';
import { useOrganizationTickets } from '@/hooks/useOrganizationTickets';
import { useAgreementsByListing } from '@/hooks/useAgreements';
import { useToast } from '@/hooks/use-toast';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { ESTATE_MANAGER_NAVIGATION } from '@/lib/navigation';
import { NoOrgState } from '@/components/organizations/NoOrgState';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { StatusBadge } from '@/components/ui';
import { Skeleton } from '@/components/ui/skeleton';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Home,
  Building2,
  MapPin,
  ArrowLeft,
  Wrench,
  Users,
  FileText,
  Calendar,
  DollarSign,
  BedDouble,
  Bath,
  Square,
  RefreshCw,
} from 'lucide-react';
import Link from 'next/link';

const statusConfig: Record<string, { label: string; className: string }> = {
  AVAILABLE: { label: 'Available', className: 'tag-green' },
  RENTED: { label: 'Rented', className: 'tag-blue' },
  MAINTENANCE: { label: 'Maintenance', className: 'tag-amber' },
  UNAVAILABLE: { label: 'Unavailable', className: 'tag-red' },
};

const occupancyConfig: Record<string, { label: string; className: string }> = {
  VACANT: { label: 'Vacant', className: 'tag-gray' },
  OCCUPIED: { label: 'Occupied', className: 'tag-green' },
  NOTICE_GIVEN: { label: 'Notice Given', className: 'tag-amber' },
};

const priorityConfig: Record<string, { label: string; className: string }> = {
  low: { label: 'Low', className: 'tag-gray' },
  medium: { label: 'Medium', className: 'tag-blue' },
  high: { label: 'High', className: 'tag-amber' },
  urgent: { label: 'Urgent', className: 'tag-red' },
};

export default function UnitDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { toast } = useToast();
  const unitId = params.unitId as string;

  const { orgId, loading: orgsLoading } = useActiveOrganizationId();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [photoError, setPhotoError] = useState('');
  const [uploading, setUploading] = useState(false);
  useEffect(() => { setEditing(new URLSearchParams(window.location.search).get('edit') === '1'); }, []);

  const {
    data: unitData,
    isLoading: unitLoading,
    error: unitError,
    refetch: refetchUnit,
  } = useUnit(orgId || '', unitId);

  const {
    data: ticketsData,
    isLoading: ticketsLoading,
    error: ticketsError,
    refetch: refetchTickets,
  } = useOrganizationTickets(
    orgId || '',
    unitData?.data?.listingId ? { listingId: unitData.data.listingId, limit: 20 } : undefined,
    !!orgId && !!unitData?.data?.listingId
  );

  const {
    data: agreementsData,
    isLoading: agreementsLoading,
    error: agreementsError,
    refetch: refetchAgreements,
  } = useAgreementsByListing(unitData?.data?.listingId || '', !!unitData?.data?.listingId);

  const loading = orgsLoading || unitLoading;
  const error = unitError;

  const unit = unitData?.data;
  const tickets = ticketsData?.data || [];
  const agreements = agreementsData?.data || [];

  const handleRetry = async () => {
    try {
      await refetchUnit();
      if (unit?.listingId) {
        await refetchTickets();
        await refetchAgreements();
      }
      toast({ title: 'Success', description: 'Data refreshed' });
    } catch {
      toast({ title: 'Error', description: 'Failed to refresh data', variant: 'destructive' });
    }
  };

  async function addPhoto(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!orgId) return; const formElement = event.currentTarget; const file = new FormData(formElement).get('photo'); if (!(file instanceof File) || !file.size) return;
    setUploading(true); setPhotoError('');
    try {
      const form = new FormData(); form.set('file', file); form.set('resourceType', 'image');
      const upload = await fetch(`/api/orgs/${orgId}/buildings/uploads`, { method: 'POST', body: form }); const payload = await upload.json(); if (!upload.ok) throw new Error(payload.error);
      const response = await fetch(`/api/orgs/${orgId}/units/${unitId}/images`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: payload.data.url, publicId: payload.data.publicId || undefined }) }); const result = await response.json(); if (!response.ok) throw new Error(result.error);
      formElement.reset(); await refetchUnit();
    } catch (e) { setPhotoError(e instanceof Error ? e.message : 'Could not upload photo.'); } finally { setUploading(false); }
  }

  async function saveUnit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!orgId) return; const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) || '').trim();
    setSaving(true); setSaveError('');
    try {
      const response = await fetch(`/api/orgs/${orgId}/units/${unitId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ unitNumber: value('unitNumber'), floor: value('floor') ? Number(value('floor')) : null, unitCategory: value('unitCategory'), bedrooms: Number(value('bedrooms')), bathrooms: Number(value('bathrooms')), sizeSqm: value('sizeSqm') ? Number(value('sizeSqm')) : null, rent: Number(value('rent')), status: value('status'), occupancy: value('occupancy'), occupancyState: value('occupancyState') }) });
      const result = await response.json(); if (!response.ok) throw new Error(result.error || 'Could not save unit.'); await refetchUnit(); setEditing(false);
    } catch (e) { setSaveError(e instanceof Error ? e.message : 'Could not save unit.'); } finally { setSaving(false); }
  }

  if (!orgsLoading && !orgId) {
    return <DashboardShell navigation={ESTATE_MANAGER_NAVIGATION} userRole="estate_manager" userName="Estate Manager"><NoOrgState title="No organisation selected" description="Select or create an organisation to view its units." actionLabel="Create organisation" actionHref="/dashboard/estate-manager/organizations/new" /></DashboardShell>;
  }

  if (loading) {
    return (
      <DashboardShell navigation={ESTATE_MANAGER_NAVIGATION} userRole="estate_manager" userName="Estate Manager" userAvatar={undefined}>
        <ErrorBoundary>
        <div className="space-y-6">
          <div className="flex items-center gap-4">
            <Skeleton className="h-10 w-10 rounded-lg" />
            <div className="space-y-2">
              <Skeleton className="h-8 w-64" />
              <Skeleton className="h-4 w-96" />
            </div>
          </div>
          <div className="grid gap-6 md:grid-cols-2">
            <Skeleton className="h-80 rounded-xl" />
            <Skeleton className="h-80 rounded-xl" />
          </div>
          <Skeleton className="h-64 rounded-xl" />
        </div>
        </ErrorBoundary>
      </DashboardShell>
    );
  }

  if (error || !unit) {
    return (
      <DashboardShell navigation={ESTATE_MANAGER_NAVIGATION} userRole="estate_manager" userName="Estate Manager" userAvatar={undefined}>
        <ErrorBoundary>
        <div className="space-y-6">
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="sm" onClick={() => router.back()}>
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back
            </Button>
            <div>
              <h1 className="text-2xl font-semibold tracking-tight" style={{ color: 'var(--text)' }}>
                Unit Details
              </h1>
            </div>
          </div>
          <div className="glass-card border-red-500/30 bg-red-500/5">
            <div className="p-6 flex flex-col items-center justify-center py-12 text-center">
              <Building2 className="h-12 w-12 mb-4" style={{ color: 'var(--muted)' }} />
              <p className="font-medium" style={{ color: 'var(--text)' }}>Unable to load unit details</p>
              <p className="text-sm mt-1 mb-4" style={{ color: 'var(--muted)' }}>
                {error instanceof Error ? error.message : 'Unit not found or access denied.'}
              </p>
              <div className="flex gap-3">
                <Button variant="outline" onClick={handleRetry}>
                  <RefreshCw className="h-4 w-4 mr-2" />
                  Retry
                </Button>
                <Button asChild>
                  <Link href="/dashboard/estate-manager/portfolio">
                    <ArrowLeft className="h-4 w-4 mr-2" />
                    Back to Portfolio
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        </div>
        </ErrorBoundary>
      </DashboardShell>
    );
  }

  const breadcrumbs = [
    { label: 'Home', href: '/dashboard/estate-manager' },
    { label: 'Portfolio', href: '/dashboard/estate-manager/portfolio' },
    { label: 'Units', href: '/dashboard/estate-manager/units' },
    { label: `${unit.buildingName || ''} ${unit.unitNumber}` },
  ];

  return (
    <DashboardShell navigation={ESTATE_MANAGER_NAVIGATION} userRole="estate_manager" userName="Estate Manager" userAvatar={undefined}>
      <ErrorBoundary>
      <div className="space-y-6">
        {/* Breadcrumbs */}
        <nav className="flex items-center gap-2 text-sm" aria-label="Breadcrumb">
          <ol className="flex items-center gap-2">
            {breadcrumbs.map((item, index) => (
              <li key={index} className="flex items-center gap-2">
                {index > 0 && <span style={{ color: 'var(--muted)' }}>/</span>}
                {item.href ? (
                  <Link
                    href={item.href}
                    className="transition-colors"
                    style={{ color: 'var(--muted)' }}
                  >
                    {item.label}
                  </Link>
                ) : (
                  <span className="font-medium" style={{ color: 'var(--text)' }}>
                    {item.label}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </nav>

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-4">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight" style={{ color: 'var(--text)' }}>
                {unit.buildingName ? `${unit.buildingName} — ` : ''}
                Unit {unit.unitNumber}
              </h1>
              <p className="flex items-center gap-1 mt-1" style={{ color: 'var(--muted)' }}>
                <MapPin className="h-4 w-4" />
                {unit.listing?.address || 'No address linked'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge className={statusConfig[unit.status]?.className || 'tag-gray'}>
              {statusConfig[unit.status]?.label || unit.status}
            </Badge>
            <Badge className={occupancyConfig[unit.occupancy]?.className || 'tag-gray'}>
              {occupancyConfig[unit.occupancy]?.label || unit.occupancy}
            </Badge>
          </div>
        </div>

        <div><button type="button" className={secondaryButtonClass} onClick={() => setEditing(!editing)}>{editing ? 'Close editor' : 'Edit unit'}</button></div>
        {editing && <form onSubmit={saveUnit} className="space-y-4 rounded-lg border border-border bg-card p-5"><h2 className="font-semibold">Edit unit</h2>{saveError && <p role="alert" className="text-sm text-red-700">{saveError}</p>}<div className="grid gap-4 sm:grid-cols-2">
          <label><span className={labelClass}>Unit number</span><input name="unitNumber" required defaultValue={unit.unitNumber} className={fieldClass} /></label><label><span className={labelClass}>Category</span><input name="unitCategory" required defaultValue={unit.unitCategory || unit.type} className={fieldClass} /></label><label><span className={labelClass}>Floor</span><input name="floor" type="number" min="-10" max="200" defaultValue={unit.floor ?? ''} className={fieldClass} /></label><label><span className={labelClass}>Size (m²)</span><input name="sizeSqm" type="number" min="0.01" step="0.01" defaultValue={unit.sizeSqm ?? ''} className={fieldClass} /></label><label><span className={labelClass}>Bedrooms</span><input name="bedrooms" type="number" min="0" max="50" required defaultValue={unit.bedrooms} className={fieldClass} /></label><label><span className={labelClass}>Bathrooms</span><input name="bathrooms" type="number" min="0" max="50" required defaultValue={unit.bathrooms} className={fieldClass} /></label><label><span className={labelClass}>Rent (₦)</span><input name="rent" type="number" min="0" step="0.01" required defaultValue={unit.rent} className={fieldClass} /></label><label><span className={labelClass}>Operational status</span><select name="status" defaultValue={unit.status} className={fieldClass}>{['AVAILABLE', 'RENTED', 'MAINTENANCE', 'UNAVAILABLE'].map((v) => <option key={v}>{v}</option>)}</select></label><label><span className={labelClass}>Occupancy</span><select name="occupancy" defaultValue={unit.occupancy} className={fieldClass}>{['VACANT', 'OCCUPIED', 'NOTICE_GIVEN'].map((v) => <option key={v}>{v}</option>)}</select></label><label><span className={labelClass}>Availability state</span><select name="occupancyState" defaultValue={unit.occupancyState} className={fieldClass}>{['vacant', 'occupied', 'reserved', 'available', 'checked_in', 'checked_out', 'cleaning', 'partially_occupied', 'fully_occupied', 'under_maintenance', 'leased', 'out_of_service'].map((v) => <option key={v}>{v}</option>)}</select></label></div><div className="flex justify-end gap-2"><button type="button" className={secondaryButtonClass} onClick={() => setEditing(false)}>Cancel</button><button disabled={saving} className={primaryButtonClass}>{saving ? 'Saving...' : 'Save changes'}</button></div></form>}
        <section className="rounded-lg border border-border bg-card p-5"><h2 className="font-semibold">Unit photos</h2><p className="mt-1 text-sm text-muted-foreground">Photos are copied to new marketplace listings for this unit.</p><form onSubmit={addPhoto} className="mt-3 flex flex-wrap items-end gap-3"><label className="text-sm">Choose a photo<input name="photo" type="file" accept="image/jpeg,image/png,image/webp" required className="mt-2 block max-w-full text-sm" /></label><button className={secondaryButtonClass} disabled={uploading}>{uploading ? 'Uploading...' : 'Add photo'}</button></form>{photoError && <p role="alert" className="mt-2 text-sm text-red-700">{photoError}</p>}<ul className="mt-3 flex flex-wrap gap-3 text-sm">{(unit.images || []).map((image: { id: string; url: string }, i: number) => <li key={image.id}><a href={image.url} target="_blank" rel="noreferrer" className="text-primary underline">Photo {i + 1}</a></li>)}</ul></section>
        <Tabs defaultValue="overview" className="w-full">
          <TabsList>
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="maintenance">
              Maintenance
              {tickets.length > 0 && (
                <span className="ml-2 rounded-full px-2 py-0.5 text-xs" style={{ background: 'var(--accent-bg)', color: 'var(--accent)' }}>
                  {tickets.length}
                </span>
              )}
            </TabsTrigger>
            <TabsTrigger value="tenants">
              Tenants
              {agreements.length > 0 && (
                <span className="ml-2 rounded-full px-2 py-0.5 text-xs" style={{ background: 'var(--accent-bg)', color: 'var(--accent)' }}>
                  {agreements.length}
                </span>
              )}
            </TabsTrigger>
          </TabsList>

          {/* Overview */}
          <TabsContent value="overview" className="space-y-6 mt-6">
            <div className="grid gap-6 md:grid-cols-2">
              <div className="glass-card">
                <div className="px-6 py-5 border-b border-zinc-200 dark:border-white/[0.08]">
                  <h3 className="text-lg font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
                    <Building2 className="h-5 w-5" style={{ color: 'var(--accent)' }} />
                    Unit Information
                  </h3>
                </div>
                <div className="p-6 space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-sm" style={{ color: 'var(--muted)' }}>Building</p>
                      <p className="font-medium" style={{ color: 'var(--text)' }}>{unit.buildingName || '—'}</p>
                    </div>
                    <div>
                      <p className="text-sm" style={{ color: 'var(--muted)' }}>Unit Number</p>
                      <p className="font-medium" style={{ color: 'var(--text)' }}>{unit.unitNumber}</p>
                    </div>
                    <div>
                      <p className="text-sm" style={{ color: 'var(--muted)' }}>Type</p>
                      <p className="font-medium" style={{ color: 'var(--text)' }}>{unit.type}</p>
                    </div>
                    <div>
                      <p className="text-sm" style={{ color: 'var(--muted)' }}>Status</p>
                      <Badge className={statusConfig[unit.status]?.className || 'tag-gray'}>
                        {statusConfig[unit.status]?.label || unit.status}
                      </Badge>
                    </div>
                  </div>
                  <Separator />
                  <div className="grid grid-cols-3 gap-4">
                    <div className="flex flex-col items-center gap-1 p-3 rounded-lg" style={{ background: 'var(--surface-elevated)' }}>
                      <BedDouble className="h-5 w-5" style={{ color: 'var(--accent)' }} />
                      <span className="text-xs" style={{ color: 'var(--muted)' }}>Bedrooms</span>
                      <span className="text-lg font-bold" style={{ color: 'var(--text)' }}>{unit.bedrooms}</span>
                    </div>
                    <div className="flex flex-col items-center gap-1 p-3 rounded-lg" style={{ background: 'var(--surface-elevated)' }}>
                      <Bath className="h-5 w-5" style={{ color: 'var(--accent)' }} />
                      <span className="text-xs" style={{ color: 'var(--muted)' }}>Bathrooms</span>
                      <span className="text-lg font-bold" style={{ color: 'var(--text)' }}>{unit.bathrooms}</span>
                    </div>
                    <div className="flex flex-col items-center gap-1 p-3 rounded-lg" style={{ background: 'var(--surface-elevated)' }}>
                      <Square className="h-5 w-5" style={{ color: 'var(--accent)' }} />
                      <span className="text-xs" style={{ color: 'var(--muted)' }}>Size (sqm)</span>
                      <span className="text-lg font-bold" style={{ color: 'var(--text)' }}>{unit.sizeSqm ? Number(unit.sizeSqm).toLocaleString() : '—'}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="glass-card">
                <div className="px-6 py-5 border-b border-zinc-200 dark:border-white/[0.08]">
                  <h3 className="text-lg font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
                    <DollarSign className="h-5 w-5" style={{ color: 'var(--accent)' }} />
                    Financial Details
                  </h3>
                </div>
                <div className="p-6 space-y-4">
                  <div>
                    <p className="text-sm" style={{ color: 'var(--muted)' }}>Monthly Rent</p>
                    <p className="text-2xl font-bold" style={{ color: 'var(--text)' }}>
                      ₦{Number(unit.rent).toLocaleString()}
                    </p>
                  </div>
                  {unit.cautionDeposit && (
                    <div>
                      <p className="text-sm" style={{ color: 'var(--muted)' }}>Caution Deposit</p>
                      <p className="font-medium" style={{ color: 'var(--text)' }}>
                        ₦{Number(unit.cautionDeposit).toLocaleString()}
                      </p>
                    </div>
                  )}
                  {unit.serviceCharge && (
                    <div>
                      <p className="text-sm" style={{ color: 'var(--muted)' }}>Service Charge</p>
                      <p className="font-medium" style={{ color: 'var(--text)' }}>
                        ₦{Number(unit.serviceCharge).toLocaleString()}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {unit.currentTenant && (
              <div className="glass-card">
                <div className="px-6 py-5 border-b border-zinc-200 dark:border-white/[0.08]">
                  <h3 className="text-lg font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
                    <Users className="h-5 w-5" style={{ color: 'var(--accent)' }} />
                    Current Tenant
                  </h3>
                </div>
                <div className="p-6">
                  <div className="grid gap-4 md:grid-cols-3">
                    <div>
                      <p className="text-sm" style={{ color: 'var(--muted)' }}>Name</p>
                      <p className="font-medium" style={{ color: 'var(--text)' }}>{unit.currentTenant.fullName}</p>
                    </div>
                    <div>
                      <p className="text-sm" style={{ color: 'var(--muted)' }}>Email</p>
                      <p className="font-medium" style={{ color: 'var(--text)' }}>{unit.currentTenant.email}</p>
                    </div>
                    <div>
                      <p className="text-sm" style={{ color: 'var(--muted)' }}>Phone</p>
                      <p className="font-medium" style={{ color: 'var(--text)' }}>{unit.currentTenant.phone || '—'}</p>
                    </div>
                  </div>
                  {unit.leaseStartDate && unit.leaseEndDate && (
                    <div className="grid gap-4 md:grid-cols-2 mt-4 pt-4" style={{ borderTop: '1px solid var(--border)' }}>
                      <div>
                        <p className="text-sm" style={{ color: 'var(--muted)' }}>Lease Start</p>
                        <p className="font-medium" style={{ color: 'var(--text)' }}>
                          {new Date(unit.leaseStartDate).toLocaleDateString('en-NG')}
                        </p>
                      </div>
                      <div>
                        <p className="text-sm" style={{ color: 'var(--muted)' }}>Lease End</p>
                        <p className="font-medium" style={{ color: 'var(--text)' }}>
                          {new Date(unit.leaseEndDate).toLocaleDateString('en-NG')}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </TabsContent>

          {/* Maintenance History */}
          <TabsContent value="maintenance" className="mt-6">
            <div className="glass-card">
              <div className="px-6 py-5 border-b border-zinc-200 dark:border-white/[0.08] flex flex-row items-center justify-between">
                <h3 className="text-lg font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
                  <Wrench className="h-5 w-5" style={{ color: 'var(--accent)' }} />
                  Maintenance History
                </h3>
                <Button size="sm" asChild>
                  <Link href="/dashboard/estate-manager/maintenance">Create Ticket</Link>
                </Button>
              </div>
              <div className="p-6">
                {ticketsLoading ? (
                  <div className="space-y-3">
                    {[...Array(3)].map((_, i) => (
                      <Skeleton key={i} className="h-16 w-full rounded-lg" />
                    ))}
                  </div>
                ) : ticketsError ? (
                  <div className="flex flex-col items-center justify-center py-8">
                    <p className="text-sm mb-3" style={{ color: 'var(--muted)' }}>Failed to load maintenance history</p>
                    <Button variant="outline" size="sm" onClick={() => refetchTickets()}>
                      <RefreshCw className="h-4 w-4 mr-2" />
                      Retry
                    </Button>
                  </div>
                ) : tickets.length > 0 ? (
                  <div className="space-y-3">
                    {tickets.map((ticket) => (
                      <div
                        key={ticket.id}
                        className="flex items-center justify-between p-4 rounded-lg border transition hover:shadow-none"
                        style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}
                      >
                        <div className="flex-1 min-w-0">
                          <Link
                            href={`/dashboard/estate-manager/maintenance/${ticket.id}`}
                            className="font-medium hover:underline block truncate"
                            style={{ color: 'var(--text)' }}
                          >
                            {ticket.title}
                          </Link>
                          <p className="text-sm mt-1" style={{ color: 'var(--muted)' }}>
                            {ticket.category} • {new Date(ticket.createdAt).toLocaleDateString('en-NG')}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 ml-4">
                          <Badge className={priorityConfig[ticket.priority]?.className || 'tag-gray'}>
                            {priorityConfig[ticket.priority]?.label || ticket.priority}
                          </Badge>
                          <Badge className={ticket.status === 'open' ? 'tag-red' : ticket.status === 'resolved' || ticket.status === 'closed' ? 'tag-green' : 'tag-blue'}>
                            {ticket.status.replace('_', ' ')}
                          </Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-12">
                    <Wrench className="h-12 w-12 mx-auto mb-3" style={{ color: 'var(--muted)' }} />
                    <p style={{ color: 'var(--muted)' }}>No maintenance history</p>
                  </div>
                )}
              </div>
            </div>
          </TabsContent>

          {/* Tenant History */}
          <TabsContent value="tenants" className="mt-6">
            <div className="glass-card">
              <div className="px-6 py-5 border-b border-zinc-200 dark:border-white/[0.08]">
                <h3 className="text-lg font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
                  <Users className="h-5 w-5" style={{ color: 'var(--accent)' }} />
                  Tenant History
                </h3>
              </div>
              <div className="p-6">
                {agreementsLoading ? (
                  <div className="space-y-3">
                    {[...Array(3)].map((_, i) => (
                      <Skeleton key={i} className="h-16 w-full rounded-lg" />
                    ))}
                  </div>
                ) : agreementsError ? (
                  <div className="flex flex-col items-center justify-center py-8">
                    <p className="text-sm mb-3" style={{ color: 'var(--muted)' }}>Failed to load tenant history</p>
                    <Button variant="outline" size="sm" onClick={() => refetchAgreements()}>
                      <RefreshCw className="h-4 w-4 mr-2" />
                      Retry
                    </Button>
                  </div>
                ) : agreements.length > 0 ? (
                  <div className="space-y-3">
                    {agreements.map((agreement) => (
                      <div
                        key={agreement.id}
                        className="flex items-center justify-between p-4 rounded-lg border transition hover:shadow-none"
                        style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}
                      >
                        <div className="flex-1 min-w-0">
                          <p className="font-medium" style={{ color: 'var(--text)' }}>
                            {agreement.tenant?.fullName || 'Unknown Tenant'}
                          </p>
                          <p className="text-sm mt-1" style={{ color: 'var(--muted)' }}>
                            {agreement.type} • {agreement.status.replace('_', ' ')}
                          </p>
                          <p className="text-xs mt-1" style={{ color: 'var(--muted)' }}>
                            {agreement.startDate ? new Date(agreement.startDate).toLocaleDateString('en-NG') : '—'}
                            {agreement.endDate ? ` — ${new Date(agreement.endDate).toLocaleDateString('en-NG')}` : ''}
                          </p>
                        </div>
                        <div className="ml-4">
                          <span className={`tag tag-${agreement.status === 'fully_signed' || agreement.status === 'active' ? 'green' : agreement.status === 'terminated' || agreement.status === 'expired' ? 'red' : 'amber'}`}>
                            {agreement.status.replace('_', ' ')}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-12">
                    <Users className="h-12 w-12 mx-auto mb-3" style={{ color: 'var(--muted)' }} />
                    <p style={{ color: 'var(--muted)' }}>No tenant history</p>
                  </div>
                )}
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </div>
      </ErrorBoundary>
    </DashboardShell>
  );
}
