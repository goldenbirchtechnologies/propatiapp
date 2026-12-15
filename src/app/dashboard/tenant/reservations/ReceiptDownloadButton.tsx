'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { FileText } from 'lucide-react';

export default function ReceiptDownloadButton({ transactionId }: { transactionId: string }) {
  const copyText = useTranslations();

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  async function downloadReceipt() {
    setLoading(true);
    setMessage(null);
    setFailed(false);
    try {
      const response = await fetch(`/api/payments/transactions/${transactionId}/receipt`, { cache: 'no-store' });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.error || 'Receipt download failed. Please try again.');
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `receipt-${transactionId.replace(/[^a-zA-Z0-9_-]/g, '')}.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage('Receipt download started.');
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'Receipt download failed. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return <div className="mt-3">
    <button type="button" onClick={downloadReceipt} disabled={loading} className="inline-flex min-h-9 items-center gap-2 rounded-md border border-zinc-200 px-3 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"><FileText className="h-4 w-4" />{loading ? 'Preparing receipt…' : copyText('workspace.downloadReceipt')}</button>
    {message && <p role={failed ? 'alert' : 'status'} className={`mt-2 text-xs ${failed ? 'text-rose-700 dark:text-rose-300' : 'text-emerald-800 dark:text-emerald-300'}`}>{message}</p>}
  </div>;
}
