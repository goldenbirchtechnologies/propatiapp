'use client';

import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { fieldClass, labelClass, primaryButtonClass, secondaryButtonClass, titleCase } from './primitives';
import type { BuildingData } from './BuildingPanels';

export function BuildingEditor({ data, orgId, open, onClose, onSaved }: { data: BuildingData; orgId: string; open: boolean; onClose: () => void; onSaved: () => Promise<void> }) {
  const copyText = useTranslations();

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const b = data.building;
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError('');
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) || '').trim();
    const list = (name: string) => text(name).split(',').map((item) => item.trim()).filter(Boolean);
    const body = {
      ...Object.fromEntries(['name', 'category', 'purpose', 'description', 'houseNumber', 'streetAddress', 'city', 'state', 'lga', 'postalCode', 'country', 'landmark', 'configuration', 'condition', 'ownerName', 'operationalStatus', 'managementStatus'].map((key) => [key, text(key)])),
      ...Object.fromEntries(['floors', 'blocks', 'expectedUnits', 'parkingCapacity'].map((key) => [key, Number(text(key))])),
      constructionYear: text('constructionYear') ? Number(text('constructionYear')) : null,
      facilities: list('facilities'), sharedAmenities: list('sharedAmenities'), security: list('security'),
      utilities: { electricity: text('electricity'), water: text('water'), waste: text('waste') },
      hasElevator: form.has('hasElevator'),
    };
    try {
      const response = await fetch(`/api/orgs/${orgId}/buildings/${b.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const result = await response.json();
      if (!response.ok) {
        const fields = result.details?.fieldErrors as Record<string, string[]> | undefined;
        throw new Error(fields ? Object.entries(fields).map(([name, errors]) => `${titleCase(name)}: ${errors.join(', ')}`).join(' · ') : result.error || 'Could not save this building.');
      }
      await onSaved(); onClose();
    } catch (reason) { setError(reason instanceof Error ? reason.message : copyText('workflow.retry')); }
    finally { setSaving(false); }
  }
  const input = (name: keyof typeof b, label: string, required = false, maxLength = 160) => <label key={name}><span className={labelClass}>{label}{required ? ' *' : ''}</span><input name={name} required={required} minLength={name === 'name' ? 2 : undefined} maxLength={maxLength} defaultValue={String(b[name] ?? '')} className={fieldClass} /></label>;
  const select = (name: keyof typeof b, label: string, values: string[]) => <label><span className={labelClass}>{label}</span><select name={name} defaultValue={String(b[name])} className={fieldClass}>{values.map((v) => <option key={v} value={v}>{titleCase(v)}</option>)}</select></label>;
  return <Dialog open={open} onOpenChange={(next) => { if (!next && !saving) onClose(); }}><DialogContent className="max-w-3xl rounded-card" onInteractOutside={(e) => e.preventDefault()}><DialogHeader><DialogTitle>Edit building</DialogTitle><DialogDescription>{b.name} · {b.reference}</DialogDescription></DialogHeader><form onSubmit={save} className="space-y-6">
    {error && <p role="alert" className="rounded-md bg-red-500/5 p-3 text-sm text-red-800 dark:text-red-300">{error}</p>}
    <fieldset disabled={saving} className="space-y-4"><legend className="mb-3 font-semibold">Identification</legend><div className="grid gap-4 sm:grid-cols-2">{input('name', 'Building name', true, 120)}{select('category', 'Category', ['residential', 'commercial', 'mixed_use', 'industrial', 'hospitality', 'other'])}{select('purpose', 'Usage', ['residential', 'office', 'retail', 'mixed_use', 'industrial', 'hospitality', 'other'])}{select('operationalStatus', 'Operational status', ['operational', 'under_maintenance', 'inactive', 'draft'])}{input('configuration', 'Building type / configuration')}</div><p className="text-xs leading-5 text-muted-foreground">Marking a building inactive or under maintenance also suspends its active marketplace listings.</p></fieldset>
    <fieldset disabled={saving}><legend className="mb-3 font-semibold">{copyText('common.location')}</legend><div className="grid gap-4 sm:grid-cols-2">{input('houseNumber', 'House number', false, 40)}{input('streetAddress', 'Street address', false, 240)}{input('city', 'City', false, 100)}{input('state', 'State', false, 80)}{input('lga', 'Local government area', false, 100)}{input('postalCode', 'Postal code', false, 20)}{input('country', 'Country', true, 80)}{input('landmark', 'Landmark', false, 180)}</div></fieldset>
    <fieldset disabled={saving}><legend className="mb-3 font-semibold">Structure</legend><div className="grid gap-4 sm:grid-cols-2">{([['floors', 'Floors', 0, 200], ['blocks', 'Blocks', 1, 100], ['expectedUnits', 'Planned unit capacity', 0, 100000], ['parkingCapacity', 'Parking spaces', 0, 100000], ['constructionYear', 'Construction year', 1800, 2200]] as const).map(([name, label, min, max]) => <label key={name}><span className={labelClass}>{label}</span><input type="number" name={name} min={min} max={max} step="1" required={name !== 'constructionYear'} defaultValue={b[name] ?? ''} className={fieldClass} /></label>)}{select('condition', 'Building condition', ['new', 'excellent', 'good', 'fair', 'poor'])}</div></fieldset>
    <fieldset disabled={saving}><legend className="mb-3 font-semibold">Ownership & management</legend><div className="grid gap-4 sm:grid-cols-2">{input('ownerName', 'Owner / landlord')}{select('managementStatus', 'Management status', ['active', 'pending', 'expired', 'terminated'])}</div></fieldset>
    <fieldset disabled={saving}><legend className="mb-3 font-semibold">Facilities & utilities</legend><div className="grid gap-4 sm:grid-cols-2">{(['facilities', 'sharedAmenities', 'security'] as const).map((name) => <label key={name}><span className={labelClass}>{name === 'sharedAmenities' ? 'Shared amenities' : titleCase(name)}</span><input name={name} defaultValue={b[name]?.join(', ') || ''} className={fieldClass} /><span className="mt-1 block text-xs text-muted-foreground">Separate entries with commas.</span></label>)}{(['electricity', 'water', 'waste'] as const).map((name) => <label key={name}><span className={labelClass}>{titleCase(name)}</span><input name={name} maxLength={240} defaultValue={b.utilities?.[name] || ''} className={fieldClass} /></label>)}</div><label className="mt-4 flex items-center gap-2 text-sm"><input type="checkbox" name="hasElevator" className="h-4 w-4 accent-emerald-700" defaultChecked={b.hasElevator} />Elevator available</label></fieldset>
    <label className="block"><span className={labelClass}>{copyText('common.description')}</span><textarea name="description" maxLength={3000} rows={3} defaultValue={b.description || ''} className={`${fieldClass} py-2`} disabled={saving} /></label>
    <div className="flex justify-end gap-2 border-t border-border pt-4"><button type="button" className={secondaryButtonClass} disabled={saving} onClick={onClose}>{copyText('common.cancel')}</button><button className={primaryButtonClass} disabled={saving}>{saving ? copyText('common.saving') : copyText('common.saveChanges')}</button></div>
  </form></DialogContent></Dialog>;
}
