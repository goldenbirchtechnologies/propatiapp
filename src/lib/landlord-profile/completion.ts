import type {
  LandlordCompletion,
  LandlordProfileValues,
  LandlordSectionStatus,
  LandlordSettlementView,
} from './types';

const has = (value: string | null | undefined): boolean =>
  typeof value === 'string' && value.trim().length > 0;

/**
 * Completion is derived from what is actually stored. Nothing here counts a
 * section as done because a form was opened or a button was pressed — each
 * section lists the specific stored facts that are still missing.
 */
export function landlordWorkspaceSummary(input: {
  profile: Partial<
    Record<
      Exclude<
        keyof LandlordProfileValues,
        'managementFeeValue' | 'ownsProperties' | 'coOwners' | 'channels' | 'emergency'
      >,
      string | null
    >
  > & {
    ownsProperties?: boolean | null;
    managementFeeValue?: string | number | null;
  };
  settlement: Pick<LandlordSettlementView, 'linked' | 'state'>;
  documents: { category: string; status: string; expiresAt?: string | Date | null }[];
  identityVerified?: boolean;
}): LandlordCompletion {
  const { profile, settlement, documents, identityVerified = false } = input;

  const legalMissing: string[] = [];
  if (!profile.legalEntityType) legalMissing.push('Legal entity type');
  if ((profile.legalName?.trim().length ?? 0) < 2) legalMissing.push('Registered legal name');
  if (profile.legalEntityType === 'joint' && !has(profile.jointOwnerNames)) {
    legalMissing.push('Joint owner names');
  }
  if (profile.legalEntityType === 'company') {
    if (!has(profile.companyAddress)) legalMissing.push('Registered office');
    if (
      ![profile.representativeName, profile.representativePhone, profile.representativeEmail].every(
        has
      )
    )
      legalMissing.push('Representative details');
    if (!has(profile.companyName)) legalMissing.push('Company name');
    if (!has(profile.companyRegistrationNumber)) legalMissing.push('RC number');
  }

  const contactMissing: string[] = [];
  if (!has(profile.primaryPhone)) contactMissing.push('Primary phone');
  if (!has(profile.contactEmail)) contactMissing.push('Contact email');
  if (!has(profile.streetAddress)) contactMissing.push('Street address');
  if (!has(profile.city)) contactMissing.push('City');
  if (!has(profile.countryCode)) contactMissing.push('Country');
  if (!has(profile.stateRegion)) contactMissing.push('State');

  const taxMissing: string[] = [];
  if (!profile.taxIdType) taxMissing.push('Tax ID type');
  if ((profile.taxNumber?.trim().length ?? 0) < 5) taxMissing.push('Tax number');

  const documentMissing: string[] = [];
  const supportingDocuments = documents.filter((doc) => doc.category !== 'government_id');
  const categories = new Set(supportingDocuments.map((doc) => doc.category));
  if (!identityVerified) documentMissing.push('Dojah identity verification');
  if (profile.ownsProperties !== false && !categories.has('ownership_evidence'))
    documentMissing.push('Proof of ownership');
  if (profile.legalEntityType === 'company' && !categories.has('company_registration')) {
    documentMissing.push('Company registration');
  }
  if (profile.legalEntityType === 'company' && !categories.has('authority'))
    documentMissing.push('Authority to act');
  if (supportingDocuments.some((doc) => doc.expiresAt && new Date(doc.expiresAt).getTime() <= Date.now()))
    documentMissing.push('Replace expired documents');
  if (
    profile.ownsProperties !== false &&
    profile.legalEntityType === 'joint' &&
    !categories.has('joint_ownership')
  ) {
    documentMissing.push('Joint ownership evidence');
  }
  if (documents.some((doc) => doc.status === 'rejected' || doc.status === 'action_required')) {
    documentMissing.push('Resolve flagged documents');
  }

  const financialMissing: string[] = [];
  if (!settlement.linked) financialMissing.push('Payout account');
  else if (settlement.state !== 'verified') financialMissing.push('Payout account verification');

  if (profile.managementFeeType && !has(String(profile.managementFeeValue ?? ''))) {
    financialMissing.push('Management fee value');
  }

  const sections: LandlordSectionStatus[] = [
    { sectionId: 'legal', done: legalMissing.length === 0, missing: legalMissing },
    { sectionId: 'contact', done: contactMissing.length === 0, missing: contactMissing },
    { sectionId: 'tax', done: taxMissing.length === 0, missing: taxMissing },
    { sectionId: 'documents', done: documentMissing.length === 0, missing: documentMissing },
    { sectionId: 'financial', done: financialMissing.length === 0, missing: financialMissing },
  ];

  const completedCount = sections.filter((section) => section.done).length;
  const total = sections.length;

  return {
    percent: Math.round((completedCount / total) * 100),
    completedCount,
    total,
    sections,
  };
}
