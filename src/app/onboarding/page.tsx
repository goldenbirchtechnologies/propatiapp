import { rolePlans } from '@/lib/plans';
import { redirect } from 'next/navigation';
import { getCurrentUser, getRoleRedirectPath } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { initialAccountRole } from '@/lib/account-role';
import { getOnboardingSnapshot } from '@/lib/onboarding/status';

export const dynamic = 'force-dynamic';

/**
 * `/onboarding` is no longer a page of its own.
 *
 * The dossier is now a blurred overlay on the role dashboard, so every entry
 * point that still points here (Clerk's post-sign-up redirect, old bookmarks)
 * lands the user on their dashboard where `OnboardingOverlay` picks up the
 * incomplete snapshot and opens the wizard.
 */
export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string; plan?: string; cadence?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/sign-in');

  // The signup screen carries the user's selected, non-privileged role through
  // the redirect URL. It is validated here on the server; Clerk metadata is
  // never trusted for authorization.
  const { role, plan, cadence } = await searchParams;
  const requestedRole = initialAccountRole(role);
  if (
    requestedRole !== 'tenant' &&
    user.onboardingRequired &&
    user.onboardingStatus === 'not_started' &&
    user.role === 'tenant'
  ) {
    // Complete the initial signup choice once. A stale redirect must not
    // overwrite another request's assignment or change an existing account.
    await prisma.user.updateMany({
      where: {
        id: user.id, isActive: true, isBanned: false, role: 'tenant',
        onboardingRequired: true, onboardingStatus: 'not_started',
      },
      data: { role: requestedRole },
    });
  }

  const snapshot = await getOnboardingSnapshot(user.id);
  if (!snapshot) redirect('/sign-in');

  const target = getRoleRedirectPath(snapshot.role);
  if (plan && rolePlans(snapshot.role).includes(plan)) {
    const interval = snapshot.role === 'tenant' ? 'once' : cadence === 'annual' ? 'annual' : 'monthly';
    redirect(target + '/subscription?' + new URLSearchParams({ plan, cadence: interval }));
  }
  if (snapshot.role === 'landlord' && snapshot.required && snapshot.landlordState === 'draft')
    redirect(target + '?onboarding=1');
  redirect(target);
}
