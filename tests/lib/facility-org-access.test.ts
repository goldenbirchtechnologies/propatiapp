import { beforeEach, describe, expect, it, vi } from 'vitest';

const database = vi.hoisted(() => ({
  orgFindUnique: vi.fn(),
  orgFindMany: vi.fn(),
  memberFindUnique: vi.fn(),
  memberFindMany: vi.fn(),
}));

vi.mock('@/lib/prisma', () => ({
  prisma: {
    organisation: { findUnique: database.orgFindUnique, findMany: database.orgFindMany },
    orgMember: { findUnique: database.memberFindUnique, findMany: database.memberFindMany },
  },
}));

import { canAccessOrgMaintenance, estateManagerMaintenanceWhere, orgMaintenanceListingScope } from '@/lib/facility/org-access';

const allPermissions = [
  'view_maintenance', 'create_maintenance', 'assign_maintenance', 'update_maintenance', 'resolve_maintenance',
];

function member(overrides: Record<string, unknown> = {}) {
  return {
    orgId: 'org-1', userId: 'manager-1', role: 'manager', status: 'active',
    permissions: allPermissions, scope: 'current', propertyIds: ['listing-1'],
    includeFutureProperties: false, invitationExpiresAt: null,
    ...overrides,
  };
}

describe('organisation maintenance action access', () => {
  beforeEach(() => {
    for (const mock of Object.values(database)) mock.mockReset();
    database.orgFindUnique.mockResolvedValue({ ownerId: 'owner-1' });
    database.memberFindUnique.mockResolvedValue(member());
  });

  it('denies access to a missing organisation', async () => {
    database.orgFindUnique.mockResolvedValue(null);
    await expect(canAccessOrgMaintenance('owner-1', 'org-1', 'listing-1', 'view')).resolves.toBe(false);
    expect(database.memberFindUnique).not.toHaveBeenCalled();
  });

  it('lets the organisation owner act without a membership record', async () => {
    for (const action of ['view', 'create', 'assign', 'update', 'resolve'] as const) {
      await expect(canAccessOrgMaintenance('owner-1', 'org-1', null, action)).resolves.toBe(true);
    }
    expect(database.orgFindUnique).toHaveBeenCalledWith({ where: { id: 'org-1' }, select: { ownerId: true } });
    expect(database.memberFindUnique).not.toHaveBeenCalled();
  });

  it('requires both the selected listing scope and the action permission', async () => {
    await expect(canAccessOrgMaintenance('manager-1', 'org-1', 'listing-1', 'update')).resolves.toBe(true);
    await expect(canAccessOrgMaintenance('manager-1', 'org-1', 'listing-2', 'update')).resolves.toBe(false);
    await expect(canAccessOrgMaintenance('manager-1', 'org-1', null, 'update')).resolves.toBe(false);
    expect(database.memberFindUnique).toHaveBeenCalledWith({ where: { orgId_userId: { orgId: 'org-1', userId: 'manager-1' } } });
  });

  it('does not let a view permission imply create, update or resolution', async () => {
    database.memberFindUnique.mockResolvedValue(member({ permissions: ['view_maintenance'] }));
    await expect(canAccessOrgMaintenance('manager-1', 'org-1', 'listing-1', 'view')).resolves.toBe(true);
    for (const action of ['create', 'assign', 'update', 'resolve'] as const) {
      await expect(canAccessOrgMaintenance('manager-1', 'org-1', 'listing-1', action)).resolves.toBe(false);
    }
  });

  it('denies an otherwise scoped manager with no maintenance permission', async () => {
    database.memberFindUnique.mockResolvedValue(member({ permissions: [] }));
    await expect(canAccessOrgMaintenance('manager-1', 'org-1', 'listing-1', 'view')).resolves.toBe(false);
  });

  it.each(['accountant', 'owner_view'])('denies %s even with maintenance permissions', async (role) => {
    database.memberFindUnique.mockResolvedValue(member({ role }));
    await expect(canAccessOrgMaintenance('manager-1', 'org-1', 'listing-1', 'view')).resolves.toBe(false);
  });

  it('denies missing, pending, expired-invitation and removed memberships', async () => {
    database.memberFindUnique.mockResolvedValue(null);
    await expect(canAccessOrgMaintenance('manager-1', 'org-1', 'listing-1', 'view')).resolves.toBe(false);
    database.memberFindUnique.mockResolvedValue(member({ status: 'pending', invitationExpiresAt: new Date('2020-01-01T00:00:00.000Z') }));
    await expect(canAccessOrgMaintenance('manager-1', 'org-1', 'listing-1', 'view')).resolves.toBe(false);
    database.memberFindUnique.mockResolvedValue(member({ status: 'removed' }));
    await expect(canAccessOrgMaintenance('manager-1', 'org-1', 'listing-1', 'view')).resolves.toBe(false);
  });

  it.each([{ invitationRevokedAt: new Date() }, { invitationStatus: 'revoked' }])(
    'rejects revoked access for a ticket, a collection and the dashboard %j', async revoked => {
      const assignment = member({ ...revoked, scope: 'future' });
      database.memberFindUnique.mockResolvedValue(assignment);
      database.orgFindMany.mockResolvedValue([]);
      database.memberFindMany.mockResolvedValue([assignment]);
      await expect(canAccessOrgMaintenance('manager-1', 'org-1', 'listing-1', 'view')).resolves.toBe(false);
      await expect(orgMaintenanceListingScope('manager-1', 'org-1', 'view')).resolves.toBeNull();
      expect((await estateManagerMaintenanceWhere('manager-1')).OR).not.toContainEqual({ orgId: 'org-1' });
    },
  );

  it('grants a permitted manager future scope without a selected listing', async () => {
    database.memberFindUnique.mockResolvedValue(member({ scope: 'future', propertyIds: [] }));
    await expect(canAccessOrgMaintenance('manager-1', 'org-1', null, 'view')).resolves.toBe(true);
    await expect(canAccessOrgMaintenance('manager-1', 'org-1', 'new-listing', 'resolve')).resolves.toBe(true);
    database.memberFindUnique.mockResolvedValue(member({ propertyIds: [], includeFutureProperties: true }));
    await expect(canAccessOrgMaintenance('manager-1', 'org-1', 'new-listing', 'view')).resolves.toBe(true);
  });
});

