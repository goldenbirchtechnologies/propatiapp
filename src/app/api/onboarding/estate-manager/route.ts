import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { encryptSensitiveValue } from '@/lib/encryption';
import { syncLegalSubject } from '@/lib/legal-subject';
import {
  ESTATE_MANAGER_STAGE_SCHEMAS,
  ESTATE_MANAGER_STAGES,
  getEstateManagerProgress,
  getEstateManagerStageStates,
  maskEstateManagerAccountNumber,
  normalizeEstateManagerDetails,
  type EstateManagerOnboardingDetails,
  type EstateManagerStageId,
  type EstateManagerVerificationSummary,
} from '@/lib/estate-manager/onboarding';
import { verifySettlementAccount } from '@/lib/settlement';

const stageIdSchema = z.enum(['business', 'firm', 'compliance', 'authority', 'financial', 'review']);

function asVerificationSummary(row: {
  id: string;
  status: string;
  submittedAt: Date;
  reviewedAt: Date | null;
  adminNotes: string | null;
} | null): EstateManagerVerificationSummary | null {
  if (!row) return null;
  return {
    id: row.id,
    status: row.status as EstateManagerVerificationSummary['status'],
    submittedAt: row.submittedAt.toISOString(),
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
    adminNotes: row.adminNotes,
  };
}

export async function buildSnapshot(userId: string) {
  const [profile, verification] = await Promise.all([
    prisma.estateManagerProfile.findUnique({
      where: { userId },
      select: {
        onboardingDetails: true,
        legalEntityName: true,
        officeAddress: true,
        businessPhone: true,
        trustBankName: true,
        trustAccountName: true,
        remittanceCycle: true,
      },
    }),
    prisma.businessVerification.findFirst({
      where: { entityType: 'estate_manager', entityId: userId },
      orderBy: { createdAt: 'desc' },
      select: { id: true, status: true, submittedAt: true, reviewedAt: true, adminNotes: true },
    }),
  ]);

  const storedDetails = normalizeEstateManagerDetails(profile?.onboardingDetails);
  const { businessPhoneOtpHash: _otpHash, businessPhoneOtpExpiresAt: _otpExpiry, businessPhoneOtpSentAt: _otpSentAt, ...details } = storedDetails as EstateManagerOnboardingDetails & Record<string, unknown>;
  // Legacy profile fields remain useful for firms that started the old wizard.
  // They seed the new summary without pretending that any field is verified.
  const hydrated: EstateManagerOnboardingDetails = {
    ...details,
    legalBusinessName: details.legalBusinessName ?? profile?.legalEntityName ?? undefined,
    registeredBusinessName: details.registeredBusinessName ?? profile?.legalEntityName ?? undefined,
    registeredOfficeAddress: details.registeredOfficeAddress ?? profile?.officeAddress ?? undefined,
    operatingAddress: details.operatingAddress ?? profile?.officeAddress ?? undefined,
    businessPhone: details.businessPhone ?? profile?.businessPhone ?? undefined,
    bankName: details.bankName ?? profile?.trustBankName ?? undefined,
    accountName: details.accountName ?? profile?.trustAccountName ?? undefined,
    settlementPreference: details.settlementPreference ?? profile?.remittanceCycle ?? undefined,
  };
  const verificationSummary = asVerificationSummary(verification);
  const stages = getEstateManagerStageStates(hydrated, verificationSummary);

  return {
    details: hydrated,
    stages,
    progress: getEstateManagerProgress(hydrated, verificationSummary),
    verification: verificationSummary,
  };
}

