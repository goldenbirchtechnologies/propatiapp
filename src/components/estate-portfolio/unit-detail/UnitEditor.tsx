'use client';

import { useTranslations } from 'next-intl';
import { FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import type { UnitDetail } from './types';
import { actionClass, humanize, inputClass, panelClass } from './shared';

export function UnitEditor({ unit, orgId, onClose, onSave }: { unit: UnitDetail; orgId: string; onClose: () => void; onSave: () => Promise<unknown> }) {
  const copyText = useTranslations();

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const attrs = unit.categoryAttributes || {};
  const isCommercial = unit.building?.category === 'commercial' || ['office', 'retail', 'shop', 'warehouse', 'industrial'].some((type) => unit.unitCategory?.toLowerCase().includes(type));
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) || '').trim();
    setSaving(true); setError('');
    try {
      const response = await fetch(`/api/orgs/${orgId}/units/${unit.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        unitNumber: value('unitNumber'), floor: value('floor') ? Number(value('floor')) : null,
        unitCategory: value('unitCategory'), bedrooms: isCommercial ? unit.bedrooms : Number(value('bedrooms')),
        bathrooms: isCommercial ? unit.bathrooms : Number(value('bathrooms')),
        sizeSqm: value('sizeSqm') ? Number(value('sizeSqm')) : null, rent: Number(value('rent')),
        status: value('status'), occupancy: value('occupancy'), occupancyState: value('occupancyState'),
        categoryAttributes: { ...attrs, condition: value('condition') || null, furnishingStatus: value('furnishing') || null,
          parkingSpaces: value('parking') ? Number(value('parking')) : null,
          balcony: form.get('balcony') === 'on', accessibility: value('accessibility') || null,
          amenities: value('amenities').split(',').map((item) => item.trim()).filter(Boolean) },
      }) });
      const result = await response.json(); if (!response.ok) throw new Error(result.error || 'Could not save this unit.');
      await onSave(); onClose();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not save this unit.'); }
    finally { setSaving(false); }
  }
  const label = 'mb-1.5 block text-xs font-medium text-zinc-600 dark:text-zinc-400';
  return <form onSubmit={save} className={`${panelClass} space-y-5 p-4 sm:p-6`} aria-labelledby="unit-editor-title">
    <h2 id="unit-editor-title" className="text-base font-semibold">{copyText('workflow.editUnit')}</h2>
    {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
    <fieldset disabled={saving} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <label><span className={label}>Unit number</span><input name="unitNumber" required defaultValue={unit.unitNumber} className={inputClass} /></label>
      <label><span className={label}>{copyText('common.category')}</span><input name="unitCategory" required defaultValue={unit.unitCategory || unit.type} className={inputClass} /></label>
      <label><span className={label}>{copyText('common.floor')}</span><input name="floor" type="number" min="-10" max="200" defaultValue={unit.floor ?? ''} className={inputClass} /></label>
      <label><span className={label}>{copyText('discovery.sizeM')}</span><input name="sizeSqm" type="number" min="0.01" step="0.01" defaultValue={unit.sizeSqm ?? ''} className={inputClass} /></label>
      {!isCommercial && <><label><span className={label}>{copyText('common.bedrooms')}</span><input name="bedrooms" type="number" min="0" max="50" required defaultValue={unit.bedrooms} className={inputClass} /></label>
      <label><span className={label}>{copyText('common.bathrooms')}</span><input name="bathrooms" type="number" min="0" max="50" required defaultValue={unit.bathrooms} className={inputClass} /></label></>}
      <label><span className={label}>{unit.listingType === 'sale' ? copyText('workflow.asking') : copyText('workflow.rent')} (₦)</span><input name="rent" type="number" min="0" step="0.01" required defaultValue={unit.rent ?? ''} className={inputClass} /></label>
      <label><span className={label}>{copyText('workspace.condition')}</span><select name="condition" className={inputClass} defaultValue={typeof attrs.condition === 'string' ? attrs.condition : ''}><option value="">Not assessed</option>{['new', 'excellent', 'good', 'fair', 'poor'].map((value) => <option key={value} value={value}>{humanize(value)}</option>)}</select></label>
      <label><span className={label}>{copyText('common.furnishing')}</span><select name="furnishing" className={inputClass} defaultValue={typeof attrs.furnishingStatus === 'string' ? attrs.furnishingStatus : ''}><option value="">{copyText('common.notRecorded')}</option>{['unfurnished', 'part_furnished', 'furnished'].map((value) => <option key={value} value={value}>{humanize(value)}</option>)}</select></label>
      <label><span className={label}>{copyText('operations.parkingSpaces')}</span><input name="parking" type="number" min="0" max="1000" defaultValue={typeof attrs.parkingSpaces === 'number' ? attrs.parkingSpaces : ''} className={inputClass} /></label>
      {!isCommercial && <label className="flex items-center gap-2 pt-6 text-sm"><input name="balcony" type="checkbox" defaultChecked={attrs.balcony === true} className="accent-emerald-800" />Balcony</label>}
      <label><span className={label}>Accessibility features</span><input name="accessibility" maxLength={240} defaultValue={typeof attrs.accessibility === 'string' ? attrs.accessibility : ''} className={inputClass} /></label>
      <label className="sm:col-span-2 lg:col-span-3"><span className={label}>Unit amenities (comma separated)</span><input name="amenities" defaultValue={Array.isArray(attrs.amenities) ? attrs.amenities.join(', ') : ''} className={inputClass} /></label>
      <label><span className={label}>Operational status</span><select name="status" defaultValue={unit.status} className={inputClass}>{['AVAILABLE', 'RENTED', 'MAINTENANCE', 'UNAVAILABLE'].map((value) => <option key={value} value={value}>{humanize(value)}</option>)}</select></label>
      <label><span className={label}>{copyText('common.occupancy')}</span><select name="occupancy" defaultValue={unit.occupancy} className={inputClass}>{['VACANT', 'OCCUPIED', 'NOTICE_GIVEN'].map((value) => <option key={value} value={value}>{humanize(value)}</option>)}</select></label>
      <label><span className={label}>Availability state</span><select name="occupancyState" defaultValue={unit.occupancyState} className={inputClass}>{['vacant', 'occupied', 'reserved', 'available', 'checked_in', 'checked_out', 'cleaning', 'partially_occupied', 'fully_occupied', 'under_maintenance', 'leased', 'out_of_service'].map((value) => <option key={value} value={value}>{humanize(value)}</option>)}</select></label>
    </fieldset>
    <div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={saving} onClick={onClose}>{copyText('common.cancel')}</Button><Button type="submit" className={actionClass} disabled={saving}>{saving ? copyText('common.saving') : copyText('common.saveChanges')}</Button></div>
  </form>;
}
