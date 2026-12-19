'use client';

import type { PartnerRequestStatus } from '@prisma/client';
import { useState, useTransition, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { statuses } from '@/lib/partners';

export function StatusForm({ reference, current }: { reference: string; current: PartnerRequestStatus }) {
  const t = useTranslations();
  const router = useRouter();
  const [status, setStatus] = useState<string>(current);
  const [pending, startTransition] = useTransition();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function change(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const response = await fetch('/api/admin/partners', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reference, current, status }),
      });
      if (!response.ok) setError(t(response.status === 409 ? 'partners.stale' : 'partners.failed'));
      else startTransition(() => router.refresh());
    } catch {
      setError(t('partners.failed'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={change} aria-label={reference} className="flex flex-wrap items-center gap-2">
      <select aria-label={t('common.status') + ' ' + reference} value={status} disabled={saving || pending}
        className="max-w-full rounded-lg border-border bg-background" onChange={event => setStatus(event.target.value)}>
        {statuses.map(value => <option key={value} value={value}>{t(`partners.${value}`)}</option>)}
      </select>
      <button disabled={saving || pending || current === status}
        className="rounded-lg border border-border px-3 py-2 font-semibold enabled:hover:bg-muted disabled:opacity-60">
        {t(saving || pending ? 'common.saving' : 'common.save')}
      </button>
      {error && <span className="basis-full text-destructive" role="alert">{error}</span>}
    </form>
  );
}
