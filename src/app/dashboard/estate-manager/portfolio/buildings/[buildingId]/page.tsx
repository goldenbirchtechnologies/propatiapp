'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Building2, DoorOpen, MapPin, Users, Wrench } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useActiveOrganizationId } from '@/contexts/ActiveOrganizationContext';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ESTATE_MANAGER_NAVIGATION } from '@/lib/navigation';
import { ErrorPanel, LoadingPanel, StatusPill, formatNaira, titleCase, fieldClass, labelClass, primaryButtonClass, secondaryButtonClass } from '@/components/estate-portfolio/primitives';
import type { BuildingDetailResponse } from '@/components/estate-portfolio/types';

export default function BuildingDetailPage() {
  const params = useParams<{ buildingId: string }>();
  const { orgId } = useActiveOrganizationId();
  const [payload, setPayload] = useState<BuildingDetailResponse['data'] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [saveError, setSaveError] = useState('');
  useEffect(() => { setEditing(new URLSearchParams(window.location.search).get('edit') === '1'); }, []);

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!orgId || !payload) return;
    const formElement = event.currentTarget; const form = new FormData(formElement); const file = form.get('file'); const type = String(form.get('type'));
    if (!(file instanceof File) || !file.size) return;
    setUploading(true); setUploadError('');
    try {
      const uploadBody = new FormData(); uploadBody.set('file', file); uploadBody.set('resourceType', type === 'photo' ? 'image' : 'document');
      const uploaded = await fetch(`/api/orgs/${orgId}/buildings/uploads`, { method: 'POST', body: uploadBody }); const result = await uploaded.json(); if (!uploaded.ok) throw new Error(result.error);
      if (type === 'photo') {
        const gallery = [...(payload.building.gallery || []), result.data.url];
        const response = await fetch(`/api/orgs/${orgId}/buildings/${params.buildingId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ gallery, coverImageUrl: payload.building.coverImageUrl || result.data.url }) });
        const saved = await response.json(); if (!response.ok) throw new Error(saved.error); setPayload({ ...payload, building: { ...payload.building, gallery, coverImageUrl: payload.building.coverImageUrl || result.data.url } });
      } else {
        const response = await fetch(`/api/orgs/${orgId}/buildings/${params.buildingId}/documents`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: result.data.name, type, url: result.data.url, publicId: result.data.publicId || undefined, mimeType: result.data.mimeType || undefined, sizeBytes: result.data.sizeBytes }) });
        const saved = await response.json(); if (!response.ok) throw new Error(saved.error); setPayload({ ...payload, building: { ...payload.building, documents: [saved.data, ...payload.building.documents] } });
      }
      formElement.reset();
    } catch (e) { setUploadError(e instanceof Error ? e.message : 'Could not upload file.'); } finally { setUploading(false); }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!orgId || !payload) return;
    const form = new FormData(event.currentTarget);
    const get = (name: string) => String(form.get(name) || '').trim();
    setSaving(true); setSaveError('');
    try {
      const response = await fetch(`/api/orgs/${orgId}/buildings/${params.buildingId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: get('name'), category: get('category'), purpose: get('purpose'), streetAddress: get('streetAddress'), city: get('city'), state: get('state'), lga: get('lga'), postalCode: get('postalCode'), country: get('country'), configuration: get('configuration'), ownerName: get('ownerName'), description: get('description'), floors: Number(get('floors')), expectedUnits: Number(get('expectedUnits')), operationalStatus: get('operationalStatus') }) });
      const result = await response.json(); if (!response.ok) throw new Error(result.error || 'Could not save building.');
      setPayload({ ...payload, building: { ...payload.building, ...result.data } }); setEditing(false);
    } catch (e) { setSaveError(e instanceof Error ? e.message : 'Could not save building.'); } finally { setSaving(false); }
  }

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
            <Link href={`/dashboard/estate-manager/portfolio?tab=units&buildingId=${encodeURIComponent(payload.building.id)}`} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-[var(--accent2)]"><DoorOpen className="h-4 w-4" /> Manage units</Link>
          </header>
          <div><button type="button" className={secondaryButtonClass} onClick={() => setEditing(!editing)}>{editing ? 'Close editor' : 'Edit building'}</button></div>
          {editing && <form onSubmit={save} className="space-y-4 rounded-lg border border-border bg-card p-5">
            <h2 className="font-semibold">Edit building</h2>{saveError && <p role="alert" className="text-sm text-red-700">{saveError}</p>}
            <div className="grid gap-4 sm:grid-cols-2">
              {([['name', 'Building name'], ['streetAddress', 'Street address'], ['city', 'City'], ['state', 'State'], ['lga', 'LGA'], ['postalCode', 'Postal code'], ['country', 'Country'], ['configuration', 'Configuration'], ['ownerName', 'Owner name']] as const).map(([name, label]) => <label key={name}><span className={labelClass}>{label}</span><input name={name} required={name === 'name' || name === 'country'} defaultValue={payload.building[name] || ''} className={fieldClass} /></label>)}
              <label><span className={labelClass}>Property type</span><select name="category" defaultValue={payload.building.category} className={fieldClass}>{['residential', 'commercial', 'mixed_use', 'industrial', 'hospitality', 'other'].map((v) => <option value={v} key={v}>{titleCase(v)}</option>)}</select></label>
              <label><span className={labelClass}>Usage</span><select name="purpose" defaultValue={payload.building.purpose} className={fieldClass}>{['residential', 'office', 'retail', 'mixed_use', 'industrial', 'hospitality', 'other'].map((v) => <option value={v} key={v}>{titleCase(v)}</option>)}</select></label>
              <label><span className={labelClass}>Floors</span><input name="floors" type="number" min="0" max="200" required defaultValue={payload.building.floors} className={fieldClass} /></label>
              <label><span className={labelClass}>Expected units</span><input name="expectedUnits" type="number" min="0" max="100000" required defaultValue={payload.building.expectedUnits} className={fieldClass} /></label>
              <label><span className={labelClass}>Status</span><select name="operationalStatus" defaultValue={payload.building.operationalStatus} className={fieldClass}>{['operational', 'under_maintenance', 'inactive', 'draft'].map((v) => <option value={v} key={v}>{titleCase(v)}</option>)}</select></label>
            </div><label><span className={labelClass}>Description</span><textarea name="description" maxLength={3000} defaultValue={payload.building.description || ''} className={fieldClass} /></label>
            <div className="flex justify-end gap-2"><button type="button" className={secondaryButtonClass} onClick={() => setEditing(false)}>Cancel</button><button disabled={saving} className={primaryButtonClass}>{saving ? 'Saving...' : 'Save changes'}</button></div>
          </form>}
          <section className="grid grid-cols-2 gap-3 md:grid-cols-4"><Metric icon={DoorOpen} label="Units" value={payload.metrics.totalUnits} /><Metric icon={Users} label="Occupied" value={payload.metrics.occupiedUnits} /><Metric icon={Wrench} label="Maintenance" value={payload.metrics.maintenanceUnits} /><Metric icon={DoorOpen} label="Vacant" value={payload.metrics.vacantUnits} /></section>
          <section className="rounded-lg border border-border bg-card p-5"><h2 className="font-semibold">Photos and documents</h2><p className="mt-1 text-sm text-muted-foreground">Add building photographs, floor plans and supporting documents.</p>
            <form onSubmit={upload} className="mt-4 flex flex-wrap items-end gap-3"><label className="text-sm">File type<select name="type" className={`${fieldClass} mt-1`}><option value="photo">Building photo</option><option value="floor_plan">Floor plan</option><option value="other">Supporting document</option></select></label><label className="text-sm">File<input name="file" type="file" accept=".jpg,.jpeg,.png,.webp,.pdf" required className="mt-2 block max-w-full text-sm" /></label><button disabled={uploading} className={secondaryButtonClass}>{uploading ? 'Uploading...' : 'Upload'}</button></form>
            {uploadError && <p role="alert" className="mt-3 text-sm text-red-700">{uploadError}</p>}
            <ul className="mt-4 flex flex-wrap gap-3 text-sm">{(payload.building.gallery || []).map((url, i) => <li key={url}><a href={url} target="_blank" rel="noreferrer" className="text-primary underline">Photo {i + 1}</a></li>)}{payload.building.documents.map((doc) => <li key={doc.id}><a href={`/api/orgs/${orgId}/buildings/${payload.building.id}/documents?documentId=${encodeURIComponent(doc.id)}`} target="_blank" rel="noreferrer" className="text-primary underline">{doc.name}</a></li>)}</ul>
          </section>
          <section className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(280px,.6fr)]"><div className="overflow-hidden rounded-xl border border-border bg-card"><div className="border-b border-border px-5 py-4"><h2 className="text-sm font-semibold text-foreground">Unit inventory</h2><p className="mt-1 text-xs text-muted-foreground">Current occupancy and operating status.</p></div><div className="divide-y divide-border">{payload.building.units.length === 0 ? <p className="px-5 py-10 text-center text-sm text-muted-foreground">No units have been registered yet.</p> : payload.building.units.map((unit) => <div key={unit.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"><div><p className="text-sm font-semibold text-foreground">{unit.unitNumber}</p><p className="mt-0.5 text-xs text-muted-foreground">{titleCase(unit.type)} · {formatNaira(unit.rent)}</p></div><StatusPill value={unit.occupancy} /></div>)}</div></div><aside className="space-y-4 rounded-xl border border-border bg-card p-5"><h2 className="text-sm font-semibold text-foreground">Building details</h2><dl className="space-y-3 text-sm"><Row label="Category" value={titleCase(payload.building.category)} /><Row label="Floors" value={String(payload.building.floors)} /><Row label="Condition" value={titleCase(payload.building.condition)} /><Row label="Open maintenance" value={String(payload.metrics.openMaintenance)} /></dl></aside></section>
        </>}
      </main>
    </DashboardShell>
  );
}

function Metric({ icon: Icon, label, value }: { icon: typeof Building2; label: string; value: string | number }) { return <div className="rounded-xl border border-border bg-card p-4"><Icon className="h-4 w-4 text-muted-foreground" /><p className="mt-3 font-mono text-2xl font-semibold tabular-nums text-foreground">{value}</p><p className="mt-1 text-xs text-muted-foreground">{label}</p></div>; }
function Row({ label, value }: { label: string; value: string }) { return <div className="flex items-center justify-between gap-4"><dt className="text-muted-foreground">{label}</dt><dd className="font-medium text-foreground">{value}</dd></div>; }
