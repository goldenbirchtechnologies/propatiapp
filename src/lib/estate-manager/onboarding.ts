import { z } from 'zod';

export const ESTATE_MANAGER_STAGES = [
  {
    id: 'business' as const,
    number: 1,
    title: 'Business type & jurisdiction',
    shortTitle: 'Business type',
    description: 'Tell us who operates the firm and where it is registered.',
  },
  {
    id: 'firm' as const,
    number: 2,
    title: 'Firm details & ownership',
    shortTitle: 'Firm details',
    description: 'Capture the legal identity, contacts and people behind the firm.',
  },
  {
    id: 'compliance' as const,
    number: 3,
    title: 'Professional registration & compliance',
    shortTitle: 'Compliance',
    description: 'Add the credential that applies to your management activities.',
  },
  {
    id: 'authority' as const,
    number: 4,
    title: 'Management authority & mandate',
    shortTitle: 'Authority',
    description: 'Show how the firm is authorised to manage homes for owners.',
  },
  {
    id: 'financial' as const,
    number: 5,
    title: 'Financial & payout configuration',
    shortTitle: 'Financials',
    description: 'Separate your operating payout account from client funds.',
  },
  {
    id: 'review' as const,
    number: 6,
    title: 'Review & activation',
    shortTitle: 'Review',
    description: 'Check the saved application, consent and submit it for review.',
  },
] as const;

export type EstateManagerStageId = (typeof ESTATE_MANAGER_STAGES)[number]['id'];

export type BusinessStructure = 'individual' | 'partnership' | 'limited_company';

export interface OnboardingDocument {
  id: string;
  name: string;
  url?: string;
  type: string;
  status?: 'submitted' | 'under_review' | 'verified' | 'rejected' | 'action_required';
  uploadedAt?: string;
}
export interface BeneficialOwner {
  id: string;
  name: string;
  role: string;
  ownershipPercent: string;
}

export interface EstateManagerOnboardingDetails {
  businessStructure?: BusinessStructure;
  country?: string;
  state?: string;
  city?: string;
  lga?: string;
  registeredBusinessName?: string;
  tradingName?: string;
  registeredOfficeAddress?: string;
  operatingAddress?: string;
  sameAddress?: boolean;

  legalBusinessName?: string;
  cacNumber?: string;
  registrationType?: string;
  registrationDate?: string;
  registrationCertificate?: OnboardingDocument;
  businessEmail?: string;
  businessPhone?: string;
  businessPhoneVerified?: boolean;
  website?: string;
  owners?: BeneficialOwner[];
  taxId?: string;

  professionalRegistrationStatus?: 'registered' | 'not_required';
  professionalBody?: string;
  membershipNumber?: string;
  licenceCategory?: string;
  licenceIssueDate?: string;
  licenceExpiryDate?: string;
  professionalCertificate?: OnboardingDocument;

  authorityType?:
    | 'management_agreement'
    | 'power_of_attorney'
    | 'landlord_authorisation'
    | 'appointment_letter';
  authorityDocuments?: OnboardingDocument[];
  authorityScope?: string;
  commencementDate?: string;
  expiryDate?: string;
  authorisedSignatory?: string;

  bankName?: string;
  bankCode?: string;
  accountName?: string;
  accountNumberMasked?: string;
  accountVerified?: boolean;
  accountVerificationState?: string;
  accountOwnershipConfirmed?: boolean;
  managementFeeArrangement?: string;
  rentCollectionConfiguration?: string;
  clientFundsHandling?: string;
  settlementPreference?: string;

  declarationAccepted?: boolean;
  consentAccepted?: boolean;
  submittedAt?: string;
  workspaceSetup?: {
    serviceCoverage?: boolean;
    propertyPortfolio?: boolean;
    managementOperations?: boolean;
    teamAndPermissions?: boolean;
    maintenanceContacts?: boolean;
    communicationPreferences?: boolean;
    agreementTemplates?: boolean;
    operationalPayments?: boolean;
  };
}

