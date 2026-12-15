import { renderToStaticMarkup as render } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import type { Language } from '@/i18n/config';
import en from '../../messages/en.json';
import yo from '../../messages/yo.json';
import ha from '../../messages/ha.json';
import ig from '../../messages/ig.json';

const catalogs = {en, yo, ha, ig};

export function renderToStaticMarkup(element: ReactNode, locale: Language = 'en') {
  return render(<NextIntlClientProvider locale={locale} messages={catalogs[locale]} timeZone="Africa/Lagos">
    {element}
  </NextIntlClientProvider>);
}
