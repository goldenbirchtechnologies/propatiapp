'use client';

import { useTranslations } from 'next-intl';
import { Search } from 'lucide-react';

interface GlobalSearchProps {
  userRole?: string;
}

export default function GlobalSearch({ userRole }: GlobalSearchProps) {
  const copyText = useTranslations();

  const openSearch = () => {
    window.dispatchEvent(
      new CustomEvent('propati:open-command', {
        detail: { query: '', userRole },
      })
    );
  };

  return (
    <button
      type="button"
      onClick={openSearch}
      className="landlord-global-search hidden h-9 min-w-0 w-full max-w-lg items-center gap-2 rounded-lg border border-border bg-card px-3 text-left text-sm text-muted-foreground transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:flex"
      data-workspace-search aria-label={copyText('navigation.searchWorkspacePages')}
    >
      <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate">{copyText('navigation.searchWorkspace')}</span>
      <kbd className="rounded border border-border bg-muted/50 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
        Ctrl K
      </kbd>
    </button>
  );
}