export interface EstateManagerVerificationSummary {
  id: string;
  status: 'pending' | 'under_review' | 'action_required' | 'approved' | 'rejected' | 'expired';
  submittedAt: string;
  reviewedAt: string | null;
  adminNotes: string | null;
}

export interface EstateManagerOnboardingSnapshot {
  details: EstateManagerOnboardingDetails;
  stages: EstateManagerStageState[];
  progress: number;
  verification: EstateManagerVerificationSummary | null;
}

export interface EstateManagerStageState {
  id: EstateManagerStageId;
  number: number;
  title: string;
  shortTitle: string;
  description: string;
  status: 'not_started' | 'in_progress' | 'completed' | 'locked' | 'rejected' | 'action_required';
  complete: boolean;
}

const documentSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(240),
  url: z.string().url().optional(),
  type: z.string().min(1).max(80),
  status: z.enum(['submitted', 'under_review', 'verified', 'rejected', 'action_required']).optional(),
  uploadedAt: z.string().optional(),
});

const ownerSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().max(140),
  role: z.string().max(80),
  ownershipPercent: z.string().max(8),
});

const optionalText = (max = 300) => z.string().max(max).optional();
const optionalDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD').optional();

export const ESTATE_MANAGER_STAGE_SCHEMAS: Record<EstateManagerStageId, z.ZodTypeAny> = {
  business: z.object({
    businessStructure: z.enum(['individual', 'partnership', 'limited_company']).optional(),
    country: optionalText(80),
    state: optionalText(80),
    city: optionalText(100),
    lga: optionalText(100),
    registeredBusinessName: optionalText(200),
    tradingName: optionalText(200),
    registeredOfficeAddress: optionalText(300),
    operatingAddress: optionalText(300),
    sameAddress: z.boolean().optional(),
  }),
  firm: z.object({
    legalBusinessName: optionalText(200),
    cacNumber: optionalText(80),
    registrationType: optionalText(80),
    registrationDate: optionalDate,
    registrationCertificate: documentSchema.optional(),
    businessEmail: z.string().email('Enter a valid business email').optional(),
    businessPhone: optionalText(30),
    businessPhoneVerified: z.boolean().optional(),
    website: z.string().url('Enter a valid URL').optional().or(z.literal('')),
    owners: z.array(ownerSchema).max(20).optional(),
    taxId: optionalText(80),
  }),
  compliance: z.object({
    professionalRegistrationStatus: z.enum(['registered', 'not_required']).optional(),
    professionalBody: optionalText(120),
    membershipNumber: optionalText(100),
    licenceCategory: optionalText(100),
    licenceIssueDate: optionalDate,
    licenceExpiryDate: optionalDate,
    professionalCertificate: documentSchema.optional(),
  }),
  authority: z.object({
    authorityType: z
      .enum(['management_agreement', 'power_of_attorney', 'landlord_authorisation', 'appointment_letter'])
      .optional(),
    authorityDocuments: z.array(documentSchema).max(20).optional(),
    authorityScope: optionalText(1000),
    commencementDate: optionalDate,
    expiryDate: optionalDate,
    authorisedSignatory: optionalText(140),
  }),
  financial: z.object({
    bankName: optionalText(100),
    bankCode: optionalText(20),
    accountName: optionalText(140),
    accountNumber: z.string().regex(/^\d{10,12}$/, 'NUBAN must be 10–12 digits').optional(),
    accountNumberMasked: optionalText(30),
    accountVerified: z.boolean().optional(),
    accountVerificationState: optionalText(40),
    accountOwnershipConfirmed: z.boolean().optional(),
    managementFeeArrangement: optionalText(240),
    rentCollectionConfiguration: optionalText(240),
    clientFundsHandling: optionalText(240),
    settlementPreference: optionalText(240),
  }),
  review: z.object({
    declarationAccepted: z.boolean().optional(),
    consentAccepted: z.boolean().optional(),
    workspaceSetup: z
      .object({
        serviceCoverage: z.boolean().optional(),
        propertyPortfolio: z.boolean().optional(),
        managementOperations: z.boolean().optional(),
        teamAndPermissions: z.boolean().optional(),
        maintenanceContacts: z.boolean().optional(),
        communicationPreferences: z.boolean().optional(),
        agreementTemplates: z.boolean().optional(),
        operationalPayments: z.boolean().optional(),
      })
      .optional(),
  }),
};

