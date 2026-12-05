import { notFound, redirect } from 'next/navigation';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { AGENT_NAVIGATION } from '@/lib/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { getAgentPropertyPermissionListingIds } from '@/lib/agent-access';
import AgentAgreementDetailClient from './AgentAgreementDetailClient';

export const dynamic = 'force-dynamic';

export default async function AgentAgreementDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'agent') redirect(getRoleRedirectPath(user.role));

  const { id } = await params;
  const { tab } = await searchParams;
  const propertyListingIds = await getAgentPropertyPermissionListingIds(
    user.id,
    'view_agreements',
    'generate_agreements',
    'upload_agreements',
    'manage_tenancy'
  );
  const agreement = await prisma.agreement.findFirst({
    where: {
      id,
      OR: [
        { agentId: user.id },
        { listingId: { in: propertyListingIds } },
        {
          listing: {
            assignments: {
              some: {
                agentId: user.id,
                status: 'active',
              },
            },
          },
        },
      ],
    },
    include: {
      listing: {
        select: {
          id: true,
          title: true,
          address: true,
          area: true,
          state: true,
          listingType: true,
          price: true,
          pricePeriod: true,
          owner: {
            select: {
              id: true,
              fullName: true,
              email: true,
              phone: true,
            },
          },
        },
      },
      landlord: {
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
        },
      },
      tenant: {
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
        },
      },
      agent: {
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
        },
      },
      signatures: {
        orderBy: { signedAt: 'asc' },
        include: {
          signer: {
            select: {
              id: true,
              fullName: true,
              email: true,
            },
          },
        },
      },
      transactions: {
        select: {
          id: true,
          type: true,
          status: true,
          amount: true,
          createdAt: true,
        },
        take: 10,
        orderBy: { createdAt: 'desc' },
      },
    },
  });

  if (!agreement) notFound();

  return (
    <DashboardShell
      navigation={AGENT_NAVIGATION}
      userRole={user.role}
      userName={user.fullName || 'Agent'}
      userAvatar={user.avatarUrl || undefined}
    >
      <AgentAgreementDetailClient
        initialTab={tab}
        agreement={{
          id: agreement.id,
          type: agreement.type,
          status: agreement.status,
          createdAt: agreement.createdAt.toISOString(),
          updatedAt: agreement.updatedAt.toISOString(),
          startDate: agreement.startDate?.toISOString() ?? null,
          endDate: agreement.endDate?.toISOString() ?? null,
          rentAmount: agreement.rentAmount ? Number(agreement.rentAmount) : 0,
          rentPeriod: agreement.rentPeriod,
          cautionDeposit: agreement.cautionDeposit
            ? Number(agreement.cautionDeposit)
            : null,
          serviceCharge: agreement.serviceCharge
            ? Number(agreement.serviceCharge)
            : null,
          noticePeriodDays: agreement.noticePeriodDays,
          specialClauses: agreement.specialClauses,
          templateVars: agreement.templateVars,
          riskTier: agreement.riskTier,
          jurisdictionState: agreement.jurisdictionState,
          governingStatute: agreement.governingStatute,
          landlordSignedAt: agreement.landlordSignedAt?.toISOString() ?? null,
          tenantSignedAt: agreement.tenantSignedAt?.toISOString() ?? null,
          listing: {
            ...agreement.listing,
            price: Number(agreement.listing.price),
          },
          landlord: agreement.landlord,
          tenant: agreement.tenant,
          agent: agreement.agent,
          signatures: agreement.signatures.map((signature) => ({
            id: signature.id,
            role: signature.role,
            signedAt: signature.signedAt.toISOString(),
            consentText: signature.consentText,
            checksum: signature.checksum,
            signer: signature.signer,
          })),
          transactions: agreement.transactions.map((transaction) => ({
            id: transaction.id,
            type: transaction.type,
            status: transaction.status,
            amount: Number(transaction.amount),
            createdAt: transaction.createdAt.toISOString(),
          })),
        }}
      />
    </DashboardShell>
  );
}
