import { landlordWorkspaceSummary } from './completion';
import type { LandlordDocumentRow, LandlordProfileValues, LandlordSectionId } from './types';

type FormSection = LandlordSectionId | 'personal' | 'address';

const text = (value: string): string | null => {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

export function validateSection(
  section: FormSection,
  draft: LandlordProfileValues,
  documents: LandlordDocumentRow[],
  identityVerified = false
): string | null {
  if (section === 'legal') {
    if (!draft.legalEntityType) return 'Choose how the property is held.';
    if (draft.legalName.trim().length < 2) return 'Enter the registered legal name.';
    if (draft.legalEntityType === 'joint') {
      if (
        !draft.coOwners.length ||
        draft.coOwners.some(
          (o) => !o.fullName.trim() || !o.email.trim() || !(Number(o.ownershipPercent) > 0)
        )
      )
        return 'Enter a name, email and share for each co-owner.';
      if (
        draft.coOwners.reduce(
          (total, o) => total + Math.round(Number(o.ownershipPercent) * 100),
          0
        ) >= 10000
      )
        return 'Leave a share for yourself.';
    }
    if (draft.legalEntityType === 'company') {
      if (
        ![
          draft.companyAddress,
          draft.representativeName,
          draft.representativePhone,
          draft.representativeEmail,
        ].every((x) => x.trim())
      )
        return 'Complete the registered office and representative details.';
      if (!draft.companyName.trim()) return 'Enter the company name.';
      if (!draft.companyRegistrationNumber.trim()) return 'Enter the company RC number.';
    }
  }

  if (section === 'personal' && draft.fullName.trim().length < 2) return 'Enter your full name.';
  if (section === 'contact' || section === 'personal') {
    if (!draft.primaryPhone.trim()) return 'Enter a primary phone number.';
    if (!draft.contactEmail.trim()) return 'Enter a contact email.';
  }
  if (section === 'contact' || section === 'address') {
    if (
      draft.emergency &&
      Object.values(draft.emergency).some((x) => x.trim()) &&
      !Object.values(draft.emergency).every((x) => x.trim())
    )
      return 'Complete the emergency contact or leave it blank.';
    if (!draft.streetAddress.trim()) return 'Enter the street address.';
    if (!draft.city.trim()) return 'Enter the city.';
    if (!draft.stateRegion.trim()) return 'Choose the state.';
  }

  if (section === 'tax') {
    if (!draft.taxIdType) return 'Choose a tax ID type.';
    if (draft.taxNumber.trim().length < 5) return 'Enter a tax ID with at least 5 characters.';
  }

  if (section === 'documents') {
    const missing = landlordWorkspaceSummary({
      profile: draft,
      documents,
      settlement: { linked: false, state: 'missing' },
      identityVerified,
    }).sections.find((s) => s.sectionId === 'documents')?.missing;
    if (missing?.length) return 'Required: ' + missing.join(', ') + '.';
  }

  if (section === 'financial') {
    if (draft.managementFeeType && !draft.managementFeeValue.trim()) {
      return 'Enter the management fee value.';
    }
  }

  return null;
}

export function buildPayload(
  section: FormSection,
  draft: LandlordProfileValues
): Record<string, unknown> {
  if (section === 'legal') {
    return {
      legalEntityType: draft.legalEntityType,
      legalName: text(draft.legalName),
      coOwners: draft.legalEntityType === 'joint' ? draft.coOwners : undefined,
      companyName: text(draft.companyName),
      companyRegistrationNumber: text(draft.companyRegistrationNumber),
      companyAddress: text(draft.companyAddress),
      representativeName: text(draft.representativeName),
      representativePhone: text(draft.representativePhone),
      representativeEmail: text(draft.representativeEmail),
    };
  }

  const personal = {
    fullName: draft.fullName,
    channels: draft.channels,
    primaryPhone: draft.primaryPhone.trim(),
    contactEmail: text(draft.contactEmail),
  };
  if (section === 'personal') return personal;
  if (section === 'contact' || section === 'address') {
    return {
      ...(section === 'contact' ? personal : {}),
      emergency: draft.emergency?.name.trim() ? draft.emergency : undefined,
      countryCode: text(draft.countryCode) ?? 'NG',
      stateRegion: text(draft.stateRegion),
      city: text(draft.city),
      streetAddress: text(draft.streetAddress),
      postalCode: text(draft.postalCode),
    };
  }

  if (section === 'tax') {
    return {
      taxIdType: draft.taxIdType,
      taxNumber: text(draft.taxNumber),
      taxJurisdiction: text(draft.taxJurisdiction),
    };
  }

  if (section === 'financial') {
    return {
      managementFeeType: draft.managementFeeType,
      managementFeeValue: draft.managementFeeValue.trim() ? Number(draft.managementFeeValue) : null,
    };
  }

  return {};
}
