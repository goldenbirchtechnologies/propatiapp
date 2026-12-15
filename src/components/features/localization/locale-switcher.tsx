'use client';

import { ChevronDown, Globe, LoaderCircle } from 'lucide-react';
import { createContext, useContext, useEffect, useState, useTransition, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { NextIntlClientProvider, useLocale, useTranslations } from 'next-intl';
import { isLanguage, languages, type Language } from '@/i18n/config';
import { messageFallback, type Catalog } from '@/i18n/catalog';
import { saveLanguage } from '@/i18n/actions';

const Selection = createContext({busy: false, failed: false, change: (_value: string) => {}});

export function LanguageProvider({locale, messages, timeZone, children}: {locale: Language; messages: Catalog; timeZone: string; children: ReactNode}) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);
  const busy = !ready || saving || pending;
  useEffect(() => setReady(true), []);

  useEffect(() => {
    document.documentElement.lang = locale;
    if (busy) return;
    const controller = new AbortController();
    async function sync() {
      if (document.hidden) return;
      try {
        const response = await fetch('/api/public/language', {cache: 'no-store', signal: controller.signal});
        if (!response.ok) return;
        const {language} = await response.json();
        if (isLanguage(language) && language !== locale && !controller.signal.aborted) router.refresh();
      } catch { /* Retry on the next foreground event. */ }
    }
    const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('propati-language') : null;
    channel?.addEventListener('message', sync);
    window.addEventListener('focus', sync);
    const timer = window.setInterval(sync, 120000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener('focus', sync);
      channel?.close();
    };
  }, [busy, locale, router]);

  function change(value: string) {
    if (busy || !isLanguage(value) || locale === value) return;
    setFailed(false);
    setSaving(true);
    startTransition(() => {
      void saveLanguage(value).then(ok => {
        if (!ok) { setFailed(true); return; }
        if (typeof BroadcastChannel === 'function') {
          const channel = new BroadcastChannel('propati-language');
          channel.postMessage('changed');
          channel.close();
        }
      }).catch(() => setFailed(true)).finally(() => setSaving(false));
    });
  }

  return (
    <NextIntlClientProvider locale={locale} messages={messages} timeZone={timeZone} getMessageFallback={messageFallback}>
      <Selection.Provider value={{busy, failed, change}}>{children}</Selection.Provider>
    </NextIntlClientProvider>
  );
}

export function LocaleSwitcher({id}: {id?: string}) {
  const locale = useLocale();
  const t = useTranslations('language');
  const {busy, failed, change} = useContext(Selection);
  const Icon = busy ? LoaderCircle : Globe;
  return (
    <span className="relative inline-flex shrink-0 items-center gap-1 rounded-lg text-sm font-medium text-inherit hover:bg-current/5 focus-within:ring-2 focus-within:ring-emerald-500">
      <Icon aria-hidden size={15} className={busy ? 'animate-spin' : 'hidden sm:block'} />
      <select id={id} aria-label={t('choose')} aria-busy={busy} disabled={busy} value={locale}
        onChange={event => change(event.target.value)}
        className="h-10 cursor-pointer appearance-none rounded-lg border-0 bg-transparent bg-none py-0 pl-1 pr-5 text-sm text-inherit focus:outline-none focus:ring-0 disabled:cursor-progress">
        {Object.entries(languages).map(([code, name]) =>
          <option className="bg-background text-foreground" key={code} value={code} lang={code}>{name}</option>)}
      </select>
      <ChevronDown aria-hidden size={14} className="pointer-events-none absolute right-1" />
      {failed && <span role="alert" className="absolute right-0 top-full z-50 w-48 rounded-lg bg-background p-3 text-sm text-foreground shadow-lg">{t('error')}</span>}
    </span>
  );
}

export function LanguageSetting() {
  const t = useTranslations('language');
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-background px-4 py-2 text-foreground">
      <span className="text-sm font-medium">{t('choose')}</span>
      <LocaleSwitcher />
    </div>
  );
}
