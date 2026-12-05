import { redirect } from 'next/navigation';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { AGENT_NAVIGATION } from '@/lib/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import {
  getAgentPropertyPermissionListingIds,
  hasAgentPermission,
} from '@/lib/agent-access';
import AgentAgreementNewClient from './AgentAgreementNewClient';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'New agreement | PropatiBox',
  description: 'Create, upload and route an agreement from your agent workspace.',
};

type SearchParams = {
  edit?: string;
  renewFrom?: string;
};

export default async function AgentAgreementNewPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'agent') redirect(getRoleRedirectPath(user.role));

  const params = await searchParams;
  const now = new Date();
  const assignments = await prisma.agentAssignment.findMany({
    where: {
      agentId: user.id,
      status: 'active',
      OR: [{ effectiveFrom: null }, { effectiveFrom: { lte: now } }],
      AND: [{ OR: [{ effectiveUntil: null }, { effectiveUntil: { gt: now } }] }],
    },
    select: {
      listingId: true,
      permissions: true,
    },
  });

  const assignedListingIds = assignments
    .filter((assignment) =>
      hasAgentPermission(
        assignment.permissions,
        'generate_agreements',
        'upload_agreements',
        'manage_tenancy'
      )
    )
    .map((assignment) => assignment.listingId);
  const [propertyGenerateIds, propertyUploadIds] = await Promise.all([
    getAgentPropertyPermissionListingIds(
      user.id,
      'generate_agreements',
      'manage_tenancy'
    ),
    getAgentPropertyPermissionListingIds(
      user.id,
      'upload_agreements',
      'generate_agreements',
      'manage_tenancy'
    ),
  ]);
  const accessibleListingIds = [
    ...new Set([
      ...assignedListingIds,
      ...propertyGenerateIds,
      ...propertyUploadIds,
    ]),
  ];

  const listings = await prisma.listing.findMany({
    where: {
      OR: [
        { agentId: user.id },
        { id: { in: accessibleListingIds } },
      ],
    },
    select: {
      id: true,
      title: true,
      address: true,
      area: true,
      state: true,
      listingType: true,
      price: true,
      pricePeriod: true,
      cautionDeposit: true,
      serviceCharge: true,
      agreementFee: true,
      agencyFee: true,
      agentId: true,
      owner: {
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
        },
      },
      images: {
        where: { isCover: true },
        take: 1,
        select: { url: true },
      },
      bookings: {
        where: { status: { in: ['pending', 'confirmed'] } },
        orderBy: { checkIn: 'asc' },
        take: 8,
        select: {
          id: true,
          guestId: true,
          guestName: true,
          guestEmail: true,
          checkIn: true,
          checkOut: true,
          nights: true,
          totalPrice: true,
          paymentStatus: true,
          guest: {
            select: {
              id: true,
              fullName: true,
              email: true,
              phone: true,
            },
          },
        },
      },
    },
    orderBy: { updatedAt: 'desc' },
    take: 100,
  });

  const listingIds = listings.map((listing) => listing.id);
  const clients = await prisma.user.findMany({
    where: {
      role: 'tenant',
      OR: [
        {
          tenantAgreements: {
            some: { agentId: user.id },
          },
        },
        {
          guestBookings: {
            some: { listingId: { in: listingIds } },
          },
        },
      ],
    },
    select: {
      id: true,
      fullName: true,
      email: true,
      phone: true,
    },
    orderBy: { fullName: 'asc' },
    take: 100,
  });

  const initialId = params.edit ?? params.renewFrom;
  const initialAgreement = initialId
    ? await prisma.agreement.findFirst({
        where: {
          id: initialId,
          OR: [
            { agentId: user.id },
            {
              listing: {
                assignments: {
                  some: { agentId: user.id, status: 'active' },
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
            },
          },
          landlord: { select: { id: true, fullName: true, email: true } },
          tenant: { select: { id: true, fullName: true, email: true } },
        },
      })
    : null;

  return (
    <DashboardShell
      navigation={AGENT_NAVIGATION}
      userRole={user.role}
      userName={user.fullName || 'Agent'}
      userAvatar={user.avatarUrl || undefined}
    >
      <AgentAgreementNewClient
        properties={listings.map((listing) => {
          const assignment = assignments.find(
            (candidate) => candidate.listingId === listing.id
          );
          const direct = listing.agentId === user.id;
          return {
            id: listing.id,
            title: listing.title,
            address: listing.address,
            area: listing.area,
            state: listing.state,
            listingType: listing.listingType,
            price: Number(listing.price),
            pricePeriod: listing.pricePeriod,
            cautionDeposit: listing.cautionDeposit
              ? Number(listing.cautionDeposit)
              : null,
            serviceCharge: listing.serviceCharge
              ? Number(listing.serviceCharge)
              : null,
            agencyFee: listing.agencyFee ? Number(listing.agencyFee) : null,
            coverImage: listing.images[0]?.url ?? null,
            owner: listing.owner,
            canGenerate:
              direct ||
              propertyGenerateIds.includes(listing.id) ||
              hasAgentPermission(
                assignment?.permissions,
                'generate_agreements',
                'manage_tenancy'
              ),
            canUpload:
              direct ||
              propertyUploadIds.includes(listing.id) ||
              hasAgentPermission(
                assignment?.permissions,
                'upload_agreements',
                'generate_agreements',
                'manage_tenancy'
              ),
            bookings: listing.bookings.map((booking) => ({
              id: booking.id,
              guestId: booking.guestId,
              guestName: booking.guestName || booking.guest.fullName,
              guestEmail: booking.guestEmail || booking.guest.email,
              guestPhone: booking.guest.phone,
              checkIn: booking.checkIn,
              checkOut: booking.checkOut,
              nights: booking.nights,
              total: Number(booking.totalPrice),
              paymentStatus: booking.paymentStatus,
            })),
          };
        })}
        clients={clients}
        initialAgreement={
          initialAgreement
            ? {
                id: initialAgreement.id,
                type: initialAgreement.type,
                status: initialAgreement.status,
                listingId: initialAgreement.listingId,
                tenantId: initialAgreement.tenantId,
                templateVars: initialAgreement.templateVars,
                startDate: initialAgreement.startDate?.toISOString() ?? null,
                endDate: initialAgreement.endDate?.toISOString() ?? null,
                rentAmount: initialAgreement.rentAmount
                  ? Number(initialAgreement.rentAmount)
                  : 0,
                rentPeriod: initialAgreement.rentPeriod,
                cautionDeposit: initialAgreement.cautionDeposit
                  ? Number(initialAgreement.cautionDeposit)
                  : null,
                serviceCharge: initialAgreement.serviceCharge
                  ? Number(initialAgreement.serviceCharge)
                  : null,
                noticePeriodDays: initialAgreement.noticePeriodDays,
                specialClauses: initialAgreement.specialClauses,
                listing: initialAgreement.listing,
                landlord: initialAgreement.landlord,
                tenant: initialAgreement.tenant,
              }
            : null
        }
        mode={params.edit ? 'edit' : params.renewFrom ? 'renew' : 'create'}
      />
    </DashboardShell>
  );
}
