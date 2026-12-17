'use client';

import Link from 'next/link';
import { Landmark, ReceiptText, ShieldCheck } from 'lucide-react';
import { NIGERIAN_STATES } from '@/lib/locations/nigeria-states';
import type { LandlordProfileValues } from '@/lib/landlord-profile/types';
import { SelectField, SubSection } from '../_components/parts';

const JURISDICTION_OPTIONS = [
  { value: 'FIRS', label: 'Federal — FIRS' },
  ...NIGERIAN_STATES.map((state) => ({
    value: state.name,
    label: `${state.name} — state internal revenue`,
  })),
];

export function SectionTaxCompliance({
  values,
  onChange,
}: {
  values: LandlordProfileValues;
  onChange: (patch: Partial<LandlordProfileValues>) => void;
}) {
  return (
    <div className="space-y-5">
      <SubSection
        title="Tax identity"
        description="Used for rent receipts, stamp duty records, and annual statements."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-4 text-sm dark:border-white/[0.08] dark:bg-white/[0.03] sm:col-span-2">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
              <div>
                <p className="font-semibold text-zinc-900 dark:text-white">{values.taxVerified ? 'TIN verified' : 'TIN not verified yet'}</p>
                <p className="mt-1 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">We do not collect or display your raw TIN in this profile. Complete the provider verification flow to make it available to official assessment and payment services.</p>
                {!values.taxVerified && <Link className="mt-3 inline-flex text-xs font-semibold text-primary underline" href="/dashboard/verification/business">Open Verification Centre</Link>}
              </div>
            </div>
          </div>
          <SelectField
            id="taxJurisdiction"
            label="Remitting jurisdiction"
            className="sm:col-span-2"
            value={values.taxJurisdiction}
            options={JURISDICTION_OPTIONS}
            onChange={(value) => onChange({ taxJurisdiction: value })}
            allowEmpty
            emptyLabel="Not specified"
            hint="Where your tax and stamp duty records are remitted. Optional."
          />
        </div>
      </SubSection>

      <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-4 dark:border-white/[0.08] dark:bg-white/[0.03]">
        <div className="flex items-start gap-2.5">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
            <ReceiptText className="h-4 w-4" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-zinc-900 dark:text-white">
              Stamp duty on tenancy agreements
            </p>
            <p className="mt-1 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
              Stamp duty is assessed at 0.78% of annual rent under the Stamp Duties Act, with a
              minimum of ₦500 and no charge on amounts of ₦10,000 or less. The e-certificate is
              issued through Remita and embedded in the signed agreement.
            </p>
          </div>
        </div>
      </div>

      <div className="flex items-start gap-2 text-xs text-zinc-500 dark:text-zinc-400">
        <Landmark className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        <p>
          Your tax proof is stored as a provider-backed status and mask, never as a raw number in
          the profile or browser.
        </p>
      </div>
    </div>
  );
}
