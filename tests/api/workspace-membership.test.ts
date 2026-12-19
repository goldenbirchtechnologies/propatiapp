import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET as settings, PATCH as edit } from '@/app/api/orgs/[id]/route';
import { GET as listings, DELETE as detach } from '@/app/api/orgs/[id]/listings/route';
import { GET as team, POST as invite } from '@/app/api/orgs/[id]/members/route';
import { PATCH as update, DELETE as remove } from '@/app/api/orgs/[id]/members/[memberId]/route';
import { POST as accept } from '@/app/api/orgs/[id]/invite/accept/route';

const db = vi.hoisted(() => ({
  organisation: { findUnique: vi.fn(), update: vi.fn() },
  orgMember: { findUnique: vi.fn(), findMany: vi.fn(), findFirst: vi.fn(), count: vi.fn(), create: vi.fn(), update: vi.fn() },
  orgListing: { findMany: vi.fn(), count: vi.fn(), findUnique: vi.fn(), delete: vi.fn() },
  listing: { groupBy: vi.fn(), count: vi.fn() },
}));
const auth = vi.hoisted(() => vi.fn());
vi.mock('@/lib/prisma', () => ({ prisma: db }));
vi.mock('@/lib/api-auth', () => ({ withAuth: auth }));
vi.mock('@/lib/org-property-access', () => ({ getOrganisationPlanLimits: async () => null }));
vi.mock('@/lib/email', () => ({ sendEmail: vi.fn() }));
vi.mock('@/i18n/communication', () => ({ organisationInvitation: vi.fn() }));

const user = { id: 'manager', role: 'estate_manager', email: 'user@example.test' };
const org = { id: 'c123456789012345678901234', name: 'Harbour', ownerId: 'owner', maxUnits: 5 };
const member = {
  role: 'manager', status: 'active', invitationStatus: 'accepted', invitationRevokedAt: null,
  scope: 'selected', propertyIds: ['one'], includeFutureProperties: false,
  permissions: ['manage_property_operations'],
};
const ctx = { params: Promise.resolve({ id: org.id, memberId: 'target' }) };
function req(path = '', method = 'GET', body?: object) {
  return new NextRequest('http://localhost/api/orgs/' + org.id + path, { method, body: body && JSON.stringify(body) });
}

beforeEach(() => {
  vi.resetAllMocks();
  auth.mockResolvedValue({ user });
  db.organisation.findUnique.mockResolvedValue(org);
  db.orgMember.findUnique.mockResolvedValue(member);
  db.orgListing.findMany.mockResolvedValue([]);
  db.orgListing.count.mockResolvedValue(0);
  db.listing.groupBy.mockResolvedValue([]);
  db.listing.count.mockResolvedValue(0);
});

describe('legacy workspace routes', () => {
  it('applies the same assignment to listing pages and every summary', async () => {
    const result = await listings(req('/listings?scope=published&q=home'), ctx);
    expect(result.status).toBe(200);
    const link = { orgId: org.id, listingId: { in: ['one'] } };
    expect(db.orgListing.findMany.mock.calls[0][0].where).toMatchObject(link);
    expect(db.orgListing.count.mock.calls[0][0].where).toEqual(db.orgListing.findMany.mock.calls[0][0].where);
    for (const [args] of [...db.listing.count.mock.calls, ...db.listing.groupBy.mock.calls]) {
      expect(args.where.orgListings.some).toEqual(link);
    }
    expect((await detach(req('/listings?listingId=two', 'DELETE'), ctx)).status).toBe(403);
    expect(db.orgListing.findUnique).not.toHaveBeenCalled();
    expect(db.orgListing.delete).not.toHaveBeenCalled();
  });

  it('withholds the team, business details and mutation rights from a selected manager', async () => {
    db.organisation.findUnique.mockResolvedValue({ ...org, billingEmail: 'private', members: ['private'] });
    const info = await settings(req('?view=settings'), ctx);
    expect((await info.json()).data).toEqual({ id: org.id, name: org.name, ownerId: org.ownerId, userRole: 'manager', canEdit: false });
    expect((await edit(req('', 'PATCH', { name: 'Changed' }), ctx)).status).toBe(403);
    expect((await team(req('/members'), ctx)).status).toBe(403);
    expect((await invite(req('/members', 'POST', {}), ctx)).status).toBe(403);
    expect((await update(req('/members/target', 'PATCH', {}), ctx)).status).toBe(403);
    expect((await remove(req('/members/target', 'DELETE'), ctx)).status).toBe(403);
    expect(db.organisation.update).not.toHaveBeenCalled();
    expect(db.orgMember.findMany).not.toHaveBeenCalled();
    expect(db.orgMember.update).not.toHaveBeenCalled();
  });

  it('cannot delegate higher authority even with full property operations', async () => {
    db.orgMember.findUnique.mockResolvedValue({ ...member, scope: 'future' });
    db.orgMember.count.mockResolvedValue(1);
    for (const role of ['manager', 'accountant']) {
      expect((await invite(req('/members', 'POST', { email: 'other@example.test', role }), ctx)).status).toBe(403);
    }
    expect(db.orgMember.create).not.toHaveBeenCalled();
  });

  it('lets an owner remove a seat without a membership row and clears the token', async () => {
    db.organisation.findUnique.mockResolvedValue({ ...org, ownerId: user.id });
    db.orgMember.findUnique.mockResolvedValue({ ...member, orgId: org.id, userId: 'other' });
    expect((await remove(req('/members/target', 'DELETE'), ctx)).status).toBe(200);
    expect(db.orgMember.update.mock.calls[0][0].data).toMatchObject({
      status: 'removed', invitationStatus: 'revoked', invitationRevokedAt: expect.any(Date), inviteToken: null,
    });
  });

  it('requires an invitation to restore a removed membership', async () => {
    db.organisation.findUnique.mockResolvedValue({ ...org, ownerId: user.id });
    db.orgMember.findUnique.mockResolvedValue({ ...member, orgId: org.id, userId: 'other', status: 'removed' });
    expect((await update(req('/members/target', 'PATCH', { status: 'active' }), ctx)).status).toBe(409);
    expect(db.orgMember.update).not.toHaveBeenCalled();
  });
});

describe('workspace invitation acceptance', () => {
  const pending = { id: 'seat', userId: user.id, email: user.email, invitationExpiresAt: null };
  const acceptInvite = () => accept(req('/invite/accept?token=token', 'POST'), ctx);

  it.each([{ userId: 'someone-else' }, { email: 'other@example.test' }, { email: null, userId: null }])(
    'rejects invitation binding %j', async change => {
      db.orgMember.findFirst.mockResolvedValue({ ...pending, ...change });
      expect((await acceptInvite()).status).toBe(403);
      expect(db.orgMember.update).not.toHaveBeenCalled();
    },
  );

  it('rechecks the invitation at write time and treats revocation during acceptance as a conflict', async () => {
    db.orgMember.findFirst.mockResolvedValue(pending);
    db.orgMember.update.mockRejectedValue({ code: 'P2025' });
    expect((await acceptInvite()).status).toBe(409);
    expect(db.orgMember.update.mock.calls[0][0]).toMatchObject({
      where: {
        id: 'seat', orgId: org.id, inviteToken: 'token', userId: user.id, email: user.email,
        status: 'pending', invitationStatus: 'pending', invitationRevokedAt: null,
        OR: [{ invitationExpiresAt: null }, { invitationExpiresAt: { gt: expect.any(Date) } }],
      },
      data: { userId: user.id, status: 'active', inviteToken: null },
    });
  });
});
