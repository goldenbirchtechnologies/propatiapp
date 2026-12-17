import { createHash } from 'node:crypto';
import type { LandlordState } from '@/lib/landlord-profile/types';
import { OnboardingStatus, UserRole } from '@prisma/client';
import { isSettlementReady } from '@/lib/settlement';
import { landlordWorkspaceSummary } from '@/lib/landlord-profile/completion';
import { prisma } from '@/lib/prisma';
import { getStepsForRole, StepId } from './steps';
import {
  isAgentLicenseDone,
  isAgentProfileDone,
  isAgentSettlementDone,
  isAgentTerritoryDone,
  isAgentServicesDone,
  isEstateAuthorityDone,
  isEstateCapabilitiesDone,
  isEstateProfileDone,
  isEstateRemittanceDone,
  isLandlordPortfolioDone,
  isLandlordSettlementDone,
} from './profiles';

export interface UserOnboardingFacts {
  countryId: string | null;
  jurisdictionId: string | null;
  city: string | null;
  phone: string | null;
  phoneVerified: boolean;
  idType: string | null;
  idNumberEnc: string | null;
  idVerified: boolean;
  kycApproved: boolean;
  tenantProfileComplete?: boolean;
  employmentStatus: string | null;
  employerName: string | null;
  jobTitle: string | null;
  yearlyIncome: bigint | null;
  guarantorName: string | null;
  guarantorPhone: string | null;
  guarantorRelationship: string | null;
  landlordPersonalComplete?: boolean;
  landlordReviewComplete?: boolean;
  landlordPending?: string[];
  landlordAction?: boolean;
  landlordRevision?: string;
  landlordPrior?: boolean;
  kycPending?: boolean;
  landlordProfileComplete?: boolean;
  landlordContactComplete?: boolean;
  landlordTaxComplete?: boolean;
  landlordDocumentsComplete?: boolean;
  landlordPortfolioComplete?: boolean;
  landlordSettlementComplete?: boolean;
  agentProfileComplete?: boolean;
  agentLicenseComplete?: boolean;
  agentTerritoryComplete?: boolean;
  agentServicesComplete?: boolean;
  agentSettlementComplete?: boolean;
  estateProfileComplete?: boolean;
  estateAuthorityComplete?: boolean;
  estateCapabilitiesComplete?: boolean;
  estateRemittanceComplete?: boolean;
}

/**
 * Step completion is always derived from the user's own columns rather than
 * stored as a separate progress figure. A partially applied write can then
 * never leave the gate disagreeing with the data.
 */
export const STEP_PREDICATES: Record<StepId, (u: UserOnboardingFacts) => boolean> = {
  location: (u) => !!u.countryId && !!u.jurisdictionId && !!u.city,
  contact: (u) => !!u.phone && u.phoneVerified,
  identity: (u) => u.idVerified && u.kycApproved,
  tenantProfile: (u) => !!u.tenantProfileComplete && !!u.phone && u.phoneVerified,
  employment: (u) =>
    !!u.employmentStatus && !!u.employerName && !!u.jobTitle && u.yearlyIncome != null,
  guarantor: (u) => !!u.guarantorName && !!u.guarantorPhone && !!u.guarantorRelationship,
  landlordPersonal: (u) => !!u.phone?.trim() && !!u.landlordPersonalComplete,
  landlordReview: (u) => !!u.landlordReviewComplete,
  landlordProfile: (u) => !!u.landlordProfileComplete,
  landlordTax: (u) => !!u.landlordTaxComplete,
  landlordPortfolio: (u) => !!u.landlordPortfolioComplete,
  landlordSettlement: (u) => !!u.landlordSettlementComplete,
  agentProfile: (u) => !!u.agentProfileComplete && !!u.phone && u.phoneVerified,
  agentLicense: (u) => !!u.agentLicenseComplete,
  agentTerritory: (u) => !!u.agentTerritoryComplete,
  agentServices: (u) => !!u.agentServicesComplete,
  agentSettlement: (u) => !!u.agentSettlementComplete,
  estateProfile: (u) => !!u.estateProfileComplete && !!u.phone && u.phoneVerified,
  estateAuthority: (u) => !!u.estateAuthorityComplete,
  estateCapabilities: (u) => !!u.estateCapabilitiesComplete,
  estateRemittance: (u) => !!u.estateRemittanceComplete,
};

