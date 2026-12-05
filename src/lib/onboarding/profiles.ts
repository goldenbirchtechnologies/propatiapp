import { Prisma, UserRole } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { markStepDone } from './dossier';
import { ROLE_STEPS, StepId } from './steps';
import { normalizeAgentOnboardingDetails } from './agent-details';

/**
 * A section counts as done when every field the wizard requires for it holds a
 * value. Deriving completion from the stored data (rather than trusting a
 * submitted flag) means a half-applied write can never mark a step complete.
 */

type LandlordRow = {
  legalEntityType: string | null;
  legalName: string | null;
  primaryPhone: string | null;
  contactEmail: string | null;
  mailingAddress: string | null;
  taxIdType: string | null;
  taxNumber: string | null;
  accountName: string | null;
  bankName: string | null;
  accountNumberEnc: string | null;
  commissionConsent: boolean;
  ownsProperties?: boolean | null;
  portfolioCategories?: Prisma.JsonValue | null;
  services?: Prisma.JsonValue | null;
} | null;

type AgentRow = {
  legalName: string | null;
  businessPhone: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  emergencyContactRelationship: string | null;
  board: string | null;
  licenseNumber: string | null;
  codeOfConductConsent: boolean;
  operationalTerritories: Prisma.JsonValue | null;
  focusAreas: Prisma.JsonValue | null;
  bankName: string | null;
  accountName: string | null;
  accountNumberEnc: string | null;
  services?: Prisma.JsonValue | null;
  onboardingDetails?: Prisma.JsonValue | null;
} | null;

type EstateRow = {
  legalEntityName: string | null;
  officeAddress: string | null;
  authoritySubmittedAt: Date | null;
  trustBankName: string | null;
  trustAccountName: string | null;
  trustAccountNumberEnc: string | null;
  remittanceCycle: string | null;
  managementType?: string | null;
  capabilities?: Prisma.JsonValue | null;
  managesOnBehalf?: boolean | null;
} | null;

function nonEmptyList(value: Prisma.JsonValue | null | undefined): boolean {
  return Array.isArray(value) && value.length > 0;
}

export function isLandlordProfileDone(row: LandlordRow): boolean {
  return !!(
    row &&
    row.legalEntityType &&
    row.legalName &&
    row.primaryPhone &&
    row.contactEmail &&
    row.mailingAddress &&
    row.taxIdType &&
    row.taxNumber
  );
}

export function isLandlordSettlementDone(row: LandlordRow): boolean {
  return !!(row && row.accountName && row.bankName && row.accountNumberEnc && row.commissionConsent);
}

export function isLandlordPortfolioDone(row: LandlordRow): boolean {
  return !!(row && row.ownsProperties !== null && nonEmptyList(row.portfolioCategories) && nonEmptyList(row.services));
}

export function isAgentProfileDone(row: AgentRow): boolean {
  return !!(row && row.legalName && row.businessPhone);
}

export function isAgentLicenseDone(row: AgentRow): boolean {
  if (!row?.codeOfConductConsent) return false;
  const details = normalizeAgentOnboardingDetails(row.onboardingDetails);
  const type = details.business.agentType;

  // Legacy rows predate the seven-stage flow and still carry a board licence.
  if (!type) return !!(row.board && row.licenseNumber);

  if (type === 'independent') return true;
  if (type === 'affiliated') {
    return Boolean(details.business.brokerageName && details.business.position);
  }

  const hasRegistration =
    details.business.registrationStatus !== 'registered' || Boolean(details.business.cacNumber);
  return Boolean(details.business.registeredName && hasRegistration);
}

export function isAgentTerritoryDone(row: AgentRow): boolean {
  return !!(row && nonEmptyList(row.operationalTerritories));
}

export function isAgentSettlementDone(row: AgentRow): boolean {
  return !!(row && row.bankName && row.accountName && row.accountNumberEnc);
}

export function isAgentServicesDone(row: AgentRow): boolean {
  return !!(row && nonEmptyList(row.services));
}

export function isEstateProfileDone(row: EstateRow): boolean {
  return !!(row && row.legalEntityName && row.officeAddress);
}

export function isEstateAuthorityDone(row: EstateRow): boolean {
  return !!(row && row.authoritySubmittedAt);
}

export function isEstateRemittanceDone(row: EstateRow): boolean {
  return !!(
    row &&
    row.trustBankName &&
    row.trustAccountName &&
    row.trustAccountNumberEnc &&
    row.remittanceCycle
  );
}

export function isEstateCapabilitiesDone(row: EstateRow): boolean {
  return !!(row && row.managementType && row.managesOnBehalf !== null && nonEmptyList(row.capabilities));
}

/** The step the wizard should resume at once `step` has been saved. */
export function nextStepFor(role: UserRole, step: StepId): string {
  const steps = ROLE_STEPS[role] ?? [];
  const index = steps.indexOf(step);
  if (index < 0) return steps[0] ?? 'complete';
  return steps[index + 1] ?? 'complete';
}

/**
 * Records a step as saved and moves the wizard on. The user-level status is
 * flipped here too so the dashboard gate opens as soon as the last step lands.
 */
export async function advanceOnboarding(userId: string, role: UserRole, step: StepId) {
  const next = nextStepFor(role, step);

  await prisma.user.update({
    where: { id: userId },
    data: { onboardingStatus: 'in_progress' },
  });
  await markStepDone(userId, role, step, next);

  return next;
}

/** Loads the role-specific profile row backing a user's remaining steps. */
export async function loadProfileRow(role: UserRole, userId: string) {
  switch (role) {
    case 'landlord':
      return prisma.landlordProfile.findUnique({ where: { userId } });
    case 'agent':
      return prisma.agentProfile.findUnique({ where: { userId } });
    case 'estate_manager':
      return prisma.estateManagerProfile.findUnique({ where: { userId } });
    default:
      return null;
  }
}
