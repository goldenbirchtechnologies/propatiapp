'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Check, Copy } from 'lucide-react';

export function CopyOverview({ text }: { text: string }) {
  const copyText = useTranslations();

  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');

  useEffect(() => {
    if (status === 'idle') return;
    const timer = window.setTimeout(() => setStatus('idle'), status === 'copied' ? 2500 : 6000);
    return () => window.clearTimeout(timer);
  }, [status]);

  async function copyOverview() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus('copied');
    } catch {
      setStatus('failed');
    }
  }

  const Icon = status === 'copied' ? Check : Copy;

  return (
    <>
      <button
        type="button"
        onClick={copyOverview}
        className="inline-flex min-h-10 items-center gap-2 rounded-sm text-sm font-semibold text-primary hover:underline hover:underline-offset-4"
      >
        <Icon className="size-4" aria-hidden="true" />
        <span aria-live="polite">{status === 'copied' ? copyText('workspace.copied') : copyText('sections.copy')}</span>
      </button>
      <span role="status" className={status === 'failed' ? 'mt-2 w-full text-sm text-foreground' : 'sr-only'}>
        {status === 'failed' && copyText('sections.noClipboard')}
      </span>
    </>
  );
}