export interface OnboardingStepState {
  id: StepId;
  title: string;
  description: string;
  done: boolean;
  skippable: boolean;
  /** Deferred: the user set this optional step aside without completing it. */
  skipped: boolean;
}

/**
 * The subset of the user's own record the wizard echoes back in the step
 * pipeline and the right-hand rail. Read-only display facts — nothing here is
 * ever written back, and nothing sensitive (NIN/BVN) leaves the database.
 */
export interface OnboardingDisplayFacts {
  fullName: string;
  email: string;
  countryCode: string | null;
  countryName: string | null;
  jurisdictionName: string | null;
  city: string | null;
  phone: string | null;
  phoneVerified: boolean;
  idType: string | null;
  idVerified: boolean;
  tenantProfileComplete?: boolean;
  employmentStatus: string | null;
  employerName: string | null;
  jobTitle: string | null;
  yearlyIncome: number | null;
  guarantorName: string | null;
  guarantorRelationship: string | null;
}

export interface OnboardingSnapshot {
  landlordState?: LandlordState;
  pending?: string[];
  landlordRevision?: string;
  role: UserRole;
  status: OnboardingStatus;
  /** False when the user does not need to onboard (admin, or already done). */
  required: boolean;
  currentStep: StepId | null;
  steps: OnboardingStepState[];
  canComplete: boolean;
  /** True when a soft-required step was skipped and blocks completion. */
  blocked: boolean;
  facts: OnboardingDisplayFacts;
}

export function deriveStepStates(
  role: UserRole,
  facts: UserOnboardingFacts,
  skippedSteps: string[] = []
): OnboardingStepState[] {
  return getStepsForRole(role).map((step) => {
    let done = STEP_PREDICATES[step.id](facts);
    if (role === 'landlord') {
      if (step.id === 'location') done = done && !!facts.landlordContactComplete;
      if (step.id === 'identity')
        done = (done || !!facts.kycPending) && !!facts.landlordDocumentsComplete;
    }
    return {
      id: step.id,
      title: step.title,
      description: step.description,
      done,
      skippable: step.skippable,
      // Deferral and completion are different states: a skipped step stays
      // open so the gate can show it as outstanding. Once the underlying data
      // is present the predicate wins and the deferral is spent.
      skipped: !done && step.skippable && skippedSteps.includes(step.id),
    };
  });
}

export function deriveStatus(
  role: UserRole,
  facts: UserOnboardingFacts,
  skippedSteps: string[] = []
): {
  status: OnboardingStatus;
  currentStep: StepId | null;
  canComplete: boolean;
  blocked: boolean;
} {
  const steps = deriveStepStates(role, facts, skippedSteps);

  if (steps.length === 0) {
    return { status: 'completed', currentStep: null, canComplete: true, blocked: false };
  }

  // A deferred optional step holds the account open rather than completing it.
  const deferred = steps.find((s) => s.skipped);
  if (deferred) {
    const onlyPayoutDeferred =
      role === 'agent' &&
      deferred.id === 'agentSettlement' &&
      steps.every((step) => step.done || step.id === deferred.id);
    return {
      status: onlyPayoutDeferred ? 'in_progress' : 'blocked',
      currentStep: deferred.id,
      canComplete: onlyPayoutDeferred,
      blocked: !onlyPayoutDeferred,
    };
  }

  const incomplete = steps.filter((s) => !s.done);
  if (role === 'landlord' && incomplete.every((step) => step.id === 'landlordReview')) {
    const verified =
      !incomplete.length &&
      !facts.landlordPending?.length &&
      !facts.kycPending &&
      !facts.landlordAction;
    return {
      status: verified ? 'completed' : 'in_progress',
      currentStep: verified ? null : 'landlordReview',
      canComplete: !facts.landlordAction,
      blocked: false,
    };
  }
  if (incomplete.length === 0) {
    return { status: 'completed', currentStep: null, canComplete: true, blocked: false };
  }

  return {
    status: 'in_progress',
    currentStep: incomplete[0].id,
    canComplete: false,
    blocked: false,
  };
}

