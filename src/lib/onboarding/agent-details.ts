import { z } from 'zod';

export const AGENT_TYPES = ['independent', 'affiliated', 'broker'] as const;
export type AgentType = (typeof AGENT_TYPES)[number];

const optionalText = (max = 300) => z.string().trim().max(max).optional().default('');

const profileSectionSchema = z.object({
  legalName: optionalText(200),
  businessPhone: optionalText(30),
  corporateEmail: optionalText(160),
  displayName: optionalText(120),
  professionalTitle: optionalText(120),
  whatsappNumber: optionalText(30),
  yearsExperience: z.number().int().min(0).max(80).optional(),
  languages: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  biography: optionalText(600),
  photoPublicId: optionalText(300),
});

const businessSectionSchema = z.object({
  agentType: z.enum(AGENT_TYPES).optional(),
  tradingName: optionalText(160),
  registrationStatus: z
    .enum(['registered', 'not_registered', 'in_progress'])
    .optional(),
  businessPhone: optionalText(30),
  businessEmail: optionalText(160),
  brokerageName: optionalText(200),
  brokerageRegistration: optionalText(80),
  branch: optionalText(120),
  position: optionalText(120),
  brokerageContact: optionalText(160),
  invitationStatus: z.enum(['not_connected', 'requested', 'confirmed']).optional(),
  registeredName: optionalText(200),
  cacNumber: optionalText(80),
  businessStructure: z
    .enum(['sole_proprietor', 'partnership', 'limited_company', 'other'])
    .optional(),
  officeAddress: optionalText(300),
  authorizedRepresentative: optionalText(160),
});

const operatingSectionSchema = z.object({
  countryCode: optionalText(2),
  jurisdictionId: optionalText(100),
  stateName: optionalText(100),
  city: optionalText(120),
  addressLine1: optionalText(300),
  addressLine2: optionalText(300),
  lga: optionalText(100),
  additionalStates: z.array(z.string().trim().min(1).max(80)).max(12).default([]),
  operationalTerritories: z.array(z.string().trim().min(1).max(80)).max(20).default([]),
  focusAreas: z.array(z.string().trim().min(1).max(80)).max(20).default([]),
  officeAddress: optionalText(300),
  arrangement: z.enum(['physical', 'remote', 'both']).optional(),
});

const servicesSectionSchema = z.object({
  services: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
  specializations: z.array(z.string().trim().min(1).max(80)).max(20).default([]),
  primaryExpertise: optionalText(120),
  experienceRange: z
    .enum(['0-2', '3-5', '6-10', '11-20', '20+'])
    .optional(),
  clientCategory: z
    .enum(['individuals', 'families', 'investors', 'businesses', 'mixed'])
    .optional(),
  marketSegment: z
    .enum(['affordable', 'mid_market', 'premium', 'luxury', 'mixed'])
    .optional(),
  capabilities: z.array(z.string().trim().min(1).max(80)).max(20).default([]),
});

const verificationSectionSchema = z.object({
  identityConsent: z.boolean().optional(),
  board: optionalText(120),
  licenseNumber: optionalText(80),
  codeOfConductConsent: z.boolean().optional(),
  professionalBody: optionalText(120),
  membershipNumber: optionalText(80),
  membershipExpiry: optionalText(10),
  regulatoryBody: optionalText(120),
  regulatoryNumber: optionalText(80),
  businessDocumentIds: z.array(z.string().trim().min(1)).max(12).default([]),
  professionalDocumentIds: z.array(z.string().trim().min(1)).max(12).default([]),
});

const payoutSectionSchema = z.object({
  payoutPreference: z
    .enum(['individual', 'brokerage_managed', 'agreed_split'])
    .optional(),
  beneficiaryName: optionalText(160),
  brokerageCommissionKnown: z.boolean().optional(),
  commissionArrangement: optionalText(300),
  deferred: z.boolean().optional(),
});

const reviewSectionSchema = z.object({
  termsAccepted: z.boolean().optional(),
  declarationsAccepted: z.boolean().optional(),
  submittedAt: optionalText(40),
  applicationReference: optionalText(80),
});

export interface AgentOnboardingDetails {
  version: 1;
  profile: z.infer<typeof profileSectionSchema>;
  business: z.infer<typeof businessSectionSchema>;
  operating: z.infer<typeof operatingSectionSchema>;
  services: z.infer<typeof servicesSectionSchema>;
  verification: z.infer<typeof verificationSectionSchema>;
  payout: z.infer<typeof payoutSectionSchema>;
  review: z.infer<typeof reviewSectionSchema>;
}

