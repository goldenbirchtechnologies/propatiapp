'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Landmark, Wallet } from 'lucide-react';
import { onboardingLandlordSettlementSchema } from '@/lib/validators';
import {
  DCallout,
  DCheckboxRow,
  DCurrency,
  DField,
  DGrid,
  DInput,
  DSelect,
} from '@/components/onboarding/dossier/primitives';
import { formatNaira } from '@/components/onboarding/dossier/role-meta';
import PaystackPayoutValidation from '@/components/payments/PaystackPayoutValidation';
import { issuesOf, firstIssue } from './_shared';
import {
  bankNameForCode,
  SettlementAccountNote,
  useAccountResolution,
  useBankDirectory,
} from './_settlement';
import type { LandlordWorkspace } from '@/lib/landlord-profile/types';

const LEASE_TERMS = [
  { value: '6m', label: '6 months' },
  { value: '12m', label: '12 months' },
  { value: '24m', label: '24 months' },
  { value: 'flexible', label: 'Flexible' },
] as const;

/**
 * Where rent lands and how the caution deposit is ring-fenced. The commission
 * consent is a literal `true` in the schema, so it cannot be submitted
 * unchecked.
 */
export default function LandlordSettlementStep({
  fees,
  defaults,
  onSubmit,
  onError,
}: {
  fees: LandlordWorkspace['platformFees'];
  defaults: LandlordWorkspace['rentDefaults'];
  onSubmit: (payload: unknown) => Promise<void>;
  onError: (message: string) => void;
}) {
  const copyText = useTranslations();

  const [bankCode, setBankCode] = useState('');
  const [accountName, setAccountName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [targetMonthlyRent, setTargetMonthlyRent] = useState(defaults.targetMonthlyRent);
  const [targetAnnualRent, setTargetAnnualRent] = useState(defaults.targetAnnualRent);
  const [securityDeposit, setSecurityDeposit] = useState(defaults.securityDeposit);
  const [preferredLeaseDuration, setPreferredLeaseDuration] = useState(
    defaults.preferredLeaseDuration
  );
  const [commissionConsent, setCommissionConsent] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const monthly = Number(targetMonthlyRent);
  const derivedAnnual = Number.isFinite(monthly) && monthly > 0 ? monthly * 12 : null;

  const { banks, loading: banksLoading, error: banksError } = useBankDirectory();

  const { preview, checking } = useAccountResolution(accountNumber, bankCode, {
    onResolved: (resolvedName) => setAccountName((current) => current || resolvedName),
  });

  const bankName = bankNameForCode(banks, bankCode);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFieldErrors({});

    const parsed = onboardingLandlordSettlementSchema.safeParse({
      bankName,
      bankCode: bankCode || undefined,
      accountName,
      accountNumber,
      targetMonthlyRent: targetMonthlyRent === '' ? undefined : Number(targetMonthlyRent),
      targetAnnualRent: targetAnnualRent === '' ? undefined : Number(targetAnnualRent),
      securityDeposit: securityDeposit === '' ? undefined : Number(securityDeposit),
      preferredLeaseDuration,
      commissionConsent: commissionConsent ? true : undefined,
    });

    if (!parsed.success) {
      setFieldErrors(issuesOf(parsed.error));
      onError(firstIssue(parsed.error));
      return;
    }

    await onSubmit(parsed.data);
  }

  return (
    <form id="landlord-settlement" onSubmit={handleSubmit}>
      <DCallout icon={<Landmark className="h-4 w-4" />} title={copyText('operations.settlementAccount')} className="mb-5">
        Rent is collected into a protected collection account and swept to this NUBAN. Use the
        account name that matches the verified owner.
      </DCallout>

      <DGrid cols={2}>
        <DField
          label={copyText('common.bank')}
          required
          note={banksLoading ? 'Loading…' : undefined}
          error={fieldErrors.bankName ?? fieldErrors.bankCode}
          hint={banksError ?? undefined}
        >
          <DSelect
            aria-label={copyText('common.bank')}
            value={bankCode}
            onChange={(e) => {
              setAccountName('');
              setBankCode(e.target.value);
            }}
            placeholder={banksLoading ? copyText('workspace.loadingBanks') : copyText('workflow.bank')}
            disabled={banksLoading || banks.length === 0}
          >
            {banks.map((b) => (
              <option key={b.code} value={b.code}>
                {b.name}
              </option>
            ))}
          </DSelect>
        </DField>

        <DField label={copyText('common.accountName')} required error={fieldErrors.accountName}>
          <DInput
            aria-label={copyText('common.accountName')}
            value={accountName}
            onChange={(e) => setAccountName(e.target.value)}
            placeholder="As it appears on the statement"
          />
        </DField>

        <DField
          label={copyText('common.accountNumber')}
          required
          note="NUBAN · 10–12 digits"
          error={fieldErrors.accountNumber}
        >
          <DInput
            aria-label={copyText('common.accountNumber')}
            value={accountNumber}
            onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, '').slice(0, 12))}
            placeholder="0123456789"
            inputMode="numeric"
            mono
          />
        </DField>
      </DGrid>

      <SettlementAccountNote preview={preview} checking={checking} />

      <details className="mt-4 text-sm">
        <summary className="cursor-pointer font-medium">
          Additional Paystack validation (if requested)
        </summary>
        <PaystackPayoutValidation bankCode={bankCode} accountNumber={accountNumber} />
      </details>

      <div className="my-5 h-px w-full bg-[var(--surface-container-high)]" />

      <p className="dossier-eyebrow mb-3 flex items-center gap-1.5 text-[var(--on-surface-variant)]">
        <Wallet className="h-3.5 w-3.5" /> Rent expectations
      </p>

      <DGrid cols={3}>
        <DField
          label="Target monthly rent"
          note="₦"
          error={fieldErrors.targetMonthlyRent}
          hint={derivedAnnual != null ? `${formatNaira(derivedAnnual)} per annum` : undefined}
        >
          <DCurrency
            value={targetMonthlyRent}
            onChange={(e) => setTargetMonthlyRent(e.target.value.replace(/[^\d.]/g, ''))}
            placeholder="500,000.00"
            inputMode="decimal"
          />
        </DField>

        <DField label="Annual target" note="₦" error={fieldErrors.targetAnnualRent}>
          <DCurrency
            value={targetAnnualRent}
            onChange={(e) => setTargetAnnualRent(e.target.value.replace(/[^\d.]/g, ''))}
            placeholder={derivedAnnual != null ? String(derivedAnnual) : '6,000,000.00'}
            inputMode="decimal"
          />
        </DField>

        <DField
          label={copyText('workflow.deposit')}
          note="₦"
          error={fieldErrors.securityDeposit}
          hint="Ring-fenced, not released to you at intake."
        >
          <DCurrency
            value={securityDeposit}
            onChange={(e) => setSecurityDeposit(e.target.value.replace(/[^\d.]/g, ''))}
            placeholder="500,000.00"
            inputMode="decimal"
          />
        </DField>
      </DGrid>

      <div className="mt-4">
        <DField label="Preferred lease duration" error={fieldErrors.preferredLeaseDuration}>
          <DSelect
            value={preferredLeaseDuration}
            onChange={(e) => setPreferredLeaseDuration(e.target.value)}
          >
            {LEASE_TERMS.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </DSelect>
        </DField>
      </div>

      <div className="mt-4">
        <DCheckboxRow
          id="commission-consent"
          checked={commissionConsent}
          onCheckedChange={setCommissionConsent}
        >
          I acknowledge the {Number((fees.agencyFeeRate * 100).toFixed(2))}% agency fee and the{' '}
          {fees.reservePercent}% maintenance reserve on cleared rent. No fee is charged at
          submission.
        </DCheckboxRow>
        {fieldErrors.commissionConsent ? (
          <p className="mt-1 text-[11px] font-medium leading-[14px] text-[#ba1a1a]">
            {fieldErrors.commissionConsent}
          </p>
        ) : null}
      </div>
    </form>
  );
}
