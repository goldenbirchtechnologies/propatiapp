'use client';

import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { DCallout } from '@/components/onboarding/dossier/primitives';
import DojahBvnWidgetClient from '@/components/verification/DojahBvnWidgetClient';

type Props = {
  bankCode: string;
  accountNumber: string;
};

export default function PaystackPayoutValidation({ bankCode, accountNumber }: Props) {
  const [bvnVerified, setBvnVerified] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function validatePayoutAccount() {
    setError(null);
    setMessage(null);

    if (!bankCode || !/^\d{10,12}$/.test(accountNumber)) {
      setError('Select a bank and enter a valid account number first.');
      return;
    }

    if (!bvnVerified) {
      setError('Complete standalone BVN verification with Dojah first.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch('/api/paystack/dedicated-account/assign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountNumber, bankCode }),
      });
      const payload = (await response.json().catch(() => null)) as
        | { message?: string; error?: string; status?: string }
        | null;

      if (!response.ok) {
        if (payload?.error === 'BVN_REQUIRED') setBvnVerified(false);
        throw new Error(payload?.message || 'Paystack could not validate this payout account.');
      }

      setMessage(
        payload?.status === 'active'
          ? 'Paystack payout account enabled.'
          : 'Paystack received the request. We will finish validation shortly.',
      );
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Validation failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mt-5">
      <DCallout icon={<ShieldCheck className="h-4 w-4" />} title="Paystack payout validation" tone="neutral">
        BVN is not part of the role identity workflow. When Paystack requires it, verify it once
        through the standalone Dojah widget below. PropatiBox never asks you to type the raw BVN.
      </DCallout>

      <div className="mt-3 rounded-[8px] border border-[var(--outline-variant)] p-3">
        <DojahBvnWidgetClient
          onComplete={(result) => {
            setBvnVerified(result.success);
            setError(result.success ? null : result.error || 'BVN verification was not completed.');
            if (result.success) setMessage('BVN verified by Dojah. Continue to enable Paystack payouts.');
          }}
        />

        <button
          type="button"
          onClick={validatePayoutAccount}
          disabled={submitting || !bvnVerified || !bankCode || !accountNumber}
          className="mt-3 rounded-[6px] bg-[var(--accent)] px-3 py-2 text-[12px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting ? 'Validating…' : 'Enable Paystack payouts'}
        </button>

        {message ? <p className="mt-2 text-[12px] text-[var(--accent)]">{message}</p> : null}
      </div>
    </div>
  );
}
