'use client';

import { useTranslations } from 'next-intl';
import { AlertTriangle, RefreshCw } from 'lucide-react';

export default function NewAgentListingError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const copyText = useTranslations();

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      <div
        className="rounded-xl border border-red-200 bg-white p-7 text-center dark:border-red-500/25 dark:bg-zinc-900"
        role="alert"
      >
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <h1 className="text-2xl mt-4 text-lg font-semibold text-zinc-950 dark:text-white tracking-tight">
          Eligible properties could not be loaded
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-zinc-600 dark:text-zinc-400">
          Your assignments and listing permissions have not been changed. Retry the
          page connection to check eligibility again.
        </p>
        <button
          type="button"
          onClick={reset}
          className="mt-5 inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-zinc-900"
        >
          <RefreshCw className="h-4 w-4" />
          {copyText('common.retry')}
        </button>
      </div>
    </div>
  );
}
