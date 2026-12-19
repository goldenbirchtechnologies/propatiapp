import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from '@/app/api/orgs/[id]/ledger/route';
import { profileWorkspaces, resolveWorkspaceContext } from '@/lib/workspace-context';

const db = vi.hoisted(() => ({
  organisation: { findUnique: vi.fn() },
  orgMember: { findUnique: vi.fn() },
  orgListing: { findMany: vi.fn() },
  transaction: { findMany: vi.fn(), count: vi.fn(), groupBy: vi.fn() },
  unit: { findMany: vi.fn() },
}));
vi.mock('@/lib/prisma', () => ({ prisma: db }));
vi.mock('@/lib/api-auth', () => ({ withAuth: async () => ({ user: { id: 'manager', role: 'estate_manager' } }) }));

const org = { id: 'estate', ownerId: 'owner', name: 'Estate', maxUnits: 12 };
const manager = {
  userId: 'manager', orgId: org.id, status: 'active', role: 'manager',
  invitationStatus: 'accepted', invitationRevokedAt: null,
  permissions: ['view_payments'], scope: 'selected', propertyIds: ['flat-a'], includeFutureProperties: false,
} as const;

function ledger(query = '') {
  const request = new NextRequest('http://localhost/api/orgs/estate/ledger?' + query);
  return GET(request, { params: Promise.resolve({ id: org.id }) });
}

describe('organisation workspace boundaries', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    db.organisation.findUnique.mockResolvedValue(org);
    db.orgMember.findUnique.mockResolvedValue(manager);
    db.orgListing.findMany.mockResolvedValue([{ listingId: 'flat-a' }]);
    db.transaction.findMany.mockResolvedValue([{ amount: BigInt(12500) }]);
    db.transaction.count.mockResolvedValue(1);
    db.transaction.groupBy.mockResolvedValue([]);
    db.unit.findMany.mockResolvedValue([]);
  });

  it('deduplicates the owner and excludes unrelated, revoked and pending memberships from the switcher', () => {
    const owned = { id: 'owned', ownerId: 'manager' };
    const active = { ...manager, org };
    expect(profileWorkspaces({
      id: 'manager', ownedOrganisations: [owned],
      orgMemberships: [
        { ...active, org: owned, orgId: owned.id },
        { ...active, org: { ...org, id: 'pending' }, orgId: 'pending', status: 'pending' },
        { ...active, org: { ...org, id: 'revoked' }, orgId: 'revoked', invitationRevokedAt: new Date() },
        { ...active, org: { ...org, id: 'other' }, orgId: 'other', userId: 'someone-else' },
        active,
      ],
    })).toEqual([owned, org]);
  });

  it('requires an explicit platform-admin policy and does not fall back to another organisation', async () => {
    const actor = { id: 'admin', role: 'admin' } as const;
    db.orgMember.findUnique.mockResolvedValue(null);
    await expect(resolveWorkspaceContext(actor, org.id)).resolves.toMatchObject({ allowed: false, status: 403 });
    await expect(resolveWorkspaceContext(actor, org.id, { allowPlatformAdmin: true }))
      .resolves.toMatchObject({ allowed: true, access: 'platform_admin' });
    db.organisation.findUnique.mockResolvedValue(null);
    await expect(resolveWorkspaceContext(actor, 'unknown', { allowPlatformAdmin: true }))
      .resolves.toMatchObject({ allowed: false, status: 404 });
  });

  it.each([
    { status: 'pending' }, { status: 'removed' }, { invitationStatus: 'revoked' },
    { invitationRevokedAt: new Date() }, { role: 'maintenance' }, { permissions: ['view_maintenance'] },
  ])('denies ledger access before reading financial data for %j', async change => {
    db.orgMember.findUnique.mockResolvedValue({ ...manager, ...change });
    expect((await ledger()).status).toBe(403);
    expect(db.orgListing.findMany).not.toHaveBeenCalled();
    expect(db.transaction.findMany).not.toHaveBeenCalled();
  });

  it('never lets a requested listing override the workspace scope', async () => {
    expect((await ledger('listingId=elsewhere&export=csv')).status).toBe(404);
    expect(db.orgMember.findUnique).toHaveBeenCalledWith(expect.objectContaining({
      where: { orgId_userId: { orgId: org.id, userId: manager.userId } },
    }));
    expect(db.transaction.findMany).not.toHaveBeenCalled();
    expect(db.unit.findMany).not.toHaveBeenCalled();
  });

  it('applies one scope to transactions, counts, totals and exported units', async () => {
    const response = await ledger('listingId=flat-a&unitId=unit-1');
    expect(response.status).toBe(200);
    expect((await response.json()).data).toEqual([{ amount: '12500' }]);
    expect(db.orgListing.findMany.mock.calls[0][0].where).toEqual({ orgId: org.id, listingId: { in: ['flat-a'] } });
    for (const query of Object.values(db.transaction)) {
      expect(query.mock.calls[0][0].where.listingId).toEqual({ in: ['flat-a'] });
    }
    expect(db.unit.findMany.mock.calls[0][0].where).toEqual({
      organizationId: org.id, id: 'unit-1', listingId: { in: ['flat-a'] },
    });
    expect((await ledger('export=csv')).headers.get('Content-Type')).toBe('text/csv');
    expect(db.unit.findMany.mock.calls[1][0].where).toEqual({
      organizationId: org.id, listingId: { in: ['flat-a'] },
    });
  });

  it('allows an owner with no membership and an active accountant', async () => {
    db.organisation.findUnique.mockResolvedValueOnce({ ...org, ownerId: manager.userId });
    expect((await ledger()).status).toBe(200);
    expect(db.orgMember.findUnique).not.toHaveBeenCalled();
    db.orgMember.findUnique.mockResolvedValue({ ...manager, role: 'accountant', permissions: [] });
    expect((await ledger()).status).toBe(200);
  });
});
