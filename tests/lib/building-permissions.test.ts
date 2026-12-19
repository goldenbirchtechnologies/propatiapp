import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ organisation: { findUnique: vi.fn() }, orgMember: { findUnique: vi.fn() }, effectivePlan: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: mocks }));
vi.mock('@/lib/billing', () => ({ effectivePlan: mocks.effectivePlan }));
import { getOrgPropertyAccess } from '@/lib/org-property-access';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.organisation.findUnique.mockResolvedValue({ id: 'org', name: 'Organization', ownerId: 'owner', maxUnits: 20 });
  mocks.orgMember.findUnique.mockResolvedValue(null);
  mocks.effectivePlan.mockResolvedValue(null);
});

describe('building organization authority', () => {
  it('allows the organization owner to manage without a membership row', async () => {
    expect(await getOrgPropertyAccess({ id: 'owner', role: 'estate_manager' }, 'org', 'manage')).toMatchObject({ allowed: true, isOwner: true, canManage: true });
  });
  it('allows platform administrators to manage', async () => {
    expect(await getOrgPropertyAccess({ id: 'admin', role: 'admin' }, 'org', 'manage')).toMatchObject({ allowed: true, canManage: true });
  });
  it('allows managers with organisation-wide operational permission to manage', async () => {
    mocks.orgMember.findUnique.mockResolvedValue({ role: 'manager', status: 'active', scope: 'future', permissions: ['manage_property_operations'] });
    expect(await getOrgPropertyAccess({ id: 'manager', role: 'estate_manager' }, 'org', 'manage')).toMatchObject({ allowed: true, canManage: true });
  });
  it('does not grant whole-building access for a listing snapshot or an unrelated permission', async () => {
    const actor = { id: 'manager', role: 'estate_manager' } as const;
    for (const grant of [
      { scope: 'selected', propertyIds: ['one'], permissions: ['manage_property_operations'], includeFutureProperties: true },
      { scope: 'current', propertyIds: [], permissions: ['manage_property_operations'] },
      { scope: 'future', permissions: ['view_payments'] },
      { scope: 'future', permissions: ['manage_property_operations'], invitationStatus: 'revoked' },
    ]) {
      mocks.orgMember.findUnique.mockResolvedValue({ role: 'manager', status: 'active', ...grant });
      expect(await getOrgPropertyAccess(actor, 'org', 'view')).toMatchObject({ allowed: false, status: 403 });
      expect(await getOrgPropertyAccess(actor, 'org', 'manage')).toMatchObject({ allowed: false, status: 403 });
    }
  });
  it('allows an assigned representative to view the whole portfolio but denies property changes', async () => {
    mocks.orgMember.findUnique.mockResolvedValue({ role: 'owner_view', status: 'active', scope: 'future', permissions: ['view_owned_properties'] });
    expect(await getOrgPropertyAccess({ id: 'staff', role: 'estate_manager' }, 'org', 'view')).toMatchObject({ allowed: true, canManage: false });
    expect(await getOrgPropertyAccess({ id: 'staff', role: 'estate_manager' }, 'org', 'manage')).toMatchObject({ allowed: false, status: 403 });
  });
  it('denies a manager whose membership is inactive', async () => {
    mocks.orgMember.findUnique.mockResolvedValue({ role: 'manager', status: 'inactive' });
    expect(await getOrgPropertyAccess({ id: 'manager', role: 'estate_manager' }, 'org', 'view')).toMatchObject({ allowed: false, status: 403 });
  });
  it('denies an unrelated estate manager access to another organization', async () => {
    expect(await getOrgPropertyAccess({ id: 'outsider', role: 'estate_manager' }, 'org', 'view')).toMatchObject({ allowed: false, status: 403 });
  });
});
