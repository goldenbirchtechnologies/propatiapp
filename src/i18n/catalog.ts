import english from '../../messages/en.json';
import type { Language } from './config';

export type Catalog = typeof english;
declare module 'next-intl' {
  interface AppConfig {
    Locale: Language;
    Messages: Catalog;
  }
}

export function messageFallback({namespace, key}: {namespace?: string; key: string}) {
  const path = namespace ? namespace + '.' + key : key;
  console.error('[i18n] Missing or invalid message', path);
  const value = path.split('.').reduce<unknown>((node, part) =>
    node && typeof node === 'object' && Object.hasOwn(node, part)
      ? (node as Record<string, unknown>)[part] : undefined, english);
  return typeof value === 'string' && !value.includes('{') ? value : '…';
}

const loaders = {
  yo: () => import('../../messages/yo.json'),
  ha: () => import('../../messages/ha.json'),
  ig: () => import('../../messages/ig.json'),
};

export async function loadCatalog(locale: Language): Promise<Catalog> {
  if (locale === 'en') return english;
  const messages = (await loaders[locale]()).default;
  let missing = false;
  for (const [area, strings] of Object.entries(english)) {
    const translated = messages[area as keyof Catalog] as Record<string, string>;
    for (const key of Object.keys(strings)) {
      if (!translated?.[key]?.trim()) {
        console.error('[i18n] Missing message', locale, area, key);
        missing = true;
      }
    }
  }
  if (!missing) return messages;
  return Object.fromEntries(Object.entries(english).map(([ns, source]) => [
    ns, {...source, ...Object.fromEntries(Object.entries(messages[ns as keyof Catalog] ?? {}).filter(([,v])=>v?.trim()))}
  ])) as Catalog;
}
