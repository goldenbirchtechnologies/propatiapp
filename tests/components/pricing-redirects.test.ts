import { describe, expect, it, vi } from 'vitest';
import OnboardingPage from '@/app/onboarding/page';
import SubscriptionPage from '@/app/subscription/page';

const { getUser, update, snapshot } = vi.hoisted(() => ({
  getUser: vi.fn(), update: vi.fn(), snapshot: vi.fn(),
}));
vi.mock('@/lib/auth', async (original) => ({
  ...(await original<typeof import('@/lib/auth')>()),
  getCurrentUser: getUser,
}));
vi.mock('@/lib/prisma', () => ({ prisma: { user: { updateMany: update } } }));
vi.mock('@/lib/onboarding/status', () => ({
  getOnboardingSnapshot: snapshot,
}));
vi.mock('next/navigation', () => ({
  redirect: (path: string) => {
    throw new Error(path);
  },
}));

describe('Plan selection redirects', () => {
  it('sends a new estate manager to review an annual plan', async () => {
    getUser.mockResolvedValueOnce({ id: 'new', role: 'tenant', onboardingRequired: true, onboardingStatus: 'not_started' });
    snapshot.mockResolvedValueOnce({ role: 'estate_manager', required: true });
    const searchParams = Promise.resolve({
      role: 'estate_manager',
      plan: 'ESTATE_GROWTH',
      cadence: 'annual',
    });
    await expect(OnboardingPage({ searchParams })).rejects.toThrow(
      '/dashboard/estate-manager/subscription?plan=ESTATE_GROWTH&cadence=annual'
    );
    expect(update).toHaveBeenCalledWith({
      where: { id: 'new', role: 'tenant', onboardingRequired: true, onboardingStatus: 'not_started', isActive: true, isBanned: false },
      data: { role: 'estate_manager' },
    });
  });

  it('ignores privileged roles and plans for a different account type', async () => {
    getUser.mockResolvedValueOnce({ id: 'new', role: 'tenant', onboardingRequired: true, onboardingStatus: 'not_started' });
    snapshot.mockResolvedValueOnce({ role: 'tenant', required: true });
    update.mockClear();
    const searchParams = Promise.resolve({ role: 'admin', plan: 'AGENT_PRO' });
    await expect(OnboardingPage({ searchParams })).rejects.toThrow(/^\/dashboard\/tenant$/);
    expect(update).not.toHaveBeenCalled();
  });

  it('does not reassign a pre-existing account with the default onboarding status', async () => {
    getUser.mockResolvedValueOnce({ id: 'existing', role: 'tenant', onboardingRequired: false, onboardingStatus: 'not_started' });
    snapshot.mockResolvedValueOnce({ role: 'tenant', required: false });
    update.mockClear();
    const searchParams = Promise.resolve({ role: 'estate_manager' });
    await expect(OnboardingPage({ searchParams })).rejects.toThrow(/^\/dashboard\/tenant$/);
    expect(update).not.toHaveBeenCalled();
  });

  it('uses the stored role if a concurrent change wins during signup', async () => {
    getUser.mockResolvedValueOnce({ id: 'new', role: 'tenant', onboardingRequired: true, onboardingStatus: 'not_started' });
    update.mockResolvedValueOnce({ count: 0 });
    snapshot.mockResolvedValueOnce({ role: 'agent', required: true });
    const searchParams = Promise.resolve({ role: 'estate_manager', plan: 'ESTATE_GROWTH' });
    await expect(OnboardingPage({ searchParams })).rejects.toThrow(/^\/dashboard\/agent$/);
  });

  it('preserves the payment reference ahead of any plan selection', async () => {
    getUser.mockResolvedValueOnce({ role: 'agent' });
    const searchParams = Promise.resolve({ plan: 'AGENT_PRO', reference: 'PBILL-test' });
    await expect(SubscriptionPage({ searchParams })).rejects.toThrow(
      '/dashboard/agent/subscription?reference=PBILL-test'
    );
  });
});
