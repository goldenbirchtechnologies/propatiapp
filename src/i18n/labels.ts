import { useMessages, useLocale } from 'next-intl';
import { useCallback } from 'react';
import english from '../../messages/en.json';

// Only for application-owned configuration shared with routing and search.
// Never run a name, address, message, document, or arbitrary API text through this lookup.
const labels = new Map<string, [keyof typeof english, string]>();
for (const area of ['comparisonFields', 'propertyTools', 'workflow', 'discovery', 'listingActions', 'setupSteps', 'navigation', 'common', 'authentication', 'public', 'onboarding', 'dashboard', 'account', 'events', 'workspace', 'sections'] as const) {
  for (const [key, value] of Object.entries(english[area])) {
    if (!value.includes('{')) labels.set(value.toLowerCase(), [area, key]);
  }
}

export function useStaticLabel() {
  const messages = useMessages();
  const locale = useLocale();
  return useCallback((value: string | undefined) => {
    if (!value || locale === 'en') return value;
    const match = labels.get(value.toLowerCase());
    if (!match) return value;
    const [area, key] = match;
    return (messages[area] as Record<string, string>)[key] || value;
  }, [messages, locale]);
}
