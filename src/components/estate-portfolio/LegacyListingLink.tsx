'use client';

import { useTranslations } from 'next-intl';
import { FormEvent, useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { fieldClass, primaryButtonClass, secondaryButtonClass } from './primitives';
import type { ListingRecord } from './types';

type Candidate = { id: string; unitNumber: string; floor: number | null; building: { name: string; reference: string } };

export function LegacyListingLink({ orgId, record, onClose, onLinked }: { orgId: string; record: ListingRecord; onClose: () => void; onLinked: () => Promise<void> }) {
  const copyText = useTranslations();

  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [units, setUnits] = useState<Candidate[]>([]);
  const [selected, setSelected] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const endpoint = `/api/orgs/${encodeURIComponent(orgId)}/inventory-listings/${encodeURIComponent(record.listing.id)}/link-unit`;
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true); setError('');
      try {
        const params = new URLSearchParams({ q: query, page: String(page) });
        const response = await fetch(`${endpoint}?${params}`, { cache: 'no-store', signal: controller.signal });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || copyText('workflow.unitsFailed'));
        setUnits(body.data); setPages(body.pagination.totalPages);
      } catch (reason) {
        if (!controller.signal.aborted) { setUnits([]); setError(reason instanceof Error ? reason.message : copyText('workflow.unitsFailed')); }
      } finally { if (!controller.signal.aborted) setLoading(false); }
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [endpoint, page, query]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError('');
    try {
      const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ unitId: selected }) });
      const body = await response.json(); if (!response.ok) throw new Error(body.error || 'Could not link the listing.');
      window.dispatchEvent(new Event('estate-portfolio-changed'));
      await onLinked(); onClose();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not link the listing.'); }
    finally { setSaving(false); }
  }
  return <Dialog open onOpenChange={(open) => { if (!open && !saving) onClose(); }}>
    <DialogContent showCloseButton={!saving}>
      <DialogHeader><DialogTitle>Link listing to a unit</DialogTitle><DialogDescription>Choose the available unit represented by {record.listing.title}. Its current publication status will be preserved.</DialogDescription></DialogHeader>
      <form onSubmit={submit} className="space-y-4">
        <label className="block text-sm font-medium">Search buildings or units<input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); setSelected(''); }} className={`${fieldClass} mt-1`} placeholder="Building name or unit number" /></label>
        <label className="block text-sm font-medium">Available unit<select value={selected} required onChange={(event) => setSelected(event.target.value)} className={`${fieldClass} mt-1`}><option value="">{loading ? 'Loading units…' : 'Choose a unit'}</option>{units.map((unit) => <option key={unit.id} value={unit.id}>{unit.building.name} · {unit.unitNumber}{unit.floor === null ? '' : ` · Floor ${unit.floor}`}</option>)}</select></label>
        {!loading && !error && units.length === 0 && <p className="text-sm text-muted-foreground">No eligible units match this search. Check occupancy and availability in Units & Spaces.</p>}
        {error && <p role="alert" className="rounded border border-red-500/25 bg-red-500/5 p-3 text-sm text-red-700">{error}</p>}
        <div className="flex items-center gap-2 text-sm text-muted-foreground"><button type="button" disabled={loading || page <= 1} className={secondaryButtonClass} onClick={() => { setPage(page - 1); setSelected(''); }}>{copyText('common.previous')}</button><span>{copyText('common.page')} {page} of {pages}</span><button type="button" disabled={loading || page >= pages} className={secondaryButtonClass} onClick={() => { setPage(page + 1); setSelected(''); }}>{copyText('common.next')}</button></div>
        <DialogFooter><button type="button" disabled={saving} className={secondaryButtonClass} onClick={onClose}>{copyText('common.cancel')}</button><button type="submit" disabled={saving || loading || !selected} className={primaryButtonClass}>{saving ? 'Linking…' : 'Link unit'}</button></DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
