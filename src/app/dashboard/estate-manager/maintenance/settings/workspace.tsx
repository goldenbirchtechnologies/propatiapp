'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Check, Settings2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import MaintenanceSectionFrame from '../MaintenanceSectionFrame';

type Setting = { id: string; name: string; maintenanceApprovalThreshold: string | number; canManageSettings: boolean };

export default function MaintenanceSettingsWorkspace() {
  const qc = useQueryClient(); const { toast } = useToast(); const [values, setValues] = useState<Record<string, string>>({}); const [saving, setSaving] = useState<string | null>(null);
  const query = useQuery({ queryKey: ['maintenance-settings'], queryFn: async () => { const response = await fetch('/api/maintenance/settings', { cache: 'no-store' }); const json = await response.json(); if (!response.ok) throw new Error(json.error || 'Settings could not be loaded'); return json.data as Setting[]; } });
  const records = query.data ?? [];
  const save = async (setting: Setting) => {
    setSaving(setting.id);
    const response = await fetch('/api/maintenance/settings', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ orgId: setting.id, maintenanceApprovalThreshold: Number(values[setting.id] ?? setting.maintenanceApprovalThreshold) }) });
    const json = await response.json(); setSaving(null);
    if (!response.ok) { toast({ title: 'Approval limit not saved', description: json.error || 'Please try again', variant: 'destructive' }); return; }
    await qc.invalidateQueries({ queryKey: ['maintenance-settings'] }); await qc.invalidateQueries({ queryKey: ['maintenance-create-options'] }); toast({ title: 'Approval limit updated', description: 'Work orders above this amount require authorised approval.' });
  };
  return <MaintenanceSectionFrame title="Maintenance settings" description="Approval controls for repair estimates and emergency authorisation oversight.">
    {query.isError ? <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{query.error.message}</div> : query.isLoading ? <div className="h-32 animate-pulse rounded-lg bg-zinc-100 dark:bg-zinc-800" /> : records.length ? <section className="space-y-3">{records.map((setting) => <article key={setting.id} className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"><div className="flex items-start gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-zinc-100 text-zinc-600 dark:bg-zinc-800"><Settings2 className="h-4 w-4" aria-hidden="true" /></span><div className="min-w-0 flex-1"><h2 className="text-sm font-semibold">{setting.name}</h2><p className="mt-1 max-w-2xl text-xs text-muted-foreground">Work orders with estimates above this amount enter the landlord approval queue. The system records approvals and emergency authorisation in the work-order audit history.</p><div className="mt-4 flex flex-wrap items-end gap-3"><label className="space-y-1 text-xs font-medium">Approval limit (₦)<Input className="w-56" type="number" min="0" step="0.01" disabled={!setting.canManageSettings} value={values[setting.id] ?? String(setting.maintenanceApprovalThreshold)} onChange={(event) => setValues((current) => ({ ...current, [setting.id]: event.target.value }))} /></label><Button disabled={!setting.canManageSettings || saving === setting.id || values[setting.id] === undefined || Number(values[setting.id]) === Number(setting.maintenanceApprovalThreshold)} onClick={() => void save(setting)}>{saving === setting.id ? 'Saving…' : <><Check className="h-4 w-4" aria-hidden="true" />Save limit</>}</Button></div>{!setting.canManageSettings && <p className="mt-3 inline-flex items-center gap-1 text-xs text-muted-foreground"><AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />Only this organisation’s owner can change the approval limit.</p>}</div></div></article>)}</section> : <div className="rounded-lg border border-dashed border-zinc-300 p-8 text-center text-sm text-muted-foreground dark:border-zinc-700">No maintenance organisation settings are available for your account.</div>}
  </MaintenanceSectionFrame>;
}