export async function getOnboardingSnapshot(
  userId: string,
  ownerRecord?: LandlordRecord
): Promise<OnboardingSnapshot | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      role: true,
      onboardingRequired: true,
      onboardingStatus: true,
      fullName: true,
      email: true,
      country: { select: { code: true, name: true } },
      jurisdiction: { select: { name: true } },
      countryId: true,
      jurisdictionId: true,
      city: true,
      phone: true,
      phoneVerified: true,
      idType: true,
      idNumberEnc: true,
      idVerified: true,
      userKyc: { select: { status: true } },
      employmentStatus: true,
      employerName: true,
      jobTitle: true,
      yearlyIncome: true,
      guarantorName: true,
      guarantorPhone: true,
      guarantorRelationship: true,
      userOnboarding: {
        select: { status: true, currentStep: true },
      },
    },
  });

  if (!user) return null;

  const dossier =
    user.role === 'tenant'
      ? await prisma.rentalApplicationDossier.findUnique({
          where: { userId },
          select: {
            nationality: true,
            stateOfResidence: true,
            maritalStatus: true,
            nokName: true,
            nokPhone: true,
            nokRelationship: true,
            preferredState: true,
            preferredBedrooms: true,
            maxMonthlyBudget: true,
          },
        })
      : null;

  const skippedSteps = user.onboardingRequired ? await getSkippedSteps(userId, user.role) : [];

  const facts: UserOnboardingFacts = {
    countryId: user.countryId,
    jurisdictionId: user.jurisdictionId,
    city: user.city,
    phone: user.phone,
    phoneVerified: user.phoneVerified,
    idType: user.idType,
    idNumberEnc: user.idNumberEnc,
    idVerified: user.idVerified,
    kycApproved: user.userKyc?.status === 'approved',
    tenantProfileComplete: Boolean(
      dossier?.nationality &&
      dossier.stateOfResidence &&
      dossier.maritalStatus &&
      dossier.nokName &&
      dossier.nokPhone &&
      dossier.nokRelationship &&
      dossier.preferredState &&
      dossier.preferredBedrooms !== null &&
      dossier.maxMonthlyBudget !== null
    ),
    employmentStatus: user.employmentStatus,
    employerName: user.employerName,
    jobTitle: user.jobTitle,
    yearlyIncome: user.yearlyIncome,
    guarantorName: user.guarantorName,
    guarantorPhone: user.guarantorPhone,
    guarantorRelationship: user.guarantorRelationship,
    ...(await roleProfileFacts(user.role, userId, ownerRecord, user.fullName)),
    kycPending: ['in_progress', 'requires_review'].includes(user.userKyc?.status ?? ''),
  };

  if (user.role === 'landlord') {
    facts.landlordPersonalComplete =
      !!facts.landlordPersonalComplete && (user.fullName?.trim().length ?? 0) > 1;
    if (user.userKyc?.status === 'rejected') facts.landlordAction = true;
    if (!facts.kycApproved || !facts.idVerified) facts.landlordPending?.unshift('Identity check');
    if (!deriveStepStates('landlord', facts).every((s) => s.id === 'landlordReview' || s.done))
      facts.landlordReviewComplete = false;
  }
  const derived = deriveStatus(user.role, facts, skippedSteps);
  const steps = deriveStepStates(user.role, facts, skippedSteps);

  // A user who was never flagged for onboarding (pre-existing accounts) is
  // never gated, and their derived status does not matter.
  const required = user.onboardingRequired && user.role !== 'admin';

  // Steps are always returned so the dashboard overlay can open the wizard for
  // any signed-in account. `required` stays the flag that forces the flow.
  const landlord = user.role === 'landlord';
  const alreadyCompleted = !landlord && user.onboardingStatus === 'completed';
  const live = landlord || (required && !alreadyCompleted);
  const landlordState: LandlordState | undefined = !landlord
    ? undefined
    : derived.status === 'completed'
      ? 'verified'
      : facts.landlordAction || (facts.landlordPrior && !facts.landlordReviewComplete)
        ? 'action_required'
        : !facts.landlordReviewComplete
          ? 'draft'
          : facts.kycPending || facts.landlordPending?.includes('Document review in progress')
            ? 'under_review'
            : 'submitted';

  return {
    role: user.role,
    landlordState,
    pending: facts.landlordPending,
    landlordRevision: facts.landlordRevision,
    status: live ? derived.status : 'completed',
    required,
    currentStep: alreadyCompleted ? null : derived.currentStep,
    steps,
    canComplete: live ? derived.canComplete : true,
    blocked: live ? derived.blocked : false,
    facts: {
      fullName: user.fullName,
      email: user.email,
      countryCode: user.country?.code ?? null,
      countryName: user.country?.name ?? null,
      jurisdictionName: user.jurisdiction?.name ?? null,
      city: user.city,
      phone: user.phone,
      phoneVerified: user.phoneVerified,
      idType: user.idType,
      idVerified: user.idVerified,
      employmentStatus: user.employmentStatus,
      employerName: user.employerName,
      jobTitle: user.jobTitle,
      yearlyIncome: user.yearlyIncome == null ? null : Number(user.yearlyIncome),
      guarantorName: user.guarantorName,
      guarantorRelationship: user.guarantorRelationship,
      tenantProfileComplete: facts.tenantProfileComplete,
    },
  };
}

