'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Building2, DoorOpen, MapPin, Users, Wrench } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useActiveOrganizationId } from '@/contexts/ActiveOrganizationContext';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ESTATE_MANAGER_NAVIGATION } from '@/lib/navigation';
import { ErrorPanel, LoadingPanel, StatusPill, formatNaira, titleCase } from '@/components/estate-portfolio/primitives';
import type { BuildingDetailResponse } from '@/components/estate-portfolio/types';

export default function BuildingDetailPage() {
  const params = useParams<{ buildingId: string }>();
  const { orgId } = useActiveOrganizationId();
  const [payload, setPayload] = useState<BuildingDetailResponse['data'] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!orgId || !params.buildingId) return;
    let cancelled = false;
    fetch(`/api/orgs/${orgId}/buildings/${params.buildingId}`, { cache: 'no-store' })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || 'Could not load the building.');
        return body as BuildingDetailResponse;
      })
      .then((body) => { if (!cancelled) setPayload(body.data); })
      .catch((reason: Error) => { if (!cancelled) setError(reason.message); });
    return () => { cancelled = true; };
  }, [orgId, params.buildingId]);

  return (
    <DashboardShell navigation={ESTATE_MANAGER_NAVIGATION} userRole="estate_manager" userName="Manager">
      <main className="mx-auto w-full max-w-6xl space-y-6">
        <Link href="/dashboard/estate-manager/portfolio?tab=buildings" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Back to buildings</Link>
        {error ? <ErrorPanel message={error} onRetry={() => window.location.reload()} /> : !payload ? <LoadingPanel rows={6} /> : <>
          <header className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex gap-3"><span className="grid h-11 w-11 place-items-center rounded-xl border border-primary/20 bg-primary/10 text-primary"><Building2 className="h-5 w-5" /></span><div><div className="flex flex-wrap items-center gap-2"><h1 className="text-2xl font-semibold tracking-tight text-foreground">{payload.building.name}</h1><StatusPill value={payload.building.operationalStatus} /></div><p className="mt-1 font-mono text-xs text-muted-foreground">{payload.building.reference}</p><p className="mt-2 flex items-center gap-1.5 text-sm text-muted-foreground"><MapPin className="h-4 w-4" />{[payload.building.houseNumber, payload.building.streetAddress, payload.building.city, payload.building.state].filter(Boolean).join(', ') || 'Address not set'}</p></div></div>
            <Link href="/dashboard/estate-manager/portfolio?tab=units" className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-[var(--accent2)]"><DoorOpen className="h-4 w-4" /> Manage units</Link>
          </header>
          <section className="grid grid-cols-2 gap-3 md:grid-cols-4"><Metric icon={DoorOpen} label="Units" value={payload.metrics.totalUnits} /><Metric icon={Users} label="Occupied" value={payload.metrics.occupiedUnits} /><Metric icon={Wrench} label="Maintenance" value={payload.metrics.maintenanceUnits} /><Metric icon={Building2} label="Expected rent" value={formatNaira(payload.metrics.expectedMonthlyRent, true)} /></section>
          <section className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(280px,.6fr)]"><div className="overflow-hidden rounded-xl border border-border bg-card"><div className="border-b border-border px-5 py-4"><h2 className="text-sm font-semibold text-foreground">Unit inventory</h2><p className="mt-1 text-xs text-muted-foreground">Current occupancy and operating status.</p></div><div className="divide-y divide-border">{payload.building.units.length === 0 ? <p className="px-5 py-10 text-center text-sm text-muted-foreground">No units have been registered yet.</p> : payload.building.units.map((unit) => <div key={unit.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"><div><p className="text-sm font-semibold text-foreground">{unit.unitNumber}</p><p className="mt-0.5 text-xs text-muted-foreground">{titleCase(unit.type)} · {formatNaira(unit.rent)}</p></div><StatusPill value={unit.occupancy} /></div>)}</div></div><aside className="space-y-4 rounded-xl border border-border bg-card p-5"><h2 className="text-sm font-semibold text-foreground">Building details</h2><dl className="space-y-3 text-sm"><Row label="Category" value={titleCase(payload.building.category)} /><Row label="Floors" value={String(payload.building.floors)} /><Row label="Condition" value={titleCase(payload.building.condition)} /><Row label="Open maintenance" value={String(payload.metrics.openMaintenance)} /></dl></aside></section>
        </>}
      </main>
    </DashboardShell>
  );
}

function Metric({ icon: Icon, label, value }: { icon: typeof Building2; label: string; value: string | number }) { return <div className="rounded-xl border border-border bg-card p-4"><Icon className="h-4 w-4 text-muted-foreground" /><p className="mt-3 font-mono text-2xl font-semibold tabular-nums text-foreground">{value}</p><p className="mt-1 text-xs text-muted-foreground">{label}</p></div>; }
function Row({ label, value }: { label: string; value: string }) { return <div className="flex items-center justify-between gap-4"><dt className="text-muted-foreground">{label}</dt><dd className="font-medium text-foreground">{value}</dd></div>; }
