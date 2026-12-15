'use client';

import { useTranslations } from 'next-intl';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function AgentListingsError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const copyText = useTranslations();

  return (
    <div className="rounded-xl border border-red-200 bg-white p-8 text-center dark:border-red-500/25 dark:bg-zinc-950">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-300">
        <AlertTriangle className="h-5 w-5" />
      </div>
      <h1 className="text-2xl mt-4 text-lg font-semibold text-zinc-950 dark:text-white tracking-tight">Listings could not be loaded</h1>
      <p className="mx-auto mt-2 max-w-md text-sm text-zinc-600 dark:text-zinc-400">
        Your assignments and marketplace adverts are still safe. Retry the page connection to load the workspace again.
      </p>
      <Button type="button" onClick={reset} className="mt-5 bg-emerald-700 text-white hover:bg-emerald-800">
        <RefreshCw className="mr-2 h-4 w-4" />
        {copyText('common.retry')}
      </Button>
    </div>
  );
}
