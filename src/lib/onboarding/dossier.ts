import { Prisma, UserRole } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { StepId } from './steps';

export interface DossierInput {
  addressLine1?: string | null;
  addressLine2?: string | null;
  city?: string | null;
  countryId?: string | null;
  jurisdictionId?: string | null;
  employmentStatus?: 'employed' | 'self_employed' | 'business_owner' | 'student' | 'retired' | 'unemployed';
  employmentType?: 'full_time' | 'part_time' | 'contract' | 'freelance' | 'internship';
  employerName?: string | null;
  jobTitle?: string | null;
  // JSON form submissions arrive as numbers, while Prisma expects BigInt for
  // the persisted money columns. Keep the input flexible and normalize it
  // before it reaches either the dossier or User update.
  yearlyIncome?: bigint | number | null;
  yearsInEmployment?: string | null;
  guarantorName?: string | null;
  guarantorPhone?: string | null;
  guarantorRelationship?: string | null;
  guarantorAddress?: string | null;
  guarantorOccupation?: string | null;
  preferredListingType?: 'rent' | 'sale' | 'short_let' | 'share' | 'commercial';
  monthlyBudget?: bigint | number | null;
}

/**
 * Writes the tenant's rental application dossier and mirrors the fields that
 * existing dashboards already read off the User row. Doing both in one place
 * keeps the dossier and the user profile from drifting apart.
 */
export async function upsertDossier(userId: string, data: DossierInput) {
  const yearlyIncome = normalizeMoney(data.yearlyIncome);
  const monthlyBudget = normalizeMoney(data.monthlyBudget);
  const normalized = {
    ...data,
    ...(yearlyIncome !== undefined ? { yearlyIncome } : {}),
    ...(monthlyBudget !== undefined ? { monthlyBudget } : {}),
  };

  const dossier = await prisma.rentalApplicationDossier.upsert({
    where: { userId },
    create: stripUndefined(normalized) as any,
    update: stripUndefined(normalized) as any,
  });

  const userPatch: Prisma.UserUpdateInput = {};
  if (normalized.employmentStatus !== undefined) userPatch.employmentStatus = normalized.employmentStatus;
  if (normalized.employmentType !== undefined) userPatch.employmentType = normalized.employmentType;
  if (normalized.employerName !== undefined) userPatch.employerName = normalized.employerName;
  if (normalized.jobTitle !== undefined) userPatch.jobTitle = normalized.jobTitle;
  if (yearlyIncome !== undefined) userPatch.yearlyIncome = yearlyIncome;
  if (normalized.guarantorName !== undefined) userPatch.guarantorName = normalized.guarantorName;
  if (normalized.guarantorPhone !== undefined) userPatch.guarantorPhone = normalized.guarantorPhone;
  if (normalized.guarantorRelationship !== undefined) {
    userPatch.guarantorRelationship = normalized.guarantorRelationship;
  }
  if (normalized.city !== undefined) userPatch.city = normalized.city;
  if (normalized.addressLine1 !== undefined) userPatch.addressLine1 = normalized.addressLine1;
  if (normalized.addressLine2 !== undefined) userPatch.addressLine2 = normalized.addressLine2;
  if (normalized.countryId !== undefined) userPatch.country = { connect: { code: normalized.countryId as string } };
  if (normalized.jurisdictionId !== undefined) userPatch.jurisdiction = { connect: { id: normalized.jurisdictionId as string } };

  if (Object.keys(userPatch).length > 0) {
    await prisma.user.update({ where: { id: userId }, data: userPatch });
  }

  return dossier;
}

function normalizeMoney(value: bigint | number | null | undefined): bigint | null | undefined {
  if (value === undefined || value === null || typeof value === 'bigint') return value;
  if (!Number.isFinite(value) || value < 0) {
    throw new Error('Money values must be finite and non-negative');
  }
  return BigInt(Math.round(value));
}

function stripUndefined<T>(data: Partial<T>): Partial<T> {
  const out: Partial<T> = {};
  for (const [key, value] of Object.entries(data)) {
    if (value !== undefined) (out as any)[key] = value;
  }
  return out;
}

/**
 * Copies a submitted dossier onto a listing application so the landlord sees
 * the tenant's screening details without the tenant re-entering them.
 */