export type AgentDetailsSection = keyof Omit<AgentOnboardingDetails, 'version'>;

export const AGENT_DETAILS_SECTION_SCHEMAS = {
  profile: profileSectionSchema,
  business: businessSectionSchema,
  operating: operatingSectionSchema,
  services: servicesSectionSchema,
  verification: verificationSectionSchema,
  payout: payoutSectionSchema,
  review: reviewSectionSchema,
} satisfies Record<AgentDetailsSection, z.ZodTypeAny>;

export const agentDetailsPatchSchema = z.discriminatedUnion('section', [
  z.object({ section: z.literal('profile'), data: profileSectionSchema }),
  z.object({ section: z.literal('business'), data: businessSectionSchema }),
  z.object({ section: z.literal('operating'), data: operatingSectionSchema }),
  z.object({ section: z.literal('services'), data: servicesSectionSchema }),
  z.object({ section: z.literal('verification'), data: verificationSectionSchema }),
  z.object({ section: z.literal('payout'), data: payoutSectionSchema }),
  z.object({ section: z.literal('review'), data: reviewSectionSchema }),
]);

/**
 * Saves more than one agent-details section in the same database write.
 *
 * Coverage combines operating locations and client-facing services in one
 * form. Sending those as separate requests would make two writers race on the
 * same JSON column and could silently erase the first section.
 */
export const agentDetailsBulkPatchSchema = z.object({
  sections: z.array(agentDetailsPatchSchema).min(2).max(7),
});

function emptyProfile() {
  return {
    legalName: '',
    businessPhone: '',
    corporateEmail: '',
    displayName: '',
    professionalTitle: '',
    whatsappNumber: '',
    languages: [] as string[],
    biography: '',
    photoPublicId: '',
  };
}

function emptyBusiness() {
  return {
    tradingName: '',
    businessPhone: '',
    businessEmail: '',
    brokerageName: '',
    brokerageRegistration: '',
    branch: '',
    position: '',
    brokerageContact: '',
    registeredName: '',
    cacNumber: '',
    officeAddress: '',
    authorizedRepresentative: '',
  };
}

function emptyOperating() {
  return {
    countryCode: '',
    jurisdictionId: '',
    stateName: '',
    city: '',
    addressLine1: '',
    addressLine2: '',
    lga: '',
    additionalStates: [] as string[],
    operationalTerritories: [] as string[],
    focusAreas: [] as string[],
    officeAddress: '',
  };
}

function emptyServices() {
  return {
    services: [] as string[],
    specializations: [] as string[],
    primaryExpertise: '',
    capabilities: [] as string[],
  };
}

function emptyVerification() {
  return {
    board: '',
    licenseNumber: '',
    codeOfConductConsent: false,
    professionalBody: '',
    membershipNumber: '',
    membershipExpiry: '',
    regulatoryBody: '',
    regulatoryNumber: '',
    businessDocumentIds: [] as string[],
    professionalDocumentIds: [] as string[],
  };
}

function emptyPayout() {
  return {
    beneficiaryName: '',
    commissionArrangement: '',
  };
}

export function emptyAgentOnboardingDetails(): AgentOnboardingDetails {
  return {
    version: 1,
    profile: emptyProfile(),
    business: emptyBusiness(),
    operating: emptyOperating(),
    services: emptyServices(),
    verification: emptyVerification(),
    payout: emptyPayout(),
    review: {
      submittedAt: '',
      applicationReference: '',
    },
  };
}

/**
 * Loads a stored JSON draft without trusting its shape. Unknown keys are
 * dropped and malformed sections fall back to defaults, so an older draft can
 * never make the onboarding dashboard throw.
 */
export function normalizeAgentOnboardingDetails(value: unknown): AgentOnboardingDetails {
  const base = emptyAgentOnboardingDetails();
  if (!value || typeof value !== 'object' || Array.isArray(value)) return base;

  const source = value as Record<string, unknown>;
  for (const section of Object.keys(AGENT_DETAILS_SECTION_SCHEMAS) as AgentDetailsSection[]) {
    const parsed = AGENT_DETAILS_SECTION_SCHEMAS[section].safeParse(source[section]);
    if (parsed.success) {
      Object.assign(base[section] as object, parsed.data);
    }
  }
  return base;
}

export function agentTypeLabel(type?: AgentType) {
  if (type === 'independent') return 'Independent agent';
  if (type === 'affiliated') return 'Agency-affiliated agent';
  if (type === 'broker') return 'Broker / agency owner';
  return 'Not selected';
}

