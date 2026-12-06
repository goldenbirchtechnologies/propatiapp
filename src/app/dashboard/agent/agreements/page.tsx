import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { AGENT_NAVIGATION } from '@/lib/navigation';
import { prisma } from '@/lib/prisma';
import {
  getAgentPermissionListingIds,
  getAgentPropertyPermissionListingIds,
} from '@/lib/agent-access';
import AgentAgreementsClient from './AgentAgreementsClient';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Agreements | PROPTI',
  description: 'View and manage all agreements across your assigned properties.',
};

export default async function AgentAgreementsPage() {
  const user = await getCurrentUserWithProfile();
  if (!user) {
    redirect('/sign-in');
  }
  if (user.role !== 'agent') {
    redirect(getRoleRedirectPath(user.role));
  }

  const displayName = user.fullName || 'Agent';

  let agreements;
  try {
    const [listingIds, propertyListingIds] = await Promise.all([
      getAgentPermissionListingIds(
        user.id,
        'view_agreements',
        'generate_agreements',
        'upload_agreements',
        'manage_tenancy',
      ),
      getAgentPropertyPermissionListingIds(
        user.id,
        'view_agreements',
        'generate_agreements',
        'upload_agreements',
        'manage_tenancy',
      ),
    ]);
    const permittedListingIds = [...new Set([...listingIds, ...propertyListingIds])];
    // Fetch agreements where agent is directly assigned OR through AgentAssignment with proper scope
    agreements = await prisma.agreement.findMany({
      where: {
        OR: [
          { agentId: user.id },
          { listingId: { in: permittedListingIds } },
        ],
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: {
        listing: {
          select: {
            id: true,
            title: true,
            address: true,
            area: true,
            state: true,
            listingType: true,
          },
        },
        landlord: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
        tenant: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
        agent: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
        signatures: {
          select: {
            id: true,
            role: true,
            signedAt: true,
          },
          orderBy: { signedAt: 'asc' },
        },
      },
    });
  } catch (error) {
    console.error('AgentAgreementsPage server data load error:', error);
    return (
      <DashboardShell
        navigation={AGENT_NAVIGATION}
        userRole={user.role}
        userName={displayName}
        userAvatar={user.avatarUrl || undefined}
      >
        <div className="rounded-lg border border-red-500/30 bg-destructive/5 p-6 text-center" role="alert">
          <p className="text-error font-medium mb-1">Unable to load agreements</p>
          <p className="text-sm text-on-surface-variant dark:text-surface-variant">
            Something went wrong while fetching your agreements. Please try again later.
          </p>
        </div>
      </DashboardShell>
    );
  }

  const serializedAgreements = agreements.map((agr) => ({
    id: agr.id,
    type: agr.type,
    status: agr.status,
    createdAt: agr.createdAt?.toISOString() ?? new Date().toISOString(),
    updatedAt: agr.updatedAt?.toISOString() ?? new Date().toISOString(),
    templateVars: agr.templateVars,
    listing: {
      id: agr.listing?.id ?? '',
      title: agr.listing?.title ?? 'Untitled',
      address: agr.listing?.address ?? '',
      area: agr.listing?.area ?? '',
      state: agr.listing?.state ?? '',
      listingType: agr.listing?.listingType ?? agr.type,
    },
    landlord: agr.landlord
      ? {
          id: agr.landlord.id,
          fullName: agr.landlord.fullName,
          email: agr.landlord.email,
        }
      : null,
    tenant: agr.tenant
      ? {
          id: agr.tenant.id,
          fullName: agr.tenant.fullName,
          email: agr.tenant.email,
        }
      : null,
    agent: agr.agent
      ? {
          id: agr.agent.id,
          fullName: agr.agent.fullName,
          email: agr.agent.email,
        }
      : null,
    signatures: agr.signatures.map((signature) => ({
      id: signature.id,
      role: signature.role,
      signedAt: signature.signedAt?.toISOString() ?? null,
    })),
    rentAmount: agr.rentAmount ? Number(agr.rentAmount) : 0,
    cautionDeposit: agr.cautionDeposit ? Number(agr.cautionDeposit) : 0,
    startDate: agr.startDate?.toISOString() ?? null,
    endDate: agr.endDate?.toISOString() ?? null,
  }));

  return (
    <DashboardShell
      navigation={AGENT_NAVIGATION}
      userRole={user.role}
      userName={displayName}
      userAvatar={user.avatarUrl || undefined}
    >
      <ErrorBoundary>
        <AgentAgreementsClient agreements={serializedAgreements} />
      </ErrorBoundary>
    </DashboardShell>
  );
}
