'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import DojahWidgetClient from '@/components/verification/DojahWidgetClient';
import PaystackDedicatedAccountCard from '@/components/payments/PaystackDedicatedAccountCard';
import { DCallout, DPill } from '@/components/onboarding/dossier/primitives';
import { getDojahWorkflow } from '@/lib/dojah-workflows';
import type { StepProps } from './types';

/** Identity is provider-hosted; PropatiBox never renders a raw NIN/BVN input. */
export default function IdentityStep({ role, facts, onSaved }: Pick<StepProps, 'role' | 'onSaved'> & { facts: Pick<StepProps['facts'], 'idVerified'>; stepId?: string }) {
  const copyText = useTranslations();
  const workflow = getDojahWorkflow(role);

  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (facts.idVerified) {
    return (
      <div className="flex flex-col items-start gap-3">
        <DCallout icon={<ShieldCheck className="h-4 w-4" />} title={copyText('common.identityVerified')}>
          Your identity has cleared the Dojah KYC check. Listings, agreements and rent collections
          are unlocked according to your role.
        </DCallout>
        <DPill tone="mint">KYC complete</DPill>
        <PaystackDedicatedAccountCard />
      </div>
    );
  }

  async function handleComplete(result: { success: boolean; error?: string }) {
    if (!result.success) {
      setError(result.error || 'Dojah could not complete the verification. Please try again.');
      return;
    }

    setChecking(true);
    setError(null);
    try {
      for (let attempt = 0; attempt < 10; attempt += 1) {
        const response = await fetch('/api/verification/dojah/status', { cache: 'no-store' });
        const json = await response.json().catch(() => ({}));
        const status = json?.data?.status;
        if (status === 'approved') {
          await onSaved();
          return;
        }
        if (status === 'rejected') {
          setError('Your verification was not approved. Please retry with a clear document and good lighting.');
          return;
        }
        await new Promise((resolve) => window.setTimeout(resolve, 1500));
      }
      setError('Verification is still processing. Refresh this step shortly to see the latest status.');
    } catch {
      setError('We could not refresh your verification status. Please try again shortly.');
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="space-y-5">
      <DCallout icon={<Lock className="h-4 w-4" />} title="Secure identity check">
        {workflow?.description || 'Dojah securely collects the required verification details and sends PropatiBox a signed result.'}
      </DCallout>
      {workflow && (
        <div className="rounded-xl border border-border bg-muted/40 p-4">
          <p className="text-sm font-medium">{workflow.title}</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {workflow.requirements.map((requirement) => (
              <div key={requirement.id} className="rounded-lg border border-border/70 bg-background/50 p-3">
                <p className="text-xs font-medium">{requirement.label}</p>
                <p className="mt-1 text-xs text-muted-foreground">{requirement.description}</p>
              </div>
            ))}
          </div>
        </div>
      )}
      <DojahWidgetClient
        type="custom"
        metadata={{ purpose: 'identity_and_dedicated_rent_account', liveness: 'optional' }}
        triggerLabel={checking ? 'Confirming verification…' : 'Verify securely with Dojah'}
        onComplete={handleComplete}
      />
      {error && <p className="text-sm font-medium text-[#ba1a1a]">{error}</p>}
    </div>
  );
}