interface LandlordRecord {
  profile: import('@prisma/client').LandlordProfile | null;
  identityVerified?: boolean;
  documents: { id?: string; category: string; status: string; expiresAt?: Date | null }[];
  subject?: {
    status: string;
    primaryUserId: string;
    members: {
      userId: string | null;
      role: string;
      email: string | null;
      ownershipPercent: unknown;
      status: string;
      fullName: string;
    }[];
  } | null;
  settlement: { linked: boolean; state: 'verified' | 'pending' | 'missing' };
}

async function readLandlordRecord(userId: string): Promise<LandlordRecord> {
  const [profile, documents, payout, user] = await Promise.all([
    prisma.landlordProfile.findUnique({ where: { userId } }),
    prisma.landlordDocument.findMany({
      where: { userId },
      select: { id: true, category: true, status: true, expiresAt: true },
    }),
    isSettlementReady(userId),
    prisma.user.findUnique({ where: { id: userId }, select: { idVerified: true } }),
  ]);
  return {
    profile,
    identityVerified: user?.idVerified ?? false,
    subject:
      profile?.legalEntityType && profile.legalEntityType !== 'individual'
        ? await prisma.legalSubject.findUnique({
            where: { primaryUserId_type: { primaryUserId: userId, type: profile.legalEntityType } },
            include: { members: true },
          })
        : null,
    documents,
    settlement: {
      linked: payout.ready || payout.reason === 'unverified',
      state: payout.ready ? 'verified' : payout.reason === 'unverified' ? 'pending' : 'missing',
    },
  };
}

export const declarationEvent = 'landlord_onboarding_submitted';
export function landlordFacts({ profile, identityVerified, documents, settlement, subject }: LandlordRecord) {
  // Keep older callers that only supplied the legacy dossier shape readable;
  // the server-backed owner record always supplies the Dojah flag explicitly.
  const resolvedIdentityVerified =
    identityVerified ?? documents.some((document) => document.category === 'government_id');
  const { sections } = landlordWorkspaceSummary({
    profile: profile ?? {},
    documents,
    settlement,
    identityVerified: resolvedIdentityVerified,
  });
  const complete = (id: (typeof sections)[number]['sectionId']) =>
    sections.some((section) => section.sectionId === id && section.done);
  const joint = profile?.legalEntityType === 'joint';
  const group = joint || profile?.legalEntityType === 'company';
  const others =
    subject?.members.filter((m) => m.role === 'owner' && m.userId !== subject.primaryUserId) ?? [];
  const shares = others.reduce((sum, m) => sum + Math.round(Number(m.ownershipPercent) * 100), 0);
  const names = profile?.jointOwnerNames?.split(';').map((value) => value.trim()) ?? [];
  const emails = profile?.jointOwnerEmails?.split(';').map((value) => value.trim()) ?? [];
  const jointValid =
    !joint ||
    (others.length > 0 &&
      shares < 10000 &&
      others.every((m) => m.email && Number(m.ownershipPercent) > 0 && m.status !== 'rejected') &&
      others.length === names.length &&
      names.every((name, i) => others.some((m) => m.fullName === name && m.email === emails[i])));
  const pending: string[] = [];
  if (documents.some((d) => d.status !== 'verified'))
    pending.push(
      documents.some((d) => d.status === 'under_review')
        ? 'Document review in progress'
        : 'Document review'
    );
  if (settlement.state !== 'verified') pending.push('Payout verification');
  if (joint && others.some((m) => !m.userId || m.status !== 'verified'))
    pending.push('Co-owner consent and identity checks');
  if (group && subject?.status !== 'approved') pending.push('Ownership review');
  return {
    landlordPending: pending,
    landlordAction:
      subject?.status === 'rejected' ||
      others.some((m) => m.status === 'rejected') ||
      documents.some(
        (d) =>
          (['rejected', 'action_required'].includes(d.status) ||
            (!!d.expiresAt && d.expiresAt.getTime() <= Date.now()))
      ),
    landlordPersonalComplete: !!profile?.primaryPhone?.trim() && !!profile.contactEmail?.trim(),
    landlordProfileComplete:
      complete('legal') && (!group || !!subject) && jointValid && subject?.status !== 'rejected',
    landlordContactComplete:
      !!profile?.streetAddress?.trim() &&
      !!profile.city?.trim() &&
      !!profile.countryCode?.trim() &&
      !!profile.stateRegion?.trim(),
    landlordTaxComplete: complete('tax'),
    landlordDocumentsComplete: complete('documents'),
    landlordPortfolioComplete: isLandlordPortfolioDone(profile),
    landlordSettlementComplete:
      isLandlordSettlementDone(profile) &&
      (!profile?.managementFeeType || profile.managementFeeValue != null),
  };
}