export async function applyDossierToApplication(
  dossier: {
    employmentStatus: string | null;
    employmentType: string | null;
    employerName: string | null;
    jobTitle: string | null;
    yearlyIncome: bigint | null;
    guarantorName: string | null;
    guarantorPhone: string | null;
    guarantorRelationship: string | null;
    addressLine1: string | null;
    city: string | null;
    idDocUrl: string | null;
  },
  applicationId: string
) {
  await prisma.application.update({
    where: { id: applicationId },
    data: {
      screeningStatus: {
        nin: false,
        bvn: false,
        credit: false,
        references: false,
        employmentStatus: dossier.employmentStatus,
        employmentType: dossier.employmentType,
        employerName: dossier.employerName,
        jobTitle: dossier.jobTitle,
        yearlyIncome: dossier.yearlyIncome?.toString() ?? null,
        address: [dossier.addressLine1, dossier.city].filter(Boolean).join(', '),
      },
      guarantorData: {
        name: dossier.guarantorName,
        phone: dossier.guarantorPhone,
        relationship: dossier.guarantorRelationship,
        verified: false,
      },
      applicantDocuments: dossier.idDocUrl
        ? [{ name: 'Identity document', url: dossier.idDocUrl, type: 'id', uploadedAt: new Date().toISOString() }]
        : [],
    },
  });
}

export async function ensureOnboardingRow(userId: string, role: UserRole, currentStep: string) {
  return prisma.userOnboarding.upsert({
    where: { userId },
    create: {
      userId,
      role,
      status: 'in_progress',
      currentStep,
    },
    update: {
      status: 'in_progress',
      currentStep,
    },
  });
}

export async function markStepDone(
  userId: string,
  role: UserRole,
  step: StepId,
  currentStep: string
) {
  // Tax completion is derived from the owner record, with no separate flag.
  if (step === 'landlordTax' || step === 'landlordPersonal' || step === 'landlordReview') return ensureOnboardingRow(userId, role, currentStep);
  const fieldMap = {
    location: 'locationDone',
    contact: 'contactDone',
    identity: 'identityDone',
    tenantProfile: 'tenantProfileDone',
    employment: 'employmentDone',
    guarantor: 'guarantorDone',
    landlordProfile: 'landlordProfileDone',
    landlordPortfolio: 'landlordPortfolioDone',
    landlordSettlement: 'landlordSettlementDone',
    agentProfile: 'agentProfileDone',
    agentLicense: 'agentLicenseDone',
    agentTerritory: 'agentTerritoryDone',
    agentServices: 'agentServicesDone',
    agentSettlement: 'agentSettlementDone',
    estateProfile: 'estateProfileDone',
    estateAuthority: 'estateAuthorityDone',
    estateCapabilities: 'estateCapabilitiesDone',
    estateRemittance: 'estateRemittanceDone',
  } as const;

  // A blocked row carries the deferred step in `currentStep`. Saving some other
  // step must not silently cancel that deferral, so hold both fields until the
  // deferred step itself lands.
  const existing = await prisma.userOnboarding.findUnique({
    where: { userId },
    select: { status: true, currentStep: true },
  });
  const deferralHeld =
    existing?.status === 'blocked' && !!existing.currentStep && existing.currentStep !== step;

  const progress = deferralHeld
    ? { status: 'blocked' as const, currentStep: existing.currentStep as string }
    : { status: 'in_progress' as const, currentStep };

  return prisma.userOnboarding.upsert({
    where: { userId },
    create: {
      userId,
      role,
      status: 'in_progress',
      currentStep,
      [fieldMap[step]]: true,
    },
    update: {
      ...progress,
      [fieldMap[step]]: true,
    },
  });
}

/**
 * Defers an optional step so the user can reach their dashboard without it.
 *
 * The deferred step is stored as `currentStep` on a `blocked` row, which is
 * exactly what `getSkippedSteps` reads back. Saving that step later flips the
 * row to `in_progress` and the deferral is spent. The step's own `<step>Done`
 * boolean is deliberately left untouched — deferred is not done.
 */
export async function markStepSkipped(userId: string, role: UserRole, step: StepId) {
  return prisma.userOnboarding.upsert({
    where: { userId },
    create: { userId, role, status: 'blocked', currentStep: step },
    update: { status: 'blocked', currentStep: step },
  });
}
