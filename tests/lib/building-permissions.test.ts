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
  it('allows active managers to manage', async () => {
    mocks.orgMember.findUnique.mockResolvedValue({ role: 'manager', status: 'active' });
    expect(await getOrgPropertyAccess({ id: 'manager', role: 'estate_manager' }, 'org', 'manage')).toMatchObject({ allowed: true, canManage: true });
  });
  it('allows active staff to view but denies property changes', async () => {
    mocks.orgMember.findUnique.mockResolvedValue({ role: 'staff', status: 'active' });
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
