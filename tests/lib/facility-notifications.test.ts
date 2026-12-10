import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  orgFindUnique: vi.fn(), listingFindUnique: vi.fn(), spaceFindUnique: vi.fn(), unitFindUnique: vi.fn(),
  memberFindMany: vi.fn(), userFindUnique: vi.fn(), canAccess: vi.fn(), canView: vi.fn(),
}));

vi.mock('@/lib/prisma', () => ({ prisma: {
  organisation: { findUnique: mocks.orgFindUnique },
  listing: { findUnique: mocks.listingFindUnique },
  space: { findUnique: mocks.spaceFindUnique },
  unit: { findUnique: mocks.unitFindUnique },
  orgMember: { findMany: mocks.memberFindMany },
  user: { findUnique: mocks.userFindUnique },
} }));
vi.mock('@/lib/facility/org-access', () => ({ canAccessOrgMaintenance: mocks.canAccess }));
vi.mock('@/lib/facility/tickets', () => ({ canViewMaintenanceTicket: mocks.canView }));

import { getMaintenanceStaffRecipientIds } from '@/lib/facility/notifications';

const ticket = {
  id: 'ticket-1', orgId: 'org-1', listingId: 'listing-1', spaceId: null, unitId: null,
  tenantId: 'tenant-1', raisedBy: 'tenant-1', assignedTo: 'former-agent',
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.orgFindUnique.mockResolvedValue({ ownerId: 'org-owner' });
  mocks.listingFindUnique.mockResolvedValue({ ownerId: 'landlord-1' });
  mocks.memberFindMany.mockResolvedValue([{ userId: 'scoped-manager' }, { userId: 'unscoped-manager' }]);
  mocks.canAccess.mockImplementation(async (id: string) => id === 'scoped-manager');
  mocks.userFindUnique.mockResolvedValue({ id: 'former-agent', role: 'agent' });
  mocks.canView.mockResolvedValue(false);
});

describe('maintenance staff notifications', () => {
  it('includes current property authorities and excludes out-of-scope members and former agents', async () => {
    const recipients = await getMaintenanceStaffRecipientIds(ticket);
    expect(recipients).toEqual(expect.arrayContaining([
      'org-owner', 'landlord-1', 'scoped-manager',
    ]));
    expect(recipients).not.toContain('unscoped-manager');
    expect(recipients).not.toContain('former-agent');
    expect(recipients).not.toContain('tenant-1');
  });

  it('does not create recipients when there is no current authority record', async () => {
    mocks.orgFindUnique.mockResolvedValue(null);
    mocks.listingFindUnique.mockResolvedValue(null);
    mocks.memberFindMany.mockResolvedValue([]);
    await expect(getMaintenanceStaffRecipientIds({ ...ticket, assignedTo: null })).resolves.toEqual([]);
  });
});
