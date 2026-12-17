import { prisma } from '@/lib/prisma';
import { getSettlementSummary } from '@/lib/settlement';
import { getEffectivePlatformConfig } from '@/lib/platform-config-server';
import { getOnboardingSnapshot } from '@/lib/onboarding/status';
import { isLandlordSettlementDone } from '@/lib/onboarding/profiles';
import { landlordWorkspaceSummary } from './completion';
import { hasVerifiedCredentialSafe } from '@/lib/credential-broker-safe';
import type {
  LandlordDocumentCategory,
  LandlordDocumentRow,
  LandlordProfileValues,
  LandlordWorkspace,
} from './types';

const str = (value: string | null | undefined): string => value ?? '';

/**
 * One read path for the owner workspace. The server page and the GET route both
 * call this, so the first paint and a refetch can never disagree about which
 * facts are stored.
 */
export async function loadLandlordWorkspace(userId: string): Promise<LandlordWorkspace> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      fullName: true,
      email: true,
      phone: true,
      phoneVerified: true,
      avatarUrl: true,
      notificationPreferences: true,
      emergencyContacts: {
        where: { isPrimary: true },
        take: 1,
        select: { name: true, phone: true, relationship: true },
      },
      idType: true,
      idVerified: true,
      ninVerified: true,
      countryId: true,
      jurisdictionId: true,
      city: true,
      addressLine1: true,
    },
  });

  if (!user) {
    throw new Error('User not found');
  }

  const [profile, settlement, documents, config, jurisdiction, taxVerified] = await Promise.all([
    prisma.landlordProfile.findUnique({ where: { userId } }),
    getSettlementSummary(userId),
    prisma.landlordDocument.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    }),
    getEffectivePlatformConfig(),
    user.jurisdictionId
      ? prisma.jurisdiction.findUnique({
          where: { id: user.jurisdictionId },
          select: { name: true },
        })
      : Promise.resolve(null),
    hasVerifiedCredentialSafe(userId, 'tin'),
  ]);

  const subject =
    profile?.legalEntityType && profile.legalEntityType !== 'individual'
      ? await prisma.legalSubject.findUnique({
          where: { primaryUserId_type: { primaryUserId: userId, type: profile.legalEntityType } },
          include: { members: { orderBy: { createdAt: 'asc' } } },
        })
      : null;
  const snapshot = await getOnboardingSnapshot(userId, {
    profile,
    documents,
    subject,
    settlement: settlement.settlement,
    taxVerified,
  });
  const strings = (value: unknown): string[] =>
    Array.isArray(value) ? value.filter((item) => typeof item === 'string') : [];

  const prefs = user.notificationPreferences as Record<string, unknown> | null;
  const members = subject?.members.filter((m) => m.role === 'owner' && m.userId !== userId) ?? [];
  const emails = profile?.jointOwnerEmails?.split(';').map((x) => x.trim()) ?? [];
  const values: LandlordProfileValues = {
    fullName: user.fullName,
    ownsProperties: profile?.ownsProperties ?? null,
    channels: {
      email: prefs?.email !== false,
      sms: prefs?.sms !== false,
      whatsapp: prefs?.whatsapp === true,
    },
    emergency: user.emergencyContacts[0] ?? { name: '', phone: '', relationship: '' },
    coOwners: (profile?.jointOwnerNames ?? '')
      .split(';')
      .map((n) => n.trim())
      .filter(Boolean)
      .map((fullName, i) => {
        const email = emails[i] ?? '';
        const member = members.find((m) => m.email === email);
        return {
          fullName,
          email,
          ownershipPercent: member?.ownershipPercent?.toString() ?? '',
          status: member?.status,
        };
      }),
    legalEntityType: (profile?.legalEntityType as LandlordProfileValues['legalEntityType']) ?? null,
    legalName: str(profile?.legalName),
    jointOwnerEmails: str(profile?.jointOwnerEmails),
    jointOwnerNames: str(profile?.jointOwnerNames),
    companyName: str(profile?.companyName),
    companyRegistrationNumber: str(profile?.companyRegistrationNumber),
    companyAddress: str(profile?.companyAddress),
    representativeName: str(profile?.representativeName),
    representativePhone: str(profile?.representativePhone),
    representativeEmail: str(profile?.representativeEmail),
    primaryPhone: str(profile?.primaryPhone ?? user.phone),
    contactEmail: str(profile?.contactEmail ?? user.email),
    mailingAddress: str(profile?.mailingAddress),
    countryCode: str(profile?.countryCode ?? user.countryId),
    stateRegion: str(profile?.stateRegion ?? jurisdiction?.name),
    city: str(profile?.city ?? user.city),
    streetAddress: str(profile?.streetAddress ?? profile?.mailingAddress ?? user.addressLine1),
    postalCode: str(profile?.postalCode),
    taxIdType: taxVerified ? 'tin' : null,
    // Legacy taxNumber is intentionally not selected into the browser model.
    taxNumber: '',
    taxVerified,
    taxJurisdiction: str(profile?.taxJurisdiction),
    managementFeeType:
      (profile?.managementFeeType as LandlordProfileValues['managementFeeType']) ?? null,
    managementFeeValue:
      profile?.managementFeeValue === null || profile?.managementFeeValue === undefined
        ? ''
        : String(profile.managementFeeValue),
  };

  const documentRows: LandlordDocumentRow[] = documents.map((doc) => ({
    id: doc.id,
    category: doc.category as LandlordDocumentCategory,
    name: doc.name,
    url: doc.url,
    mimeType: doc.mimeType,
    sizeBytes: doc.sizeBytes,
    status: doc.status,
    reviewNote: doc.reviewNote,
    expiresAt: doc.expiresAt ? doc.expiresAt.toISOString() : null,
    createdAt: doc.createdAt.toISOString(),
  }));

  const settlementView = {
    linked: settlement.settlement.linked,
    state: settlement.settlement.state,
    bankName: settlement.settlement.bankName,
    accountName: settlement.settlement.accountName,
    accountNumberMasked: settlement.settlement.accountNumberMasked,
  };

  const rent = config.transactionFees.long_term_rent;

  return {
    account: {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      phoneVerified: user.phoneVerified,
      avatarUrl: user.avatarUrl,
      idType: user.idType,
      idVerified: user.idVerified,
      ninVerified: user.ninVerified,
    },
    profile: values,
    settlement: settlementView,
    documents: documentRows,
    completion: landlordWorkspaceSummary({
      profile: profile ?? {},
      settlement: settlementView,
      documents: documentRows,
    }),
    platformFees: {
      reservePercent: profile?.escrowSplitPercent ?? 10,
      currency: config.currency,
      vatRate: config.vat.rate,
      agencyFeeRate: rent.agencyFeeRate.default,
      agreementFeeRate: rent.agreementFeeRate.default,
      cautionDepositRate: rent.cautionDepositRate,
      platformFeePayer: rent.platformFeePayer,
      stampDutyInstrument: rent.stampDutyInstrument,
    },
    portfolio: {
      ownsProperties: profile?.ownsProperties ?? null,
      propertyCount: profile?.propertyCount ?? null,
      portfolioCategories: strings(profile?.portfolioCategories),
      services: strings(profile?.services),
    },
    rentDefaults: {
      targetMonthlyRent: String(profile?.targetMonthlyRent ?? ''),
      targetAnnualRent: String(profile?.targetAnnualRent ?? ''),
      securityDeposit: String(profile?.securityDeposit ?? ''),
      preferredLeaseDuration: profile?.preferredLeaseDuration ?? '12m',
    },
    onboarding: {
      revision: snapshot?.landlordRevision ?? '',
      identityPending: ['in_progress', 'requires_review'].includes(settlement.identity.status),
      ownershipNote:
        subject?.status === 'rejected'
          ? (subject.metadata as { adminDecision?: { note?: string } } | null)?.adminDecision
              ?.note || 'Review your ownership details and submit any corrections.'
          : undefined,
      state: snapshot?.landlordState ?? 'draft',
      pending: snapshot?.pending ?? [],
      steps: snapshot?.steps ?? [],
      identityVerified: user.idVerified && settlement.identity.status === 'approved',
      settlementSaved: isLandlordSettlementDone(profile),
      required: snapshot?.required ?? false,
      completed: snapshot ? snapshot.status === 'completed' : false,
      remaining: snapshot ? snapshot.steps.filter((step) => !step.done).length : 0,
    },
  };
}
