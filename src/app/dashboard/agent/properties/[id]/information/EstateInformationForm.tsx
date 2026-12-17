'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SectionCard } from '@/components/agent/workspace/workspace-ui';

export default function EstateInformationForm({ estateId, name, description }: { estateId: string; name: string; description: string }) {
  const copyText = useTranslations();

  const router = useRouter();
  const { toast } = useToast();
  const [form, setForm] = useState({ name, description });
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (form.name.trim().length < 2) {
      toast({ title: 'Property name is required', variant: 'destructive' });
      return;
    }
    setSaving(true);
    try {
      const response = await fetch(`/api/dashboard/agent/properties/${estateId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: form.name.trim(), description: form.description.trim() || null }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Could not update property information');
      toast({ title: 'Property information updated' });
      router.refresh();
    } catch (error) {
      toast({ title: error instanceof Error ? error.message : 'Could not update property information', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <SectionCard title="Edit property information" description="Changes are limited to the fields your mandate delegates.">
      <div className="space-y-4">
        <label className="block">
          <span className="text-xs font-medium text-zinc-500">{copyText('operations.propertyName')}</span>
          <Input className="mt-1" value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} />
        </label>
        <label className="block">
          <span className="text-xs font-medium text-zinc-500">{copyText('common.description')}</span>
          <textarea
            className="mt-1 min-h-[120px] w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-emerald-500 dark:border-[#27272a] dark:bg-[#121214] dark:text-zinc-100"
            value={form.description}
            onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
          />
        </label>
        <div className="flex justify-end">
          <Button specular onClick={save} disabled={saving}>{saving ? copyText('common.saving') : copyText('common.saveChanges')}</Button>
        </div>
      </div>
    </SectionCard>
  );
}
