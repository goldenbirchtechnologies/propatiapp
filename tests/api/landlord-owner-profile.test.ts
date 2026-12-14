import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { PATCH } from '@/app/api/landlord/owner-profile/route';

const db = vi.hoisted(() => ({
  user: { findUnique: vi.fn(), update: vi.fn() },
  landlordProfile: { findUnique: vi.fn(), upsert: vi.fn() },
  phoneOtp: { deleteMany: vi.fn() },
}));

vi.mock('@/lib/api-auth', () => ({
  withAuth: vi.fn(async () => ({ user: { id: 'owner', role: 'landlord' } })),
}));
vi.mock('@/lib/prisma', () => ({
  prisma: { ...db, $transaction: (run: (tx: typeof db) => Promise<void>) => run(db) },
}));
vi.mock('@/lib/landlord-profile/data', () => ({ loadLandlordWorkspace: async () => ({}) }));
vi.mock('@/lib/landlord-profile/ownership', () => ({ syncOwnerSubject: vi.fn() }));
vi.mock('@/lib/locations/validate', () => ({
  validateLocation: async () => ({ ok: true, countryCode: 'NG', jurisdictionId: 'jur_la' }),
}));

const patch = (primaryPhone: string) =>
  PATCH(
    new NextRequest('http://localhost/api/landlord/owner-profile', {
      method: 'PATCH',
      body: JSON.stringify({
        primaryPhone,
        phoneVerified: true,
        contactEmail: 'ada@example.com',
        countryCode: 'NG',
        streetAddress: '14 King Street',
        city: 'Ikeja',
        stateRegion: 'Lagos',
        postalCode: '100001',
      }),
    })
  );

describe('landlord contact save', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    db.user.findUnique.mockResolvedValueOnce({ phone: '+2348012345678' });
  });

  it('saves the normalized phone and jurisdiction without an OTP and clears stale verification', async () => {
    expect((await patch('0802 345 6789')).status).toBe(200);
    expect(db.user.update).toHaveBeenCalledWith({
      where: { id: 'owner' },
      data: {
        phone: '+2348023456789',
        phoneVerified: false,
        countryId: 'NG',
        jurisdictionId: 'jur_la',
        city: 'Ikeja',
        addressLine1: '14 King Street',
      },
    });
    expect(db.phoneOtp.deleteMany).toHaveBeenCalledWith({ where: { userId: 'owner' } });
    expect(db.landlordProfile.upsert.mock.calls[0][0].update).toMatchObject({
      primaryPhone: '+2348023456789',
      mailingAddress: '14 King Street, Ikeja, Lagos, 100001',
    });
  });

  it('leaves the existing verification flag alone for the same phone', async () => {
    expect((await patch('08012345678')).status).toBe(200);
    expect(db.user.update.mock.calls[0][0].data).not.toHaveProperty('phoneVerified');
    expect(db.phoneOtp.deleteMany).not.toHaveBeenCalled();
  });

  it('rejects a duplicate or blank number', async () => {
    db.user.findUnique.mockResolvedValueOnce({ id: 'another-owner' });
    expect((await patch('+2348023456789')).status).toBe(409);
    expect((await patch('')).status).toBe(400);
    expect(db.user.update).not.toHaveBeenCalled();
  });
});
