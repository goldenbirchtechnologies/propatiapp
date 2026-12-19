import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as confirmRole } from '@/app/api/onboarding/role/route';
import { POST as changeRole } from '@/app/api/admin/users/[id]/change-role/route';
import { PATCH as updateProfile } from '@/app/api/users/me/profile/route';
import { getCurrentUser, getCurrentUserWithProfile } from '@/lib/auth';

const mocks = vi.hoisted(() => ({
  session: vi.fn(), find: vi.fn(), update: vi.fn(), log: vi.fn(),
}));
vi.mock('@/lib/auth-bypass', () => ({ resolveAuthUserId: mocks.session, isAuthBypassEnabled: () => false }));
vi.mock('@clerk/nextjs/server', () => ({ currentUser: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: { user: { findUnique: mocks.find, update: mocks.update } } }));
vi.mock('@/lib/audit-log', () => ({ createAuditLog: mocks.log }));

const customer = { id: 'user-1', clerkId: 'clerk-1', isActive: true, isBanned: false, role: 'tenant' };
const target = { params: Promise.resolve({ id: 'user-2' }) };
const request = (role: string) => new NextRequest('http://localhost/api', {
  method: 'POST', body: JSON.stringify({ role, fullName: 'Ada Okafor', isActive: true }),
});

describe('account role boundaries', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.session.mockResolvedValue(customer.clerkId);
    mocks.find.mockResolvedValue(customer);
    mocks.update.mockResolvedValue({ ...customer, yearlyIncome: null });
  });

  it('confirms the existing onboarding role without allowing reassignment', async () => {
    expect((await confirmRole(request('tenant'))).status).toBe(200);
    expect((await confirmRole(request('admin'))).status).toBe(400);
    expect((await confirmRole(request('estate_manager'))).status).toBe(403);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('ignores privileged fields in a self-service profile update', async () => {
    expect((await updateProfile(request('admin'))).status).toBe(200);
    expect(mocks.update.mock.calls[0][0].data).toEqual({ fullName: 'Ada Okafor' });
  });

  it('rejects anonymous and non-admin requests before changing another account', async () => {
    mocks.session.mockResolvedValueOnce(null);
    expect((await changeRole(request('admin'), target)).status).toBe(401);
    expect((await changeRole(request('admin'), target)).status).toBe(403);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it.each([{ isActive: false }, { isBanned: true }])('rejects disabled admins across API and dashboard helpers (%j)', async flags => {
    mocks.find.mockResolvedValue({ ...customer, role: 'admin', ...flags });
    expect((await changeRole(request('agent'), target)).status).toBe(403);
    await expect(getCurrentUser()).resolves.toBeNull();
    await expect(getCurrentUserWithProfile()).resolves.toBeNull();
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('accepts only a validated role from an active Prisma admin and logs the change', async () => {
    mocks.find.mockResolvedValue({ ...customer, role: 'admin' });
    expect((await changeRole(request('unknown'), target)).status).toBe(400);
    expect((await changeRole(request('agent'), target)).status).toBe(200);
    expect(mocks.update).toHaveBeenCalledExactlyOnceWith({ where: { id: 'user-2' }, data: { role: 'agent' } });
    expect(mocks.log).toHaveBeenCalledWith(expect.objectContaining({ adminId: 'user-1', targetId: 'user-2' }));
  });
});
