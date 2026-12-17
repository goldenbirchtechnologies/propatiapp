import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { getSettlementSummary } from '@/lib/settlement';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { LanguageSetting } from '@/components/features/localization/locale-switcher';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { AGENT_NAVIGATION } from '@/lib/navigation';
import { normalizeAgentOnboardingDetails } from '@/lib/onboarding/agent-details';
import AgentProfileClient from './AgentProfileClient';

export default async function Page() {
  const user = await getCurrentUserWithProfile();
  if (!user || user.role !== 'agent') redirect('/dashboard');

  // Fetch the user with all needed fields from Prisma
  const profile = await prisma.user.findUnique({
    where: { clerkId: user.clerkId },
    select: {
      id: true,
      email: true,
      phone: true,
      role: true,
      fullName: true,
      avatarUrl: true,
      createdAt: true,
      lastLogin: true,
      agentTier: true,
      agentApproved: true,
      profileBio: true,
      agentBio: true,
      agentAreas: true,
      ninVerified: true,
      verifiedCredentials: { where: { type: 'bvn', status: 'approved' }, select: { id: true }, take: 1 },
      phoneVerified: true,
      idVerified: true,
      profileCompleted: true,
      mfa: {
        select: {
          status: true,
          totpVerified: true,
          enabledAt: true,
        },
      },
      agentOnboardingProfile: {
        select: {
          onboardingDetails: true,
          applicationReference: true,
        },
      },
      businessProfiles: {
        select: {
          id: true,
          companyName: true,
          cacNumber: true,
          rcNumber: true,
          verified: true,
        },
        take: 1,
      },
      licenses: {
        where: { status: 'approved' },
        select: {
          id: true,
          board: true,
          licenseType: true,
          registrationNo: true,
          issuingBody: true,
          validUntil: true,
          reviewedAt: true,
        },
        orderBy: { reviewedAt: 'desc' },
        take: 1,
      },
      managedListings: {
        where: { status: 'active' },
        select: { id: true },
      },
      agentAgreements: {
        where: { status: 'fully_signed' },
        select: { id: true },
      },
      receivedTransactions: {
        where: { status: 'released' },
        select: { id: true },
      },
    },
  });

  if (!profile) redirect('/sign-in');

  const settlement = await getSettlementSummary(profile.id);

  // New verifications are represented by a non-sensitive credential proof;
  // the encrypted column remains only for legacy records.
  const profileWithBvn = {
    ...profile,
    bvnVerified: Boolean(profile.verifiedCredentials.length),
    onboardingDetails: normalizeAgentOnboardingDetails(
      profile.agentOnboardingProfile?.onboardingDetails,
    ),
    applicationReference:
      profile.agentOnboardingProfile?.applicationReference ?? null,
  };

  return (
    <DashboardShell
      navigation={AGENT_NAVIGATION}
      userRole={user.role}
      userName={user.fullName}
      userAvatar={user.avatarUrl || undefined}
    >

      <ErrorBoundary>
        <LanguageSetting />

      <AgentProfileClient user={profileWithBvn} settlement={settlement} />

      </ErrorBoundary>
    </DashboardShell>
  );
}
