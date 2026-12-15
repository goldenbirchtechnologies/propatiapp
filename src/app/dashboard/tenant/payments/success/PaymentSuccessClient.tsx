'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CircleAlert, Clock3, Printer } from 'lucide-react';
import { SuccessCheck } from '@/components/ui/success-check';
import { CopyReference, DownloadButton } from '@/components/payments/TenantFinanceUI';
import { isConfirmedPayment, localDate, money } from '@/lib/tenant-payments';

type Transaction = {
  id: string;
  reference: string;
  amount: string;
  currency: string;
  status: string;
  paidAt: string | null;
};

export default function PaymentSuccessClient() {
  const copyText = useTranslations();

  const params = useSearchParams();
  const reference = params.get('reference') || params.get('ref') || params.get('trxref');
  const [txn, setTxn] = useState<Transaction>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setTxn(undefined);
    setError('');
    if (!reference) {
      setError('No payment reference was returned. Check your payment history for the latest status.');
      return;
    }
    const controller = new AbortController();
    fetch('/api/payments/verify/' + encodeURIComponent(reference), { signal: controller.signal })
      .then(async (response) => {
        const result = await response.json();
        if (controller.signal.aborted) return;
        if (!response.ok || !result.success || !isConfirmedPayment(result.transaction?.status)) {
          setError(result.error || 'This payment has not been confirmed yet.');
          return;
        }
        setTxn(result.transaction);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError('We couldn’t verify this payment. Check again before paying.');
      });
    return () => controller.abort();
  }, [reference, attempt]);

  const Icon = txn ? SuccessCheck : error ? CircleAlert : Clock3;
  return (
    <section
      className="tenant-finance mx-auto !max-w-xl rounded-2xl border border-border bg-card !p-6 text-center sm:!p-9"
      aria-live="polite"
    >
      <Icon className={'mx-auto mb-5 ' + (error ? 'text-amber-600' : 'text-primary')} size={42} />
      <h1>{txn ? 'Payment confirmed' : error ? 'Payment not confirmed' : 'Checking payment…'}</h1>
      {error && <p className="mt-3 text-muted-foreground">{error}</p>}
      {txn && (
        <>
          <p className="my-6 break-words text-3xl font-semibold">
            {money(Number(txn.amount), txn.currency)}
          </p>
          <dl className="mb-6 space-y-4 border-y border-border py-5">
            <div className="flex flex-wrap justify-between gap-2">
              <dt>{copyText('common.reference')}</dt>
              <dd>
                <CopyReference reference={txn.reference} />
              </dd>
            </div>
            <div className="flex justify-between">
              <dt>Paid on</dt>
              <dd>{localDate(txn.paidAt)}</dd>
            </div>
          </dl>
        </>
      )}
      <div className="mt-5 flex flex-wrap justify-center gap-3 print:hidden">
        {txn && (
          <>
            <DownloadButton
              label={copyText('workspace.downloadReceipt')}
              filename={'receipt-' + txn.reference + '.pdf'}
              href={'/api/payments/transactions/' + txn.id + '/receipt'}
            />
            <button className="finance-button" onClick={() => window.print()}>
              <Printer size={16} />
              {copyText('workflow.print')}
            </button>
          </>
        )}
        {error && reference && (
          <button className="finance-button" onClick={() => setAttempt((value) => value + 1)}>
            Check again
          </button>
        )}
        <Link className="finance-button primary" href="/dashboard/tenant/payments">
          {copyText('workflow.backPayments')}
        </Link>
      </div>
    </section>
  );
}
