import { describe, expect, it, vi } from 'vitest';
import type { LandlordProfile } from '@prisma/client';
import {
  deriveStatus,
  deriveStepStates,
  landlordFacts,
  type UserOnboardingFacts,
} from '@/lib/onboarding/status';
import { landlordOwnerProfilePatchSchema } from '@/lib/landlord-profile/schemas';

vi.mock('@/lib/settlement', () => ({ isSettlementReady: vi.fn() }));

const profile = {
  legalEntityType: 'individual',
  legalName: 'Ada Okafor',
  primaryPhone: '+2348012345678',
  contactEmail: 'ada@example.com',
  countryCode: 'NG',
  stateRegion: 'Lagos',
  city: 'Lagos',
  streetAddress: '12 King Street',
  taxIdType: null,
  taxNumber: null,
  ownsProperties: true,
  portfolioCategories: ['Residential'],
  services: ['Rent collection'],
  accountName: 'Ada Okafor',
  bankName: 'GTBank',
  accountNumberEnc: 'ciphertext',
  commissionConsent: true,
} as LandlordProfile;

const documents = ['government_id', 'ownership_evidence'].map((category) => ({
  category,
  status: 'submitted',
}));

function facts(
  changes: Partial<LandlordProfile> = {},
  files = documents,
  payoutVerified = true,
  taxVerified = true
): UserOnboardingFacts {
  return {
    countryId: 'NG',
    jurisdictionId: 'jur_la',
    city: 'Lagos',
    phone: profile.primaryPhone,
    phoneVerified: false,
    idVerified: true,
    kycApproved: true,
    idType: 'nin',
    idNumberEnc: null,
    employmentStatus: null,
    employerName: null,
    jobTitle: null,
    yearlyIncome: null,
    guarantorName: null,
    guarantorPhone: null,
    guarantorRelationship: null,
    ...landlordFacts({
      profile: { ...profile, ...changes },
      documents: files,
      subject: ['company', 'joint'].includes(changes.legalEntityType ?? '')
        ? {
            primaryUserId: 'ada',
            status: 'pending_verification',
            members: [
              {
                role: 'owner',
                userId: null,
                email: 'emeka@example.com',
                fullName: 'Emeka Okafor',
                ownershipPercent: 40,
                status: 'invited',
              },
            ],
          }
        : null,
      settlement: { linked: true, state: payoutVerified ? 'verified' : 'pending' },
      taxVerified,
    }),
  };
}

describe('landlord profile onboarding', () => {
  it('accepts a saved phone without OTP, while other roles keep their own checks', () => {
    expect(deriveStatus('landlord', facts()).canComplete).toBe(true);
    expect(deriveStatus('landlord', { ...facts(), phone: null }).canComplete).toBe(false);
    expect(
      deriveStepStates('tenant', { ...facts(), tenantProfileComplete: true }).find(
        (step) => step.id === 'tenantProfile'
      )?.done
    ).toBe(false);
    expect(
      landlordOwnerProfilePatchSchema.parse({
        primaryPhone: '+234 801 234 5678',
        phoneVerified: true,
      })
    ).toEqual({ primaryPhone: '+2348012345678' });
  });

  it.each([
    'primaryPhone',
    'contactEmail',
    'streetAddress',
    'countryCode',
    'city',
    'stateRegion',
    'legalName',
    'legalEntityType',
    'accountNumberEnc',
    'commissionConsent',
  ])('requires %s', (key) => {
    expect(deriveStatus('landlord', facts({ [key]: null })).canComplete).toBe(false);
  });

  it('accepts a verified tax credential without a raw tax number on the profile', () => {
    expect(facts().landlordTaxComplete).toBe(true);
    expect(deriveStatus('landlord', facts()).canComplete).toBe(true);
  });

  it('rejects legacy profile tax fields without a verified credential', () => {
    const owner = facts({ taxIdType: 'tin', taxNumber: '12345678' }, documents, true, false);
    expect(deriveStatus('landlord', owner)).toMatchObject({
      canComplete: false, currentStep: 'landlordTax',
    });
  });

  it('requires the right details and evidence for each type of owner', () => {
    const company = {
      legalEntityType: 'company',
      companyName: 'Ada Ltd',
      companyRegistrationNumber: 'RC123',
      companyAddress: 'Lagos',
      representativeName: 'Ada',
      representativeEmail: 'ada@example.com',
      representativePhone: '+2348012345678',
    };
    const joint = {
      legalEntityType: 'joint',
      jointOwnerNames: 'Emeka Okafor',
      jointOwnerEmails: 'emeka@example.com',
    };
    for (const [owner, category] of [
      [company, 'company_registration'],
      [joint, 'joint_ownership'],
    ] as const) {
      const evidence = [
        ...documents,
        { category, status: 'submitted' },
        { category: 'authority', status: 'submitted' },
      ];
      expect(
        deriveStatus('landlord', facts({ legalEntityType: owner.legalEntityType }, evidence))
          .canComplete
      ).toBe(false);
      expect(deriveStatus('landlord', facts(owner)).canComplete).toBe(false);
      expect(deriveStatus('landlord', facts(owner, evidence)).canComplete).toBe(true);
    }
  });

  it('requires identity, documents and chosen fee values but allows pending payouts at submission', () => {
    expect(deriveStatus('landlord', { ...facts(), kycApproved: false }, ['identity']).blocked).toBe(
      true
    );
    expect(deriveStatus('landlord', facts({}, documents.slice(1))).canComplete).toBe(false);
    expect(
      deriveStatus(
        'landlord',
        facts({}, [...documents, { category: 'supporting', status: 'rejected' }])
      ).canComplete
    ).toBe(false);
    expect(deriveStatus('landlord', facts({}, documents, false)).canComplete).toBe(true);
    expect(deriveStatus('landlord', facts({ managementFeeType: 'fixed' })).canComplete).toBe(false);
  });
  it('keeps pending checks separate from submission and requires a final declaration', () => {
    const owner = { ...facts(), landlordReviewComplete: true };
    expect(deriveStatus('landlord', owner).status).toBe('in_progress');
    expect(
      deriveStatus('landlord', { ...owner, landlordPending: [], landlordReviewComplete: false })
        .currentStep
    ).toBe('landlordReview');
    expect(deriveStatus('landlord', { ...owner, landlordPending: [] }).status).toBe('completed');
    expect(
      deriveStatus('landlord', { ...owner, kycApproved: false, kycPending: true }).canComplete
    ).toBe(true);
    expect(
      deriveStatus('landlord', { ...owner, kycApproved: false, kycPending: true }).status
    ).toBe('in_progress');
  });
  it('defers title evidence only when there are no properties, and rejects expired files', () => {
    expect(
      deriveStatus('landlord', facts({ ownsProperties: false }, documents.slice(0, 1))).canComplete
    ).toBe(true);
    const expired = documents.map((d) => ({ ...d, expiresAt: new Date(0) }));
    expect(deriveStatus('landlord', facts({}, expired)).canComplete).toBe(false);
  });
  it('requires distinct owner emails and a positive primary share', () => {
    const row = { email: 'ada@example.com', fullName: 'Ada', ownershipPercent: 50 };
    const valid = (coOwners: (typeof row)[]) =>
      landlordOwnerProfilePatchSchema.safeParse({ legalEntityType: 'joint', coOwners }).success;
    expect(valid([row])).toBe(true);
    expect(valid([row, { ...row, ownershipPercent: 10 }])).toBe(false);
    expect(valid([row, { ...row, email: 'other@example.com' }])).toBe(false);
  });
});
