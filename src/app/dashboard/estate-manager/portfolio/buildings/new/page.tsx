'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useActiveOrganization, useActiveOrganizationId } from '@/contexts/ActiveOrganizationContext';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ESTATE_MANAGER_NAVIGATION } from '@/lib/navigation';
import { fieldClass, labelClass, primaryButtonClass, secondaryButtonClass } from '@/components/estate-portfolio/primitives';

export default function NewBuildingPage() {
  const router = useRouter();
  const { organization } = useActiveOrganization();
  const { orgId } = useActiveOrganizationId();
  const [estates, setEstates] = useState<Array<{ id: string; title: string }>>([]);
  const [managers, setManagers] = useState<Array<{ id: string; name: string }>>([]);
  const [directoryError, setDirectoryError] = useState('');
  useEffect(() => {
    if (!orgId) return; let cancelled = false; setDirectoryError('');
    Promise.all([fetch(`/api/orgs/${orgId}/listings?limit=100`), fetch(`/api/orgs/${orgId}/members?limit=100&status=active`)]).then(async ([a, b]) => { if (!a.ok || !b.ok) throw new Error('Could not load the optional estate and manager choices.'); const listings = await a.json(); const members = await b.json(); if (!cancelled) { setEstates((listings.data || []).filter((item: { listing: { unit?: unknown } }) => !item.listing.unit).map((item: { listing: { id: string; title: string } }) => item.listing)); setManagers((members.data || []).filter((m: { role: string; user: unknown }) => m.role === 'manager' && m.user).map((m: { user: { id: string; fullName: string | null; email: string } }) => ({ id: m.user.id, name: m.user.fullName || m.user.email }))); } }).catch((e) => { if (!cancelled) setDirectoryError(e.message); });
    return () => { cancelled = true; };
  }, [orgId]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [key] = useState(() => crypto.randomUUID());

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!orgId) return setError('Select an organisation before adding a building.');
    const form = new FormData(event.currentTarget);
    const action = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value');
    const value = (name: string) => String(form.get(name) || '').trim();
    const number = (name: string) => value(name) ? Number(value(name)) : undefined;
    if (Boolean(value('latitude')) !== Boolean(value('longitude'))) return setError('Enter both latitude and longitude, or leave both blank.');
    setSaving(true); setError(null);
    try {
      const response = await fetch(`/api/orgs/${orgId}/buildings`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idempotencyKey: key, name: value('name'), category: value('category'), purpose: value('purpose'), description: value('description'), streetAddress: value('streetAddress'), city: value('city'), state: value('state'), lga: value('lga'), landmark: value('landmark'), postalCode: value('postalCode'), country: value('country'), floors: number('floors'), expectedUnits: number('expectedUnits'), configuration: value('configuration'), ownerName: value('ownerName'), estateListingId: value('estateListingId') || undefined, assignedManagerId: value('assignedManagerId') || undefined, coordinates: value('latitude') && value('longitude') ? { latitude: number('latitude'), longitude: number('longitude') } : undefined, operationalStatus: value('operationalStatus'), saveAsDraft: action === 'draft' }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Could not create the building.');
      router.push(action === 'draft' ? `/dashboard/estate-manager/portfolio/buildings/${payload.data.id}` : `/dashboard/estate-manager/portfolio?tab=units&buildingId=${encodeURIComponent(payload.data.id)}&addUnit=1`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not create the building.'); }
    finally { setSaving(false); }
  }
  return <DashboardShell navigation={ESTATE_MANAGER_NAVIGATION} userRole="estate_manager" userName="Manager">
    <main className="mx-auto w-full max-w-4xl space-y-5">
      <Link href="/dashboard/estate-manager/portfolio?tab=buildings" className="text-sm text-muted-foreground hover:text-foreground">Back to buildings</Link>
      <div><h1 className="text-2xl font-semibold tracking-tight">Add building</h1><p className="mt-1 text-sm text-muted-foreground">Register a physical property for {organization?.name || 'your organisation'}. The reference is generated when you save.</p></div>
      <form onSubmit={submit} className="space-y-6 rounded-lg border border-border bg-card p-5 sm:p-7">
        {error && <div role="alert" className="rounded border border-red-500/25 bg-red-500/5 p-3 text-sm text-red-700">{error}</div>}
        <section className="space-y-4"><h2 className="font-semibold">Building identity</h2>
          <Field name="name" label="Building name *" required placeholder="e.g. Cedar Court" />
          <div className="grid gap-4 sm:grid-cols-2"><label><span className={labelClass}>Property type</span><select name="category" className={fieldClass}><option value="residential">Residential</option><option value="commercial">Commercial</option><option value="mixed_use">Mixed-use</option><option value="industrial">Industrial</option><option value="hospitality">Hospitality</option><option value="other">Other</option></select></label><label><span className={labelClass}>Usage</span><select name="purpose" className={fieldClass}><option value="residential">Residential</option><option value="office">Office</option><option value="retail">Retail</option><option value="mixed_use">Mixed-use</option><option value="industrial">Industrial</option><option value="hospitality">Hospitality</option><option value="other">Other</option></select></label></div>
          <label><span className={labelClass}>Description</span><textarea name="description" maxLength={3000} rows={3} className={fieldClass} /></label>
        </section>
        <section className="space-y-4 border-t border-border pt-5"><h2 className="font-semibold">Location</h2><Field name="streetAddress" label="Street address" placeholder="12 Admiralty Way" /><div className="grid gap-4 sm:grid-cols-2"><Field name="city" label="City" /><Field name="state" label="State" /><Field name="lga" label="LGA" /><Field name="landmark" label="Area or landmark" /><Field name="postalCode" label="Postal code" /><Field name="country" label="Country" defaultValue="Nigeria" required /><Field name="latitude" label="Latitude (optional)" type="number" min="-90" max="90" step="any" /><Field name="longitude" label="Longitude (optional)" type="number" min="-180" max="180" step="any" /></div></section>
        <section className="space-y-4 border-t border-border pt-5"><h2 className="font-semibold">Structure and management</h2><div className="grid gap-4 sm:grid-cols-2"><Field name="floors" label="Number of floors" type="number" min="0" max="200" /><Field name="expectedUnits" label="Expected units" type="number" min="0" max="100000" /><Field name="configuration" label="Building configuration" placeholder="e.g. two wings and basement" /><Field name="ownerName" label="Owner name" /><label><span className={labelClass}>Associated estate</span><select name="estateListingId" className={fieldClass}><option value="">Standalone building</option>{estates.map((estate) => <option key={estate.id} value={estate.id}>{estate.title}</option>)}</select></label><label><span className={labelClass}>Assigned manager</span><select name="assignedManagerId" className={fieldClass}><option value="">Unassigned</option>{managers.map((manager) => <option key={manager.id} value={manager.id}>{manager.name}</option>)}</select></label><label><span className={labelClass}>Operational status</span><select name="operationalStatus" className={fieldClass}><option value="operational">Operational</option><option value="under_maintenance">Under maintenance</option><option value="inactive">Inactive</option></select></label></div>{directoryError && <p role="status" className="text-xs text-muted-foreground">{directoryError}</p>}<p className="text-xs text-muted-foreground">Add units and supporting documents after saving the building.</p></section>
        <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-5"><Link href="/dashboard/estate-manager/portfolio?tab=buildings" className={secondaryButtonClass}>Cancel</Link><button name="action" value="draft" disabled={saving} className={secondaryButtonClass}>Save as draft</button><button name="action" value="continue" disabled={saving} className={primaryButtonClass}>{saving ? 'Saving...' : 'Save & continue to units'}</button></div>
      </form>
    </main>
  </DashboardShell>;
}
function Field({ name, label, ...props }: { name: string; label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return <label><span className={labelClass}>{label}</span><input name={name} className={fieldClass} {...props} /></label>;
}
