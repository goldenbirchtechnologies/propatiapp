'use client';

import { useEffect, useState } from 'react';
import { Check, Copy } from 'lucide-react';

export function CopyOverview({ text }: { text: string }) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');

  useEffect(() => {
    if (status === 'idle') return;
    const timer = window.setTimeout(() => setStatus('idle'), status === 'copied' ? 2500 : 6000);
    return () => window.clearTimeout(timer);
  }, [status]);

  async function copyText() {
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
        onClick={copyText}
        className="inline-flex min-h-10 items-center gap-2 rounded-sm text-sm font-semibold text-primary hover:underline hover:underline-offset-4"
      >
        <Icon className="size-4" aria-hidden="true" />
        <span aria-live="polite">{status === 'copied' ? 'Copied' : 'Copy text'}</span>
      </button>
      <span role="status" className={status === 'failed' ? 'mt-2 w-full text-sm text-foreground' : 'sr-only'}>
        {status === 'failed' && 'Clipboard unavailable. Select the text below to copy it manually.'}
      </span>
    </>
  );
}
