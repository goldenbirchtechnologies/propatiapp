'use client';

import { useTranslations } from 'next-intl';
import { workspacePath } from '@/lib/workspace-selection';

export function OrganizationSwitcher({ name }: { name?: string | null }) {
  const t = useTranslations('workspaces');
  return (
    <a href={workspacePath} title={t('switch')} aria-label={name ? t('switch') + ' · ' + name : t('switch')}
      className="block max-w-44 truncate font-medium hover:underline">
      {name || t('switch')}
    </a>
  );
}