describe('organisation maintenance collection scope', () => {
  beforeEach(() => {
    for (const mock of Object.values(database)) mock.mockReset();
    database.orgFindUnique.mockResolvedValue({ ownerId: 'owner-1' });
    database.memberFindUnique.mockResolvedValue(member());
  });

  it('gives the owner the whole organisation without a membership', async () => {
    await expect(orgMaintenanceListingScope('owner-1', 'org-1', 'view')).resolves.toEqual({ all: true, listingIds: [] });
    expect(database.memberFindUnique).not.toHaveBeenCalled();
  });

  it('restricts a current member to assigned listings', async () => {
    await expect(orgMaintenanceListingScope('manager-1', 'org-1', 'view')).resolves.toEqual({ all: false, listingIds: ['listing-1'] });
  });

  it('denies a member without view permission even if they can update tickets', async () => {
    database.memberFindUnique.mockResolvedValue(member({ permissions: ['update_maintenance'] }));
    await expect(orgMaintenanceListingScope('manager-1', 'org-1', 'view')).resolves.toBeNull();
  });
});

describe('estate manager maintenance list scope', () => {
  beforeEach(() => {
    for (const mock of Object.values(database)) mock.mockReset();
    database.orgFindMany.mockResolvedValue([{ id: 'owned-org' }]);
    database.memberFindMany.mockResolvedValue([]);
  });

  it('includes owned organisations and owned property spaces', async () => {
    await expect(estateManagerMaintenanceWhere('owner-1')).resolves.toEqual({
      OR: [
        { orgId: { in: ['owned-org'] } },
        { space: { property: { ownerId: 'owner-1' } } },
      ],
    });
  });

  it('scopes current managers to selected listings and future managers to their organisation', async () => {
    database.memberFindMany.mockResolvedValue([
      member({ orgId: 'current-org', propertyIds: ['listing-1', 'listing-2'] }),
      member({ orgId: 'future-org', scope: 'future', propertyIds: [] }),
      member({ orgId: 'no-view-org', permissions: ['update_maintenance'] }),
    ]);
    const where = await estateManagerMaintenanceWhere('manager-1');
    expect(where.OR).toContainEqual({ orgId: 'current-org', listingId: { in: ['listing-1', 'listing-2'] } });
    expect(where.OR).toContainEqual({ orgId: 'future-org' });
    expect(where.OR).not.toContainEqual(expect.objectContaining({ orgId: 'no-view-org' }));
    expect(database.memberFindMany).toHaveBeenCalledWith({
      where: {
        userId: 'manager-1', status: 'active', role: { in: ['manager', 'maintenance'] },
        invitationRevokedAt: null, invitationStatus: { notIn: ['revoked', 'expired'] },
      },
      select: expect.objectContaining({ orgId: true, invitationRevokedAt: true, invitationStatus: true, propertyIds: true }),
    });
  });
});
