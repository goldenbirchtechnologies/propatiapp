'use client';

import { useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { type PartnerReceipt, trackingSchema } from '@/lib/partners';
import { Frame, Receipt } from '../frame';
import e from '../../_components/editorial.module.css';
import s from '../partners.module.css';

export function TrackRequest() {
  const t = useTranslations();
  const [receipt, setReceipt] = useState<PartnerReceipt>();
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function track(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError('');
    setReceipt(undefined);
    const input = trackingSchema.safeParse(Object.fromEntries(new FormData(event.currentTarget)));
    if (!input.success) return setError(t('partners.notFound'));
    setPending(true);
    try {
      const response = await fetch('/api/public/partners/track', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input.data),
      });
      if (response.ok) setReceipt(await response.json());
      else setError(t(response.status === 429 ? 'partners.limited' : response.status === 404 ? 'partners.notFound' : 'partners.failed'));
    } catch {
      setError(t('partners.failed'));
    } finally {
      setPending(false);
    }
  }

  return (
    <Frame>
      <form className={e.fields} onSubmit={track} onChange={() => { setError(''); setReceipt(undefined); }}>
        <fieldset disabled={pending}>
          <label>{t('common.reference')}
            <input name="reference" required maxLength={32} autoComplete="off" placeholder="PB-…" />
          </label>
          <label>{t('authentication.emailAddress')}
            <input name="email" type="email" required maxLength={254} autoComplete="email" />
          </label>
          {error && <p className={s.error} role="alert">{error}</p>}
          <button type="submit" className={e.button}>{t(pending ? 'common.loading' : 'partners.check')}</button>
        </fieldset>
      </form>
      {receipt && <Receipt receipt={receipt} />}
    </Frame>
  );
}
