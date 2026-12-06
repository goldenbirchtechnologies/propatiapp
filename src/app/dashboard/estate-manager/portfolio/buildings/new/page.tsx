'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Building2, Check, Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useActiveOrganization, useActiveOrganizationId } from '@/contexts/ActiveOrganizationContext';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ESTATE_MANAGER_NAVIGATION } from '@/lib/navigation';
import { fieldClass, labelClass, primaryButtonClass, secondaryButtonClass } from '@/components/estate-portfolio/primitives';

export default function NewBuildingPage() {
  const router = useRouter();
  const { organization } = useActiveOrganization();
  const { orgId } = useActiveOrganizationId();
  const [name, setName] = useState('');
  const [streetAddress, setStreetAddress] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [floors, setFloors] = useState('');
  const [expectedUnits, setExpectedUnits] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!orgId) return setError('Select an organisation before adding a building.');
    setSaving(true);
    setError(null);
    try {
      const response = await fetch(`/api/orgs/${orgId}/buildings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          streetAddress: streetAddress || undefined,
          city: city || undefined,
          state: state || undefined,
          floors: Number(floors || 0),
          expectedUnits: Number(expectedUnits || 0),
          category: 'residential',
          purpose: 'residential',
          operationalStatus: 'operational',
          units: [],
        }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Could not create the building.');
      router.push(`/dashboard/estate-manager/portfolio/buildings/${payload.data?.id || payload.building?.id}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not create the building.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <DashboardShell navigation={ESTATE_MANAGER_NAVIGATION} userRole="estate_manager" userName="Manager">
      <main className="mx-auto w-full max-w-3xl space-y-6">
        <Link href="/dashboard/estate-manager/portfolio" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Back to portfolio
        </Link>
        <div>
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl border border-primary/20 bg-primary/10 text-primary"><Building2 className="h-5 w-5" /></span>
            <div><h1 className="text-2xl font-semibold tracking-tight text-foreground">Add building</h1><p className="text-sm text-muted-foreground">Register a physical property for {organization?.name || 'your organisation'}.</p></div>
          </div>
        </div>
        <form onSubmit={submit} className="space-y-6 rounded-xl border border-border bg-card p-6">
          {error && <div role="alert" className="rounded-lg border border-red-500/25 bg-red-500/5 px-3 py-2 text-sm text-red-700 dark:text-red-300">{error}</div>}
          <section className="space-y-4">
            <div><h2 className="text-sm font-semibold text-foreground">Identity and location</h2><p className="mt-1 text-xs text-muted-foreground">The reference is generated automatically after you save.</p></div>
            <label className={labelClass}>Building name<input required value={name} onChange={(event) => setName(event.target.value)} className={fieldClass} placeholder="e.g. Cedar Court" /></label>
            <label className={labelClass}>Street address<input value={streetAddress} onChange={(event) => setStreetAddress(event.target.value)} className={fieldClass} placeholder="12 Admiralty Way" /></label>
            <div className="grid gap-4 sm:grid-cols-2"><label className={labelClass}>City<input value={city} onChange={(event) => setCity(event.target.value)} className={fieldClass} placeholder="Lagos" /></label><label className={labelClass}>State<input value={state} onChange={(event) => setState(event.target.value)} className={fieldClass} placeholder="Lagos" /></label></div>
          </section>
          <section className="space-y-4 border-t border-border pt-5">
            <div><h2 className="text-sm font-semibold text-foreground">Structure</h2><p className="mt-1 text-xs text-muted-foreground">You can add or generate individual units from the Units tab.</p></div>
            <div className="grid gap-4 sm:grid-cols-2"><label className={labelClass}>Floors<input type="number" min="0" value={floors} onChange={(event) => setFloors(event.target.value)} className={fieldClass} placeholder="0" /></label><label className={labelClass}>Expected units<input type="number" min="0" value={expectedUnits} onChange={(event) => setExpectedUnits(event.target.value)} className={fieldClass} placeholder="0" /></label></div>
          </section>
          <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-5"><Link href="/dashboard/estate-manager/portfolio" className={secondaryButtonClass}>Cancel</Link><button type="submit" disabled={saving} className={primaryButtonClass}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} {saving ? 'Saving…' : 'Create building'}</button></div>
        </form>
      </main>
    </DashboardShell>
  );
}