export function emptyEstateManagerDetails(): EstateManagerOnboardingDetails {
  return { owners: [], authorityDocuments: [], workspaceSetup: {} };
}

export function normalizeEstateManagerDetails(value: unknown): EstateManagerOnboardingDetails {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return emptyEstateManagerDetails();
  const raw = value as Record<string, unknown>;
  return {
    ...emptyEstateManagerDetails(),
    ...raw,
    owners: Array.isArray(raw.owners) ? (raw.owners as BeneficialOwner[]) : [],
    authorityDocuments: Array.isArray(raw.authorityDocuments)
      ? (raw.authorityDocuments as OnboardingDocument[])
      : [],
  } as EstateManagerOnboardingDetails;
}

export function isStageComplete(
  stage: EstateManagerStageId,
  details: EstateManagerOnboardingDetails
): boolean {
  switch (stage) {
    case 'business':
      return Boolean(
        details.businessStructure &&
          details.country &&
          details.state &&
          details.city &&
          details.lga &&
          details.registeredBusinessName &&
          details.registeredOfficeAddress &&
          details.operatingAddress
      );
    case 'firm':
      return Boolean(
        details.legalBusinessName &&
          details.businessEmail &&
          details.businessPhone &&
          details.businessPhoneVerified === true &&
          details.owners?.some((owner) => owner.name.trim()) &&
          (details.businessStructure === 'individual' ||
            (details.cacNumber &&
              details.registrationType &&
              details.registrationDate &&
              details.registrationCertificate))
      );
    case 'compliance':
      return details.professionalRegistrationStatus === 'not_required'
        ? true
        : Boolean(
            details.professionalRegistrationStatus === 'registered' &&
              details.professionalBody &&
              details.membershipNumber &&
              details.licenceCategory &&
              details.licenceIssueDate &&
              details.licenceExpiryDate &&
              details.professionalCertificate
          );
    case 'authority':
      return Boolean(
        details.authorityType &&
          details.authorityDocuments?.length &&
          details.authorityScope &&
          details.commencementDate &&
          details.authorisedSignatory
      );
    case 'financial':
      return Boolean(
        details.bankName &&
          details.bankCode &&
          details.accountName &&
          details.accountNumberMasked &&
          details.accountVerified === true &&
          details.accountOwnershipConfirmed === true &&
          details.managementFeeArrangement &&
          details.rentCollectionConfiguration &&
          details.clientFundsHandling &&
          details.settlementPreference
      );
    case 'review':
      return details.declarationAccepted === true && details.consentAccepted === true;
  }
}

export function getEstateManagerStageStates(
  details: EstateManagerOnboardingDetails,
  verification: EstateManagerVerificationSummary | null
): EstateManagerStageState[] {
  const firstIncomplete = ESTATE_MANAGER_STAGES.findIndex(
    (stage) => !isStageComplete(stage.id, details)
  );

  return ESTATE_MANAGER_STAGES.map((stage, index) => {
    const complete = isStageComplete(stage.id, details);
    const rejected = verification?.status === 'rejected';
    const actionRequired = verification?.status === 'action_required';
    const status = rejected
      ? 'rejected'
      : actionRequired
        ? 'action_required'
        : complete
          ? 'completed'
          : index > firstIncomplete && firstIncomplete >= 0
            ? 'locked'
            : index === firstIncomplete
              ? 'in_progress'
              : 'not_started';
    return { ...stage, status, complete };
  });
}

export function getEstateManagerProgress(
  details: EstateManagerOnboardingDetails,
  verification: EstateManagerVerificationSummary | null
): number {
  const stages = getEstateManagerStageStates(details, verification);
  return Math.round((stages.filter((stage) => stage.complete).length / ESTATE_MANAGER_STAGES.length) * 100);
}

export function maskEstateManagerAccountNumber(value: string): string {
  const digits = value.replace(/\D/g, '');
  return digits ? `•••• ${digits.slice(-4)}` : '';
}
