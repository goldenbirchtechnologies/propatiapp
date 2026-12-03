'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Check, Loader2, Megaphone } from 'lucide-react';
import { toast } from '@/hooks/use-toast';

type Unit = { id: string; label: string; rent: number; occupancy: string; status: string };
type Property = { id: string; title: string; address: string; price: number; pricePeriod: string | null; units: Unit[] };

export default function AgentMarketingListingForm({
  properties,
  initialSourceListingId,
}: {
  properties: Property[];
  initialSourceListingId?: string;
}) {
  const router = useRouter();
  const initialProperty = properties.find((property) => property.id === initialSourceListingId) ?? properties[0];
  const [propertyId, setPropertyId] = useState(initialProperty?.id ?? '');
  const [title, setTitle] = useState(initialProperty?.title ?? '');
  const [description, setDescription] = useState('');
  const [unitIds, setUnitIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const property = useMemo(() => properties.find((item) => item.id === propertyId) ?? null, [properties, propertyId]);
  const availableUnits = property?.units.filter((unit) => unit.occupancy === 'VACANT' && unit.status.toLowerCase() === 'available') ?? [];

  const chooseProperty = (value: string) => {
    const next = properties.find((item) => item.id === value);
    setPropertyId(value);
    setTitle(next?.title ?? '');
    setUnitIds([]);
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!property) return;
    setSaving(true);
    try {
      const response = await fetch('/api/dashboard/agent/marketing-listings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sourceListingId: property.id, title, description, unitIds }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to create listing');
      toast({ title: result.data.status === 'published' ? 'Listing published' : 'Listing saved for approval', description: 'The marketing record is linked to the landlord-owned property.' });
      router.push('/dashboard/agent/listings');
      router.refresh();
    } catch (error) {
      toast({ title: 'Could not create listing', description: error instanceof Error ? error.message : 'Try again.', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  if (properties.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-10 text-center dark:border-zinc-700 dark:bg-zinc-900">
        <Megaphone className="mx-auto mb-3 h-8 w-8 text-zinc-400" />
        <h2 className="text-lg font-semibold text-zinc-900 dark:text-white">No eligible assignments</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-zinc-600 dark:text-zinc-400">A landlord must assign you a property with listing-creation permission before you can create a marketing listing.</p>
        <button type="button" onClick={() => router.push('/dashboard/agent/invites')} className="mt-5 inline-flex h-10 items-center rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700">View invitations</button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <section className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-6 flex items-start gap-3">
          <div className="rounded-xl bg-emerald-50 p-2.5 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400"><Megaphone className="h-5 w-5" /></div>
          <div><h2 className="text-lg font-semibold text-zinc-900 dark:text-white">Marketing details</h2><p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">Write the public-facing copy. Ownership data stays on the source property.</p></div>
        </div>
        <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200">Assigned property<select required value={propertyId} onChange={(event) => chooseProperty(event.target.value)} className="mt-2 h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white">{properties.map((item) => <option key={item.id} value={item.id}>{item.title} · {item.address}</option>)}</select></label>
        <label className="mt-5 block text-sm font-medium text-zinc-800 dark:text-zinc-200">Listing title<input required minLength={5} maxLength={160} value={title} onChange={(event) => setTitle(event.target.value)} className="mt-2 h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white" /></label>
        <label className="mt-5 block text-sm font-medium text-zinc-800 dark:text-zinc-200">Description<textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={5000} rows={7} placeholder="Describe the property accurately for prospective tenants or buyers." className="mt-2 w-full rounded-lg border border-zinc-300 bg-white px-3 py-3 text-sm text-zinc-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white" /></label>
        {availableUnits.length > 0 && <fieldset className="mt-5"><legend className="text-sm font-medium text-zinc-800 dark:text-zinc-200">Units to advertise</legend><p className="mt-1 text-xs text-zinc-500">Leave all unchecked to advertise the full assigned property.</p><div className="mt-3 grid gap-2 sm:grid-cols-2">{availableUnits.map((unit) => <label key={unit.id} className="flex items-center gap-3 rounded-lg border border-zinc-200 px-3 py-3 text-sm dark:border-zinc-800"><input type="checkbox" checked={unitIds.includes(unit.id)} onChange={(event) => setUnitIds((current) => event.target.checked ? [...current, unit.id] : current.filter((id) => id !== unit.id))} className="h-4 w-4 accent-emerald-600" /><span className="text-zinc-700 dark:text-zinc-300">{unit.label}</span></label>)}</div></fieldset>}
        <div className="mt-7 flex flex-wrap items-center justify-between gap-3"><button type="button" onClick={() => router.back()} className="inline-flex h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"><ArrowLeft className="h-4 w-4" />Back</button><button type="submit" disabled={saving || !property} className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60">{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}Create marketing listing</button></div>
      </section>
      <aside className="h-fit rounded-2xl border border-zinc-200 bg-zinc-50 p-5 dark:border-zinc-800 dark:bg-zinc-950/60"><p className="text-xs font-semibold uppercase tracking-[0.14em] text-zinc-500">Owner-approved source</p>{property ? <><h3 className="mt-3 text-lg font-semibold text-zinc-900 dark:text-white">{property.title}</h3><p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{property.address}</p><div className="mt-5 border-t border-zinc-200 pt-4 dark:border-zinc-800"><p className="text-xs text-zinc-500">Approved asking price</p><p className="mt-1 text-xl font-semibold tabular-nums text-zinc-900 dark:text-white">₦{property.price.toLocaleString('en-NG')}</p><p className="text-xs text-zinc-500">{property.pricePeriod || 'As listed'}</p></div><p className="mt-5 text-xs leading-5 text-zinc-500">Price and ownership remain controlled by the landlord. Your marketing record references this property; it does not create a second asset.</p></> : <p className="mt-3 text-sm text-zinc-500">Select an assigned property to review its source details.</p>}</aside>
    </form>
  );
}
