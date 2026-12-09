'use client';

import { FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import type { UnitDetail } from './types';
import { actionClass, humanize, inputClass, panelClass } from './shared';

export function UnitEditor({ unit, orgId, onClose, onSave }: { unit: UnitDetail; orgId: string; onClose: () => void; onSave: () => Promise<unknown> }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) || '').trim();
    setSaving(true); setError('');
    try {
      const response = await fetch(`/api/orgs/${orgId}/units/${unit.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ unitNumber: value('unitNumber'), floor: value('floor') ? Number(value('floor')) : null, unitCategory: value('unitCategory'), bedrooms: Number(value('bedrooms')), bathrooms: Number(value('bathrooms')), sizeSqm: value('sizeSqm') ? Number(value('sizeSqm')) : null, rent: Number(value('rent')), status: value('status'), occupancy: value('occupancy'), occupancyState: value('occupancyState') }) });
      const result = await response.json(); if (!response.ok) throw new Error(result.error || 'Could not save this unit.');
      await onSave(); onClose();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not save this unit.'); }
    finally { setSaving(false); }
  }
  const label = 'mb-1.5 block text-xs font-medium text-zinc-600 dark:text-zinc-400';
  return <form onSubmit={save} className={`${panelClass} space-y-5 p-4 sm:p-6`} aria-labelledby="unit-editor-title">
    <h2 id="unit-editor-title" className="text-base font-semibold">Edit unit</h2>
    {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
    <fieldset disabled={saving} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <label><span className={label}>Unit number</span><input name="unitNumber" required defaultValue={unit.unitNumber} className={inputClass} /></label>
      <label><span className={label}>Category</span><input name="unitCategory" required defaultValue={unit.unitCategory || unit.type} className={inputClass} /></label>
      <label><span className={label}>Floor</span><input name="floor" type="number" min="-10" max="200" defaultValue={unit.floor ?? ''} className={inputClass} /></label>
      <label><span className={label}>Size (m²)</span><input name="sizeSqm" type="number" min="0.01" step="0.01" defaultValue={unit.sizeSqm ?? ''} className={inputClass} /></label>
      <label><span className={label}>Bedrooms</span><input name="bedrooms" type="number" min="0" max="50" required defaultValue={unit.bedrooms} className={inputClass} /></label>
      <label><span className={label}>Bathrooms</span><input name="bathrooms" type="number" min="0" max="50" required defaultValue={unit.bathrooms} className={inputClass} /></label>
      <label><span className={label}>Rent (₦)</span><input name="rent" type="number" min="0" step="0.01" required defaultValue={unit.rent ?? ''} className={inputClass} /></label>
      <label><span className={label}>Operational status</span><select name="status" defaultValue={unit.status} className={inputClass}>{['AVAILABLE', 'RENTED', 'MAINTENANCE', 'UNAVAILABLE'].map((value) => <option key={value} value={value}>{humanize(value)}</option>)}</select></label>
      <label><span className={label}>Occupancy</span><select name="occupancy" defaultValue={unit.occupancy} className={inputClass}>{['VACANT', 'OCCUPIED', 'NOTICE_GIVEN'].map((value) => <option key={value} value={value}>{humanize(value)}</option>)}</select></label>
      <label><span className={label}>Availability state</span><select name="occupancyState" defaultValue={unit.occupancyState} className={inputClass}>{['vacant', 'occupied', 'reserved', 'available', 'checked_in', 'checked_out', 'cleaning', 'partially_occupied', 'fully_occupied', 'under_maintenance', 'leased', 'out_of_service'].map((value) => <option key={value} value={value}>{humanize(value)}</option>)}</select></label>
    </fieldset>
    <div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={saving} onClick={onClose}>Cancel</Button><Button type="submit" className={actionClass} disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</Button></div>
  </form>;
}
