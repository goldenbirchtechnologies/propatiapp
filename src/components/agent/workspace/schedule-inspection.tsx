'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CalendarPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';

export function ScheduleInspection({
  listingId,
  unitId,
  defaultTitle,
  defaultLocation,
  disabledReason,
}: {
  listingId: string;
  unitId?: string;
  defaultTitle?: string;
  defaultLocation?: string;
  disabledReason?: string;
}) {
  const copyText = useTranslations();

  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    title: defaultTitle ?? 'Property inspection',
    date: '',
    time: '10:00',
    location: defaultLocation ?? '',
    notes: '',
  });

  if (disabledReason) {
    return (
      <div className="text-xs text-zinc-500">
        <Button variant="outline" size="sm" disabled title={disabledReason}>
          <CalendarPlus className="mr-2 h-4 w-4" /> {copyText('common.scheduleInspection')}
        </Button>
        <p className="mt-1 text-[11px]">{disabledReason}</p>
      </div>
    );
  }

  const submit = async () => {
    if (!form.date) {
      toast({ title: 'Choose a date', variant: 'destructive' });
      return;
    }
    if (!form.location.trim()) {
      toast({ title: 'Add a meeting location', variant: 'destructive' });
      return;
    }
    const startAt = new Date(`${form.date}T${form.time}:00`);
    const endAt = new Date(startAt.getTime() + 60 * 60 * 1000);
    setSaving(true);
    try {
      const response = await fetch('/api/dashboard/agent/viewings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          listingId,
          unitId: unitId || null,
          title: form.title.trim() || 'Property inspection',
          appointmentType: 'inspection',
          startAt: startAt.toISOString(),
          endAt: endAt.toISOString(),
          meetingType: 'physical',
          meetingLocation: form.location.trim(),
          status: 'confirmed',
          notes: form.notes.trim() || undefined,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Could not schedule the inspection');
      toast({ title: 'Inspection scheduled' });
      setOpen(false);
      router.refresh();
    } catch (error) {
      toast({ title: error instanceof Error ? error.message : 'Could not schedule the inspection', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <CalendarPlus className="mr-2 h-4 w-4" /> {copyText('common.scheduleInspection')}
      </Button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-5 dark:border-[#27272a] dark:bg-[#121214]">
            <h2 className="text-base font-semibold text-zinc-900 dark:text-white">Schedule an inspection</h2>
            <p className="mt-1 text-xs text-zinc-500">The viewing is recorded against your assignment for this property.</p>
            <div className="mt-4 space-y-3">
              <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300">
                {copyText('common.title')}
                <Input className="mt-1" value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300">
                  {copyText('common.date')}
                  <Input type="date" className="mt-1" value={form.date} onChange={(event) => setForm((current) => ({ ...current, date: event.target.value }))} />
                </label>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300">
                  {copyText('operations.time')}
                  <Input type="time" className="mt-1" value={form.time} onChange={(event) => setForm((current) => ({ ...current, time: event.target.value }))} />
                </label>
              </div>
              <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300">
                Meeting location
                <Input className="mt-1" value={form.location} onChange={(event) => setForm((current) => ({ ...current, location: event.target.value }))} placeholder="e.g. Drakin StoreHouse, Ikeja" />
              </label>
              <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300">
                {copyText('workspace.notes')}
                <textarea className="mt-1 min-h-[70px] w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-500 dark:border-[#27272a] dark:bg-[#121214] dark:text-zinc-100" value={form.notes} onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))} />
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setOpen(false)} disabled={saving}>{copyText('common.cancel')}</Button>
              <Button onClick={submit} disabled={saving}>{saving ? 'Scheduling…' : copyText('workspace.schedule')}</Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