export async function GET(request: NextRequest) {
  const authResult = await withAuth(request, ['estate_manager']);
  if (authResult instanceof NextResponse) return authResult;

  try {
    return NextResponse.json({ success: true, data: await buildSnapshot(authResult.user.id) });
  } catch (error) {
    console.error('[estate-manager-onboarding] GET failed:', error);
    return NextResponse.json({ success: false, error: 'Could not load the business application.' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  const authResult = await withAuth(request, ['estate_manager']);
  if (authResult instanceof NextResponse) return authResult;

  try {
    const body = await request.json().catch(() => ({}));
    const stageResult = stageIdSchema.safeParse(body?.stage);
    if (!stageResult.success) {
      return NextResponse.json({ success: false, error: 'Choose a valid onboarding stage.' }, { status: 400 });
    }

    const stage = stageResult.data as EstateManagerStageId;
    const parsed = ESTATE_MANAGER_STAGE_SCHEMAS[stage].safeParse(body?.data ?? {});
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: 'Check the highlighted fields and try again.', details: parsed.error.flatten().fieldErrors },
        { status: 400 },
      );
    }

    const profile = await prisma.estateManagerProfile.findUnique({
      where: { userId: authResult.user.id },
      select: { onboardingDetails: true },
    });
    const current = normalizeEstateManagerDetails(profile?.onboardingDetails);
    const incoming = parsed.data as Partial<EstateManagerOnboardingDetails> & { accountNumber?: string };
    const { accountNumber, ...safeIncoming } = incoming;
    if (stage === 'firm' && safeIncoming.businessPhone !== undefined) {
      safeIncoming.businessPhoneVerified = safeIncoming.businessPhone === current.businessPhone
        ? current.businessPhoneVerified
        : false;
    }
    let nextDetails: EstateManagerOnboardingDetails = {
      ...current,
      ...safeIncoming,
    };

    const legacyData: Record<string, unknown> = {};

    if (stage === 'business' && nextDetails.sameAddress) {
      nextDetails.operatingAddress = nextDetails.registeredOfficeAddress;
    }

    if (stage === 'firm') {
      legacyData.legalEntityName = nextDetails.legalBusinessName ?? null;
      legacyData.isCorporate = nextDetails.businessStructure === 'limited_company';
      legacyData.cacTinNumber = nextDetails.cacNumber ?? null;
      legacyData.businessPhone = nextDetails.businessPhone ?? null;
      legacyData.officeAddress = nextDetails.operatingAddress ?? nextDetails.registeredOfficeAddress ?? null;
      if (nextDetails.legalBusinessName) {
        await syncLegalSubject({
          primaryUserId: authResult.user.id,
          type: nextDetails.businessStructure === 'individual' ? 'individual' : 'company',
          name: nextDetails.legalBusinessName,
          registrationNumber: nextDetails.cacNumber,
          members: [{ fullName: authResult.user.fullName || 'Authorised representative', userId: authResult.user.id, role: 'signatory' }],
        });
      }
    }

    if (stage === 'authority') {
      legacyData.hasManagementAgreement = nextDetails.authorityType === 'management_agreement';
      legacyData.agreementFileName = nextDetails.authorityDocuments?.[0]?.name ?? null;
      legacyData.authoritySubmittedAt = new Date();
    }

    if (stage === 'financial') {
      if (accountNumber) {
        const settlement = await verifySettlementAccount(authResult.user.id, {
          accountNumber,
          bankCode: nextDetails.bankCode,
          bankName: nextDetails.bankName,
          submittedName: nextDetails.accountName,
          requireNameMatch: false,
          createSubaccount: false,
        });

        nextDetails = {
          ...nextDetails,
          bankName: settlement.bankName,
          bankCode: settlement.bankCode,
          accountName: settlement.storedName,
          accountNumberMasked: maskEstateManagerAccountNumber(accountNumber),
          accountVerified: settlement.state === 'verified',
          accountVerificationState: settlement.state,
        };
        legacyData.trustBankName = settlement.bankName;
        legacyData.trustAccountName = settlement.storedName;
        legacyData.trustAccountNumberEnc = encryptSensitiveValue(accountNumber);
      }
      legacyData.remittanceCycle = nextDetails.settlementPreference ?? null;
      legacyData.managementFeeType = 'percent';
    }

    const savedProfile = await prisma.estateManagerProfile.upsert({
      where: { userId: authResult.user.id },
      create: {
        userId: authResult.user.id,
        onboardingDetails: nextDetails as Prisma.InputJsonValue,
        ...legacyData,
      },
      update: {
        onboardingDetails: nextDetails as Prisma.InputJsonValue,
        ...legacyData,
      },
      select: { id: true },
    });

    const snapshot = await buildSnapshot(authResult.user.id);
    return NextResponse.json({ success: true, data: { id: savedProfile.id, ...snapshot } });
  } catch (error) {
    console.error('[estate-manager-onboarding] PUT failed:', error);
    return NextResponse.json({ success: false, error: 'We could not save this stage. Please try again.' }, { status: 500 });
  }
}

export { ESTATE_MANAGER_STAGES };
