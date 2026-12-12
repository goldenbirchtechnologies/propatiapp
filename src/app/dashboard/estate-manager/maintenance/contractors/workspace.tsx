'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BadgeCheck, Building2, Plus, RefreshCw, ShieldCheck, UserRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import MaintenanceSectionFrame from '../MaintenanceSectionFrame';

type Organisation = { id: string; name: string };
type Contractor = { id: string; orgId: string; businessName: string; contactName: string | null; email: string | null; phone: string | null; serviceCategories: string[]; serviceAreas: string[]; availability: string | null; certifications: string[]; insuranceExpiresAt: string | null; verifiedAt: string | null; active: boolean; canVerify: boolean };
const control = 'h-9 rounded-md border border-input bg-white px-3 text-sm dark:bg-zinc-900';
const categories = ['plumbing', 'electrical', 'structural', 'security', 'cleaning', 'other'];

export default function ContractorsWorkspace() {
  const qc = useQueryClient(); const { toast } = useToast();
  const [showForm, setShowForm] = useState(false); const [saving, setSaving] = useState(false); const [error, setError] = useState('');
  const [orgId, setOrgId] = useState(''); const [businessName, setBusinessName] = useState(''); const [contactName, setContactName] = useState(''); const [email, setEmail] = useState(''); const [phone, setPhone] = useState(''); const [serviceCategories, setServiceCategories] = useState<string[]>([]); const [serviceAreas, setServiceAreas] = useState(''); const [certifications, setCertifications] = useState(''); const [insuranceExpiresAt, setInsuranceExpiresAt] = useState('');
  const options = useQuery({ queryKey: ['maintenance-create-options'], queryFn: async () => { const response = await fetch('/api/maintenance/options', { cache: 'no-store' }); const json = await response.json(); if (!response.ok) throw new Error(json.error || 'Organisation options could not be loaded'); return json.data.organisations as Organisation[]; } });
  const query = useQuery({ queryKey: ['maintenance-contractors-directory'], queryFn: async () => { const response = await fetch('/api/maintenance/contractors?all=1', { cache: 'no-store' }); const json = await response.json(); if (!response.ok) throw new Error(json.error || 'Contractors could not be loaded'); return json.data as Contractor[]; } });

  const create = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setSaving(true); setError('');
    try {
      const response = await fetch('/api/maintenance/contractors', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ orgId, businessName, contactName: contactName || null, email: email || null, phone: phone || null, serviceCategories, serviceAreas: serviceAreas.split(',').map((value) => value.trim()).filter(Boolean), certifications: certifications.split(',').map((value) => value.trim()).filter(Boolean), insuranceExpiresAt: insuranceExpiresAt ? new Date(insuranceExpiresAt).toISOString() : null }) });
      const json = await response.json(); if (!response.ok) throw new Error(json.error || 'Contractor could not be saved');
      await qc.invalidateQueries({ queryKey: ['maintenance-contractors-directory'] }); await qc.invalidateQueries({ queryKey: ['maintenance-contractors'] });
      setShowForm(false); setBusinessName(''); setContactName(''); setEmail(''); setPhone(''); setServiceAreas(''); setCertifications(''); setInsuranceExpiresAt(''); setServiceCategories([]); toast({ title: 'Contractor added', description: 'The profile is pending verification before work-order assignment.' });
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Contractor could not be saved'); }
    finally { setSaving(false); }
  };

  const update = async (item: Contractor, data: Record<string, unknown>) => {
    const response = await fetch(`/api/maintenance/contractors/${item.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }); const json = await response.json();
    if (!response.ok) { toast({ title: 'Contractor not updated', description: json.error || 'Please try again', variant: 'destructive' }); return; }
    await qc.invalidateQueries({ queryKey: ['maintenance-contractors-directory'] }); await qc.invalidateQueries({ queryKey: ['maintenance-contractors'] }); toast({ title: 'Contractor profile updated' });
  };

  return <MaintenanceSectionFrame title="Contractors" description="Keep service profiles, categories, insurance and verification status for the maintenance team.">
    <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-muted-foreground">Only active, verified contractors are available for assignment.</p><Button onClick={() => setShowForm((value) => !value)}><Plus className="h-4 w-4" aria-hidden="true" />Add contractor</Button></div>
    {showForm && <form onSubmit={create} className="grid gap-3 rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 sm:grid-cols-2">
      <label className="space-y-1 text-xs font-medium sm:col-span-2">Management organisation<select className={cn(control, 'block w-full')} required value={orgId} onChange={(event) => setOrgId(event.target.value)}><option value="">Select an authorised organisation</option>{(options.data ?? []).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <label className="space-y-1 text-xs font-medium">Business / contractor name<Input required minLength={2} maxLength={180} value={businessName} onChange={(event) => setBusinessName(event.target.value)} /></label><label className="space-y-1 text-xs font-medium">Contact person<Input maxLength={120} value={contactName} onChange={(event) => setContactName(event.target.value)} /></label>
      <label className="space-y-1 text-xs font-medium">Email<Input type="email" value={email} onChange={(event) => setEmail(event.target.value)} /></label><label className="space-y-1 text-xs font-medium">Phone<Input type="tel" maxLength={40} value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
      <fieldset className="space-y-2 sm:col-span-2"><legend className="text-xs font-medium">Service categories</legend><div className="flex flex-wrap gap-3">{categories.map((category) => <label key={category} className="inline-flex items-center gap-1.5 text-xs capitalize"><input type="checkbox" checked={serviceCategories.includes(category)} onChange={(event) => setServiceCategories((current) => event.target.checked ? [...current, category] : current.filter((value) => value !== category))} />{category}</label>)}</div></fieldset>
      <label className="space-y-1 text-xs font-medium">Service areas <span className="font-normal text-muted-foreground">(comma separated)</span><Input value={serviceAreas} onChange={(event) => setServiceAreas(event.target.value)} placeholder="Lekki, Ikeja" /></label><label className="space-y-1 text-xs font-medium">Certifications <span className="font-normal text-muted-foreground">(comma separated)</span><Input value={certifications} onChange={(event) => setCertifications(event.target.value)} placeholder="Electrical safety certificate" /></label>
      <label className="space-y-1 text-xs font-medium">Insurance expiry<Input type="date" value={insuranceExpiresAt} onChange={(event) => setInsuranceExpiresAt(event.target.value)} /></label>
      {error && <p role="alert" className="text-sm text-rose-700 sm:col-span-2">{error}</p>}
      <div className="flex justify-end gap-2 sm:col-span-2"><Button type="button" variant="outline" onClick={() => setShowForm(false)}>Cancel</Button><Button type="submit" disabled={saving || !orgId}>{saving ? 'Saving…' : 'Add profile'}</Button></div>
    </form>}
    <section className="grid gap-3 lg:grid-cols-2">{query.isError ? <div role="alert" className="rounded-lg bg-rose-50 p-4 text-sm text-rose-800 dark:bg-rose-950/30">{query.error.message}<Button size="sm" variant="outline" className="ml-3" onClick={() => query.refetch()}><RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />Retry</Button></div> : query.isLoading ? Array.from({ length: 4 }, (_, index) => <div key={index} className="h-36 animate-pulse rounded-lg bg-zinc-100 dark:bg-zinc-800" />) : query.data?.length ? query.data.map((item) => <article key={item.id} className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"><header className="flex items-start justify-between gap-3"><div className="flex min-w-0 items-start gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-zinc-100 text-zinc-600 dark:bg-zinc-800"><Building2 className="h-4 w-4" aria-hidden="true" /></span><div className="min-w-0"><h2 className="truncate text-sm font-semibold">{item.businessName}</h2><p className="mt-0.5 text-xs text-muted-foreground">{item.contactName ?? 'Contact not recorded'}{item.phone ? ` · ${item.phone}` : ''}</p></div></div><span className={cn('inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[10px] font-semibold', item.verifiedAt ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200' : 'bg-amber-50 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200')}>{item.verifiedAt ? <><BadgeCheck className="h-3 w-3" aria-hidden="true" />Verified</> : 'Pending verification'}</span></header>
      {item.email && <a className="mt-2 block truncate text-xs text-primary hover:underline" href={`mailto:${item.email}`}>{item.email}</a>}<div className="mt-3 flex flex-wrap gap-1.5">{item.serviceCategories.map((category) => <span key={category} className="rounded bg-zinc-100 px-2 py-1 text-[10px] capitalize dark:bg-zinc-800">{category}</span>)}{item.serviceCategories.length === 0 && <span className="text-[10px] text-muted-foreground">All categories</span>}</div>
      <p className="mt-2 text-xs text-muted-foreground">Service areas: {item.serviceAreas.join(', ') || 'Not recorded'}</p><p className="mt-1 text-xs text-muted-foreground">Certifications: {item.certifications.join(', ') || 'Not recorded'} · Insurance: {item.insuranceExpiresAt ? new Date(item.insuranceExpiresAt).toLocaleDateString('en-NG') : 'Not recorded'}</p>
      <footer className="mt-4 flex flex-wrap justify-end gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">{item.canVerify && <Button size="sm" variant="outline" disabled={!!item.verifiedAt} onClick={() => void update(item, { verified: true })}><ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />Verify</Button>}<Button size="sm" variant="outline" onClick={() => void update(item, { active: !item.active })}>{item.active ? 'Deactivate' : 'Reactivate'}</Button></footer>
    </article>) : <div className="rounded-lg border border-dashed border-zinc-300 p-8 text-center text-sm text-muted-foreground dark:border-zinc-700 lg:col-span-2"><UserRound className="mx-auto mb-3 h-6 w-6" aria-hidden="true" />No contractor profiles have been added to your authorised organisations.</div>}</section>
  </MaintenanceSectionFrame>;
}
