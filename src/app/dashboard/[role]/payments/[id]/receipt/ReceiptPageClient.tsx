'use client';

import { useTranslations } from 'next-intl';
import { Loader2, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useParams, useRouter } from 'next/navigation';
import { useTransaction } from '@/hooks/usePayments';
import { Receipt } from '@/components/payments/receipt';

interface ReceiptPageClientProps {
  transactionId: string;
}

export default function ReceiptPageClient({ transactionId }: ReceiptPageClientProps) {
  const copyText = useTranslations();

  const router = useRouter();
  const { role } = useParams<{ role: string }>();
  const { data: transaction, isLoading } = useTransaction(transactionId);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-zinc-600 dark:text-zinc-400" />
      </div>
    );
  }

  if (!transaction) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-2xl font-bold mb-2">Transaction Not Found</h2>
          <p className="text-zinc-600 dark:text-zinc-400 mb-4">
            Unable to load receipt for this transaction
          </p>
          <Button onClick={() => router.push(role === 'tenant' ? '/dashboard/tenant/payments' : '/dashboard/payments')}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Transactions
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-muted/30 py-8">
      <div className="container max-w-4xl mx-auto px-4">
        <div className="mb-6 no-print">
          <Button variant="ghost" onClick={() => router.back()}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            {copyText('common.back')}
          </Button>
        </div>
        <Receipt transaction={transaction} />
      </div>
    </div>
  );
}