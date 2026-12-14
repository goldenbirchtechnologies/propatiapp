import type { LandlordWorkspace } from '@/lib/landlord-profile/types';
import { DOCUMENT_CATEGORY_LABELS } from '@/lib/landlord-profile/types';
import { Check, CircleAlert } from 'lucide-react';

export const stateLabels = {
  draft: 'Draft',
  submitted: 'Submitted',
  under_review: 'Under review',
  action_required: 'Action required',
  verified: 'Verified',
};
export type Declaration = { accurate: boolean; terms: boolean; privacy: boolean };

export default function LandlordReview({
  workspace,
  edit,
  consent,
  onConsent,
}: {
  workspace: LandlordWorkspace;
  edit: (index: number) => void;
  consent: Declaration;
  onConsent: (next: Declaration) => void;
}) {
  const { profile: p, portfolio, settlement, platformFees: fees, onboarding: o } = workspace;
  const summaries: Record<string, (string | number | null | undefined)[]> = {
    landlordPersonal: [p.fullName, p.primaryPhone, p.contactEmail],
    landlordProfile: [
      p.legalName,
      p.legalEntityType,
      p.legalEntityType === 'company'
        ? [
            p.companyName,
            p.companyRegistrationNumber,
            p.representativeName,
            p.representativeEmail,
            p.representativePhone,
          ].join(' · ')
        : p.coOwners.map((x) => x.fullName + ' (' + x.ownershipPercent + '%)').join(', '),
    ],
    location: [
      p.mailingAddress || [p.streetAddress, p.city, p.stateRegion].filter(Boolean).join(', '),
      p.countryCode,
      p.emergency.name,
    ],
    landlordTax: [
      p.taxIdType?.toUpperCase(),
      p.taxNumber && '••••' + p.taxNumber.slice(-3),
      p.taxJurisdiction,
    ],
    landlordPortfolio: [
      portfolio.ownsProperties === false ? 'No properties yet' : portfolio.propertyCount,
      ...portfolio.portfolioCategories,
      ...portfolio.services,
    ],
    identity: [
      o.identityVerified ? 'Identity verified' : 'Identity check pending',
      ...workspace.documents.map(
        (d) => DOCUMENT_CATEGORY_LABELS[d.category] + ' (' + d.status.replaceAll('_', ' ') + ')'
      ),
    ],
    landlordSettlement: [
      settlement.bankName,
      settlement.accountNumberMasked,
      settlement.accountName,
      settlement.state === 'verified' ? 'Verified' : 'Payouts on hold',
      p.managementFeeType &&
        'Management fee ' +
          (p.managementFeeType === 'fixed'
            ? fees.currency + ' ' + p.managementFeeValue
            : p.managementFeeValue + '%'),
    ],
  };
  const submitted = o.steps.some((s) => s.id === 'landlordReview' && s.done);
  const missing = o.steps.filter((s) => !s.done && s.id !== 'landlordReview');
  const link = 'underline underline-offset-2 font-medium';
  return (
    <>
      <div
        role="status"
        className="rounded-xl bg-emerald-50 px-4 py-3 text-sm leading-relaxed text-emerald-950 dark:bg-emerald-950 dark:text-emerald-100"
      >
        <p className="font-semibold">{stateLabels[o.state]}</p>
        {missing.length > 0 ? (
          <p>Finish {missing.map((s) => s.title).join(', ')} to submit.</p>
        ) : o.pending.length ? (
          <p>
            Still pending — {o.pending.join(', ')}. You can use your dashboard while we check these
            details.
          </p>
        ) : submitted ? (
          <p>Your landlord profile is verified.</p>
        ) : (
          <p>Check each section and confirm your details below.</p>
        )}
      </div>
      <div className="divide-y divide-zinc-200 dark:divide-white/10">
        {o.steps.map(
          (step, i) =>
            step.id !== 'landlordReview' && (
              <div key={step.id} className="flex items-start gap-3 py-3.5">
                {step.done ? (
                  <Check size={16} className="mt-1 shrink-0 text-emerald-600" />
                ) : (
                  <CircleAlert size={16} className="mt-1 shrink-0 text-amber-600" />
                )}
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-semibold">{step.title}</h3>
                  <p className="mt-1 break-words text-sm text-muted-foreground">
                    {summaries[step.id]?.filter(Boolean).join(' · ') || 'Details required'}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={'Edit ' + step.title}
                  className="rounded-md px-2 py-1 text-sm font-semibold text-emerald-800 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950"
                  onClick={() => edit(i)}
                >
                  {step.done ? 'Edit' : 'Finish'}
                </button>
              </div>
            )
        )}
      </div>
      <p className="rounded-lg bg-muted p-4 text-sm leading-relaxed">
        Agency fee {Number((fees.agencyFeeRate * 100).toFixed(2))}% · Agreement fee{' '}
        {Number((fees.agreementFeeRate * 100).toFixed(2))}% · Maintenance reserve{' '}
        {fees.reservePercent}%. No fee is charged at submission.
      </p>
      {!submitted && !missing.length && (
        <div className="grid gap-3 text-sm">
          {(['accurate', 'terms', 'privacy'] as const).map((key) => (
            <label key={key} className="flex items-start gap-3">
              <input
                type="checkbox"
                checked={consent[key]}
                onChange={(e) => onConsent({ ...consent, [key]: e.target.checked })}
                className="mt-0.5 size-4 shrink-0 accent-emerald-800"
              />
              <span>
                {key === 'accurate' ? (
                  'I confirm these details are accurate and I am authorised to submit them.'
                ) : key === 'terms' ? (
                  <>
                    I agree to the{' '}
                    <a className={link} href="/terms-of-agreement" target="_blank" rel="noreferrer">
                      terms of agreement
                    </a>
                    .
                  </>
                ) : (
                  <>
                    I have read the{' '}
                    <a className={link} href="/privacy-policy" target="_blank" rel="noreferrer">
                      privacy policy
                    </a>
                    .
                  </>
                )}
              </span>
            </label>
          ))}
        </div>
      )}
    </>
  );
}
