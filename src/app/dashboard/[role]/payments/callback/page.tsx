'use client';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { Clock3, RefreshCw } from 'lucide-react';
import { SuccessCheck } from '@/components/ui/success-check';
import { DownloadButton } from '@/components/payments/TenantFinanceUI';

export default function PaymentCallbackPage() {
  const copyText = useTranslations();

  const params = useParams<{ role: string }>();
  const query = useSearchParams();
  const reference = query.get('reference') || query.get('trxref');
  const base = `/dashboard/${params.role}/payments`;
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<'checking' | 'confirmed' | 'waiting' | 'error'>('checking');
  const [message, setMessage] = useState('');
  const [id, setId] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    if (!reference) {
      setState('error');
      setMessage(
        'No payment reference was returned. Open your payments to check the latest status.',
      );
      return;
    }
    setState('checking');
    fetch(`/api/payments/verify/${encodeURIComponent(reference)}`, { signal: controller.signal })
      .then(async (response) => {
        const body = await response.json();
        if (controller.signal.aborted) return;
        if (response.ok && body.success) {
          setState('confirmed');
          setId(body.transaction?.id || '');
          setMessage('Your payment is confirmed. Your receipt is ready.');
        } else {
          setState(body.retryable ? 'waiting' : 'error');
          setMessage(
            body.error ||
              'We could not confirm this payment yet. Check its status before paying again.',
          );
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setState('error');
          setMessage(
            'Could not reach the payment provider. Check again before making another payment.',
          );
        }
      });
    return () => controller.abort();
  }, [reference, attempt]);
  return (
    <main className="tenant-finance max-w-xl pt-20">
      <section className="finance-success flex-col items-start">
        {state === 'confirmed' ? <SuccessCheck size={40} /> : <Clock3 size={40} />}
        <div>
          <h1>
            {state === 'confirmed'
              ? 'Payment confirmed'
              : state === 'checking'
                ? 'Checking your payment'
                : state === 'waiting'
                  ? 'Awaiting confirmation'
                  : 'Check your payment status'}
          </h1>
          <p className="mt-4" role="status">
            {state === 'checking'
              ? 'Please wait while we check with the payment provider.'
              : message}
          </p>
          <div className="finance-actions">
            {state !== 'confirmed' && (
              <button
                className="finance-button primary"
                disabled={state === 'checking'}
                onClick={() => setAttempt((n) => n + 1)}
              >
                <RefreshCw size={15} />
                Check again
              </button>
            )}
            {id && state === 'confirmed' && (
              <DownloadButton
                href={`/api/payments/transactions/${id}/receipt`}
                filename={`receipt-${id}.pdf`}
              />
            )}
            <Link
              className="finance-button"
              href={id && params.role === 'tenant' ? `${base}?transaction=${id}` : base}
            >
              {copyText('workflow.backPayments')}
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
