'use client';

import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';

type Deposit = {
  id: string;
  amount: number;
  refundAmount: number;
  refundedAmount: number;
  deductionAmount: number;
  status: string;
};

export default function TenancyDepositReview({ agreementId, role }: { agreementId: string; role: string }) {
  const [deposit, setDeposit] = useState<Deposit | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/tenancy-deposits?agreementId=${encodeURIComponent(agreementId)}`, { cache: 'no-store' })
      .then(async (response) => {
        const payload = (await response.json().catch(() => null)) as { data?: Deposit | null; error?: string } | null;
        if (!response.ok) throw new Error(payload?.error || 'Could not load caution deposit.');
        if (active) setDeposit(payload?.data || null);
      })
      .catch((requestError) => { if (active) setError(requestError instanceof Error ? requestError.message : 'Could not load caution deposit.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [agreementId]);

  if (loading || error || !deposit) return null;

  async function approveRefund() {
    setSubmitting(true);
    setError(null);
    try {
      const response = await fetch(`/api/tenancy-deposits/${deposit!.id}/approve-refund`, { method: 'POST' });
      const payload = (await response.json().catch(() => null)) as { data?: Deposit; error?: string } | null;
      if (!response.ok || !payload?.data) throw new Error(payload?.error || 'Could not start the refund.');
      setDeposit(payload.data);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not start the refund.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mb-6 rounded-xl border border-primary/20 bg-primary/5 p-5 dark:bg-primary/10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 font-semibold text-zinc-900 dark:text-white"><ShieldCheck className="h-5 w-5 text-primary" /> Caution deposit ledger</h2>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">₦{deposit.amount.toLocaleString()} is ring-fenced and is not withdrawable from the landlord wallet while held.</p>
          <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-primary">Status: {deposit.status.replaceAll('_', ' ')}</p>
        </div>
        {role === 'landlord' && deposit.status === 'refund_requested' ? (
          <Button type="button" onClick={approveRefund} disabled={submitting} className="shrink-0 bg-primary text-white hover:bg-primary/90">
            {submitting ? 'Starting refund…' : 'Approve full refund'}
          </Button>
        ) : null}
      </div>
      {error ? <p className="mt-3 text-xs text-red-500">{error}</p> : null}
      {deposit.status === 'refund_pending' ? <p className="mt-3 text-xs text-zinc-600 dark:text-zinc-300">Paystack is processing the refund. The signed provider webhook will close the deposit.</p> : null}
    </div>
  );
}
