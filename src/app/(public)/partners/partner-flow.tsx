'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Download } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { type Goal, type Industry, type PartnerReceipt, programmes, requestSchema, validGoal } from '@/lib/partners';
import { type Draft, usePartnerDraft } from './draft';
import { Frame, Receipt } from './frame';
import e from '../_components/editorial.module.css';
import s from './partners.module.css';

const headings = ['question', 'contact', 'review'] as const;

export function PartnerFlow({ industry }: { industry: Industry }) {
  const t = useTranslations();
  const language = useLocale();
  const { draft, update, saved, clear } = usePartnerDraft(industry);
  const { step, ...fields } = draft;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState<PartnerReceipt>();
  const panel = useRef<HTMLDivElement>(null);
  const focusNext = useRef(false);

  useEffect(() => {
    if (focusNext.current) {
      panel.current?.focus();
      focusNext.current = false;
    }
  }, [step, receipt]);

  function go(next: Draft['step']) {
    setError('');
    focusNext.current = true;
    update({ step: next });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (!validGoal(industry, draft.goal) || draft.location.trim().length < 2) {
      setError(t('partners.invalid'));
      return;
    }
    if (step === 1) return go(2);
    const parsed = requestSchema.safeParse({ industry, language, ...fields });
    if (!parsed.success) {
      setError(t('partners.invalid'));
      return;
    }
    if (step === 2) return go(3);

    setPending(true);
    setError('');
    try {
      const response = await fetch('/api/public/partners', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed.data),
      });
      if (!response.ok) {
        setError(t(response.status === 429 ? 'partners.limited' : response.status === 409 ? 'partners.conflict' : 'partners.failed'));
        return;
      }
      const data: PartnerReceipt = await response.json();
      focusNext.current = true;
      setReceipt(data);
      clear();
    } catch {
      setError(t('partners.failed'));
    } finally {
      setPending(false);
    }
  }

  return (
    <Frame industry={industry}>
      <div ref={panel} tabIndex={-1} className={s.panel}>
        {receipt ? (
          <>
            <Receipt receipt={receipt} />
            <p>{t('partners.keep')}</p>
            <div className={s.actions}>
              <a className={e.button} download={`${receipt.reference}.txt`}
                href={'data:text/plain;charset=utf-8,' + encodeURIComponent(`${t('partners.title')}\n${receipt.reference}\n${t('partners.lookup')}\n${window.location.origin}/partners/track`)}>
                <Download size={16} aria-hidden />{t('partners.saveReference')}
              </a>
              <Link className={e.link} href="/partners/track">{t('partners.track')} <ArrowRight size={16} aria-hidden /></Link>
            </div>
          </>
        ) : (
          <>
            <ol className={s.steps}>
              {(['partners.goal', 'partners.details', 'common.review'] as const).map((label, index) => (
                <li key={label} aria-current={step === index + 1 ? 'step' : undefined} data-reached={index < step}>
                  {index + 1}. {t(label)}
                </li>
              ))}
            </ol>
            <h2 id="step-title">{t(`partners.${headings[step - 1]}`)}</h2>
            <form className={e.fields} onSubmit={submit} aria-labelledby="step-title">
              <fieldset disabled={pending || !draft.submissionId} key={step}>
                {step === 1 && (
                  <>
                    <div role="radiogroup" aria-labelledby="step-title" className={s.goals}>
                      {programmes[industry].goals.map((goal: Goal) => (
                        <label key={goal}>
                          <input type="radio" name="goal" value={goal} required checked={draft.goal === goal}
                            onChange={() => update({ goal })} />
                          {t(`partners.${goal}`)}
                        </label>
                      ))}
                    </div>
                    <label>{t('partners.market')}
                      <input name="location" required minLength={2} maxLength={100} value={draft.location}
                        onChange={event => update({ location: event.target.value })} />
                    </label>
                  </>
                )}
                {step === 2 && (
                  <>
                    <label>{t('common.fullName')}
                      <input name="name" autoComplete="name" required minLength={2} maxLength={100} value={draft.name}
                        onChange={event => update({ name: event.target.value })} />
                    </label>
                    <label>{t('authentication.emailAddress')}
                      <input name="email" autoComplete="email" type="email" required maxLength={254} value={draft.email}
                        onChange={event => update({ email: event.target.value })} />
                    </label>
                    <label>{t('partners.company')} <span>{t('workspace.optional')}</span>
                      <input name="company" autoComplete="organization" maxLength={120} value={draft.company}
                        onChange={event => update({ company: event.target.value })} />
                    </label>
                    <label>{t('partners.notes')} <span>{t('workspace.optional')}</span>
                      <textarea name="message" rows={3} maxLength={1000} value={draft.message}
                        onChange={event => update({ message: event.target.value })} />
                    </label>
                  </>
                )}
                {step === 3 && validGoal(industry, draft.goal) && (
                  <>
                    <div className={s.summary}>
                      <div>
                        <strong>{t('partners.goal')}</strong>
                        <button type="button" onClick={() => go(1)}>{t('common.edit')}</button>
                        <p>{t(`partners.${draft.goal}`)}</p>
                        <p>{draft.location}</p>
                      </div>
                      <div>
                        <strong>{t('partners.details')}</strong>
                        <button type="button" onClick={() => go(2)}>{t('common.edit')}</button>
                        <p>{draft.name}</p><p>{draft.email}</p><p>{draft.company}</p><p>{draft.message}</p>
                      </div>
                    </div>
                    <p>{t('partners.privacy')} <Link className="underline" href="/privacy-policy">{t('navigation.privacyPolicy')}</Link></p>
                  </>
                )}
                {error && <p className={s.error} role="alert">{error}</p>}
                <div className={s.actions}>
                  {step > 1 && <button type="button" className={e.link} onClick={() => go(step === 3 ? 2 : 1)}>
                    <ArrowLeft size={16} aria-hidden />{t('common.back')}
                  </button>}
                  <button type="submit" className={e.button}>
                    {pending ? t('common.submitting') : step === 3 ? t('partners.send') : t('common.continue')}
                    <ArrowRight size={16} aria-hidden />
                  </button>
                </div>
              </fieldset>
            </form>
            {saved && <div className={s.draft}>
              <span>{t('partners.saved')}</span>
              <button type="button" disabled={pending} onClick={() => { clear(); setError(''); }}>{t('partners.discard')}</button>
            </div>}
          </>
        )}
      </div>
    </Frame>
  );
}