// Hash the submitted facts only. Provider decisions and unrelated account settings
// must not invalidate a signed review.
function revision(record: LandlordRecord, fullName: string) {
  const fields = Object.entries(record.profile ?? {})
    .filter(
      ([key]) =>
        ![
          'updatedAt',
          'paystackInvoicingEnabled',
          'paymentRemindersEnabled',
          'stampDutySurchargeEnabled',
        ].includes(key)
    )
    .sort();
  const members = record.subject?.members
    .map((m) => [m.fullName, m.email, String(m.ownershipPercent)])
    .sort();
  const files = record.documents.map((d) => d.id).sort();
  return createHash('sha256')
    .update(
      JSON.stringify([1, fullName, fields, members, files], (_, v) =>
        typeof v === 'bigint' ? String(v) : v
      )
    )
    .digest('hex');
}

/**
 * Loads the role's profile row and reduces it to the completion facts the
 * predicates above read. Only the signed-in user's own role is ever queried.
 */
async function roleProfileFacts(
  role: UserRole,
  userId: string,
  ownerRecord?: LandlordRecord,
  fullName = ''
): Promise<Partial<UserOnboardingFacts>> {
  if (role === 'landlord') {
    const [record, event] = await Promise.all([
      ownerRecord ?? readLandlordRecord(userId),
      prisma.userSecurityEvent.findFirst({
        where: { userId, eventType: declarationEvent },
        orderBy: { createdAt: 'desc' },
        select: { metadata: true },
      }),
    ]);
    const landlordRevision = revision(record, fullName);
    return {
      ...landlordFacts(record),
      landlordRevision,
      landlordPrior: !!event,
      landlordReviewComplete:
        (event?.metadata as { revision?: string } | null)?.revision === landlordRevision,
    };
  }

  if (role === 'agent') {
    const row = await prisma.agentProfile.findUnique({ where: { userId } });
    return {
      agentProfileComplete: isAgentProfileDone(row),
      agentLicenseComplete: isAgentLicenseDone(row),
      agentTerritoryComplete: isAgentTerritoryDone(row),
      agentServicesComplete: isAgentServicesDone(row),
      agentSettlementComplete: isAgentSettlementDone(row),
    };
  }

  if (role === 'estate_manager') {
    const row = await prisma.estateManagerProfile.findUnique({ where: { userId } });
    return {
      estateProfileComplete: isEstateProfileDone(row),
      estateAuthorityComplete: isEstateAuthorityDone(row),
      estateCapabilitiesComplete: isEstateCapabilitiesDone(row),
      estateRemittanceComplete: isEstateRemittanceDone(row),
    };
  }

  return {};
}

/**
 * Steps the user explicitly skipped. Kept out of the UserOnboarding booleans
 * because "skipped" and "done" are different: a skipped identity step leaves
 * onboarding blocked rather than complete.
 */
async function getSkippedSteps(userId: string, role: UserRole): Promise<string[]> {
  const row = await prisma.userOnboarding.findUnique({
    where: { userId },
    select: { status: true, currentStep: true },
  });
  if (!row || row.status !== 'blocked' || !row.currentStep) return [];

  // A blocked row records the deferred step as currentStep. Only a step that is
  // genuinely optional for this role may hold the account open: a stale value
  // must not block a user on a step they were never allowed to defer.
  const deferred = getStepsForRole(role).find((s) => s.id === row.currentStep);
  return deferred?.skippable ? [deferred.id] : [];
}
