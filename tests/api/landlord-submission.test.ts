import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { getOnboardingSnapshot } from '@/lib/onboarding/status';
import { POST } from '@/app/api/onboarding/complete/route';
import { POST as respond } from '@/app/api/verification/co-owners/route';
import { POST as decide } from '@/app/api/admin/landlord-documents/route';
import { withAuth } from '@/lib/api-auth';

const db = vi.hoisted(() => ({
  user: { findUnique: vi.fn(), update: vi.fn() },
  landlordProfile: { findUnique: vi.fn() },
  verifiedCredential: { findFirst: vi.fn() },
  landlordDocument: { findMany: vi.fn(), updateMany: vi.fn() },
  userOnboarding: { findUnique: vi.fn(), upsert: vi.fn() },
  userSecurityEvent: { findFirst: vi.fn(), create: vi.fn() },
  legalSubjectMember: { updateMany: vi.fn() },
  payout: vi.fn(),
}));
vi.mock('@/lib/api-auth', () => ({
  withAuth: vi.fn(async () => ({
    user: { id: 'ada', role: 'landlord', email: 'ada@example.com' },
  })),
}));
vi.mock('@/lib/prisma', () => ({
  prisma: {
    ...db,
    $transaction: async (run: unknown) => (typeof run === 'function' ? run(db) : run),
  },
}));
vi.mock('@/lib/settlement', () => ({ isSettlementReady: db.payout }));
const profile = {
  legalEntityType: 'individual',
  legalName: 'Ada Okafor',
  primaryPhone: '+2348012345678',
  contactEmail: 'ada@example.com',
  countryCode: 'NG',
  stateRegion: 'Lagos',
  city: 'Lagos',
  streetAddress: 'King St',
  ownsProperties: false,
  propertyCount: 0,
  portfolioCategories: ['Residential'],
  services: ['Rent collection'],
  accountName: 'Ada Okafor',
  bankName: 'Bank',
  accountNumberEnc: 'encrypted',
  commissionConsent: true,
  targetMonthlyRent: BigInt(100000),
};
const user = {
  role: 'landlord',
  onboardingRequired: true,
  onboardingStatus: 'completed',
  fullName: 'Ada Okafor',
  phone: profile.primaryPhone,
  phoneVerified: false,
  countryId: 'NG',
  jurisdictionId: 'lagos',
  city: 'Lagos',
  idVerified: true,
  userKyc: { status: 'approved' },
};
const file = { id: 'doc1', category: 'government_id', status: 'submitted', expiresAt: null };
const request = (data: unknown) =>
  new NextRequest('http://localhost/api/onboarding/complete', {
    method: 'POST',
    body: JSON.stringify(data),
  });
const consent = { accurate: true, terms: true, privacy: true };
const snapshot = () => getOnboardingSnapshot('ada');
beforeEach(() => {
  vi.clearAllMocks();
  db.user.findUnique.mockResolvedValue(user);
  db.landlordProfile.findUnique.mockResolvedValue(profile);
  db.verifiedCredential.findFirst.mockResolvedValue({ id: 'approved-tin', expiresAt: null });
  db.landlordDocument.findMany.mockResolvedValue([file]);
  db.userSecurityEvent.findFirst.mockResolvedValue(null);
  db.payout.mockResolvedValue({ ready: false, reason: 'unverified' });
});
describe('landlord declaration and review', () => {
  it.each([
    { name: 'missing', proof: null },
    { name: 'expired', proof: { id: 'old-tin', expiresAt: new Date(0) } },
  ])('blocks submission with a $name tax credential even after review', async ({ proof }) => {
    const revision = (await snapshot())?.landlordRevision;
    db.verifiedCredential.findFirst.mockResolvedValue(proof);
    const response = await POST(request({ ...consent, revision }));
    expect(db.verifiedCredential.findFirst).toHaveBeenLastCalledWith(expect.objectContaining({
      where: { userId: 'ada', type: 'tin', status: 'approved' },
    }));
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: 'INCOMPLETE', remainingSteps: expect.arrayContaining(['landlordTax']),
    });
    expect(db.userSecurityEvent.create).not.toHaveBeenCalled();
    expect(db.user.update).not.toHaveBeenCalled();
  });

  it('requires consent and the same revision that was reviewed', async () => {
    const revision = (await snapshot())?.landlordRevision;
    expect((await POST(request({ ...consent, terms: false, revision }))).status).toBe(400);
    expect((await POST(request({ ...consent, revision: 'stale' }))).status).toBe(409);
    expect(db.userSecurityEvent.create).not.toHaveBeenCalled();
  });
  it('keeps an unverified submission gated and derives approval from live decisions', async () => {
    const original = await snapshot();
    expect(original?.landlordState).toBe('draft');
    expect(original?.currentStep).toBe('landlordReview');
    const response = await POST(request({ ...consent, revision: original?.landlordRevision }));
    expect(response.status).toBe(200);
    expect(db.user.update.mock.calls[0][0].data.onboardingStatus).toBe('in_progress');
    db.userSecurityEvent.findFirst.mockResolvedValue(
      db.userSecurityEvent.create.mock.calls[0][0].data
    );
    expect(await snapshot()).toMatchObject({ landlordState: 'submitted', status: 'in_progress' });
    db.landlordDocument.findMany.mockResolvedValue([{ ...file, status: 'under_review' }]);
    expect((await snapshot())?.landlordState).toBe('under_review');
    db.payout.mockResolvedValue({ ready: true });
    db.landlordDocument.findMany.mockResolvedValue([{ ...file, status: 'verified' }]);
    expect(await snapshot()).toMatchObject({ landlordState: 'verified', status: 'completed' });
    db.landlordProfile.findUnique.mockResolvedValue({ ...profile, legalName: 'Updated Owner' });
    expect(await snapshot()).toMatchObject({
      landlordState: 'action_required',
      currentStep: 'landlordReview',
    });
  });
  it('does not accept a legacy completed flag or rejected document as verification', async () => {
    db.landlordDocument.findMany.mockResolvedValue([{ ...file, status: 'action_required' }]);
    expect(await snapshot()).toMatchObject({
      landlordState: 'action_required',
      currentStep: 'identity',
      canComplete: false,
    });
    expect((await POST(request(consent))).status).toBe(400);
  });
  it('only accepts an outstanding invitation for the signed-in email', async () => {
    db.legalSubjectMember.updateMany.mockResolvedValue({ count: 0 });
    expect((await respond(request({ id: 'other', accept: true }))).status).toBe(409);
    expect(db.legalSubjectMember.updateMany.mock.calls[0][0].where).toMatchObject({
      id: 'other',
      status: 'invited',
      userId: null,
      email: { equals: 'ada@example.com' },
      subject: { primaryUserId: { not: 'ada' } },
    });
    expect(db.userSecurityEvent.create).not.toHaveBeenCalled();
  });
  it('requires an admin role and review notes for corrections', async () => {
    const input = request({ id: 'doc1', status: 'action_required', note: '' });
    expect((await decide(input)).status).toBe(400);
    expect(withAuth).toHaveBeenCalledWith(input, ['admin']);
    expect(db.landlordDocument.updateMany).not.toHaveBeenCalled();
  });
});
