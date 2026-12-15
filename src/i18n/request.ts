import { getRequestConfig } from 'next-intl/server';
import { loadCatalog, messageFallback } from './catalog';
import { readPreferences } from './preference';

export default getRequestConfig(async () => {
  const {locale, timeZone} = await readPreferences();
  return {locale, timeZone, messages: await loadCatalog(locale), getMessageFallback: messageFallback};
});
