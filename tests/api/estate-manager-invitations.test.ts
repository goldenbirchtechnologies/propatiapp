import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET, POST } from '@/app/api/dashboard/estate-manager/property-manager-invites/route';

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  organisation: { findFirst: vi.fn(), findUnique: vi.fn() },
  orgMember: { count: vi.fn(), findFirst: vi.fn(), findUnique: vi.fn(), create: vi.fn() },
  orgListing: { findMany: vi.fn() },
  user: { findUnique: vi.fn() },
  planLimits: vi.fn(),
  send: vi.fn(),
}));
vi.mock('@/lib/api-auth', () => ({ withAuth: mocks.auth }));
vi.mock('@/lib/prisma', () => ({ prisma: mocks }));
vi.mock('@/lib/org-property-access', () => ({ getOrganisationPlanLimits: mocks.planLimits }));
vi.mock('@/lib/email', () => ({ sendEmail: mocks.send }));
vi.mock('@/i18n/communication', () => ({ organisationInvitation: async () => ({}) }));

const email = 'manager@example.com';
const url = 'http://localhost/api/dashboard/estate-manager/property-manager-invites';
const invite = () =>
  POST(
    new NextRequest(url + '?orgId=selected', {
      method: 'POST',
      body: JSON.stringify({ email, permissions: ['view_tenants'] }),
    })
  );

beforeEach(() => {
  vi.resetAllMocks();
  mocks.auth.mockResolvedValue({ user: { id: 'owner', role: 'estate_manager', fullName: 'Ada Okafor' } });
  mocks.organisation.findFirst.mockImplementation(({ where }) =>
    Promise.resolve({
      id: where.id ?? 'first',
      name: 'Harbour Estate',
      maxSeats: 5,
    })
  );
  mocks.organisation.findUnique.mockResolvedValue({ ownerId: 'owner' });
  mocks.orgMember.count.mockResolvedValue(1);
  mocks.orgListing.findMany.mockResolvedValue([{ listingId: 'unit1' }]);
  mocks.orgMember.create.mockResolvedValue({ id: 'member', inviteToken: 'test' });
  mocks.planLimits.mockResolvedValue({ maxSeats: 5 });
});

describe('manager invitations', () => {
  it('checks the email and creates the invitation in the selected organization', async () => {
    const result = await GET(new NextRequest(url + '?orgId=selected&email=' + email));
    expect(result.status).toBe(200);
    expect(mocks.orgMember.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ orgId: 'selected' }),
      })
    );
    expect((await invite()).status).toBe(201);
    expect(mocks.orgMember.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ orgId: 'selected', email, propertyIds: ['unit1'] }),
      })
    );
    expect(mocks.send).toHaveBeenCalledTimes(1);
  });

  it('rejects users without management access to the selected organization', async () => {
    mocks.organisation.findUnique.mockResolvedValue({ ownerId: 'another-user' });
    mocks.orgMember.findUnique.mockResolvedValue({ role: 'owner', status: 'active' });
    expect((await invite()).status).toBe(403);
    expect(mocks.orgMember.create).not.toHaveBeenCalled();
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it('keeps the original lookup when callers omit the organization', async () => {
    const result = await GET(new NextRequest(url + '?email=' + email));
    expect(result.status).toBe(200);
    expect(mocks.orgMember.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ orgId: 'first' }),
      })
    );
  });
});
