import type { AgentOnboardingDetails } from '@/lib/onboarding/agent-details';

export type BusinessProfile = {
  id: string;
  companyName: string | null;
  cacNumber: string;
  rcNumber: string | null;
  verified: boolean;
};

export type PrimaryLicense = {
  id: string;
  board: string;
  licenseType: string;
  registrationNo: string;
  issuingBody: string;
  validUntil: string | Date | null;
  reviewedAt: string | Date | null;
};

export type AgentProfileData = {
  id: string;
  email: string;
  phone: string | null;
  role: string;
  fullName: string;
  avatarUrl: string | null;
  createdAt: string | Date;
  lastLogin: string | Date | null;
  agentTier: string;
  agentApproved: boolean;
  profileBio: string | null;
  agentBio: string | null;
  agentAreas: unknown;
  ninVerified: boolean;
  bvnVerified: boolean;
  phoneVerified: boolean;
  idVerified: boolean;
  profileCompleted: boolean;
  onboardingDetails: AgentOnboardingDetails;
  applicationReference: string | null;
  businessProfiles: BusinessProfile[];
  licenses: PrimaryLicense[];
  managedListings: { id: string }[];
  agentAgreements: { id: string }[];
  receivedTransactions: { id: string }[];
  mfa: {
    status: string;
    totpVerified: boolean;
    enabledAt: string | Date | null;
  } | null;
};

export type AgentProfileEditor = 'professional' | 'business' | 'coverage' | 'settlement';
