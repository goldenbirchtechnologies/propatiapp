import { attachments } from '../attachments';
import { redirect } from 'next/navigation';
import DashboardShell from '@/components/layout/DashboardShell';
import { LANDLORD_NAVIGATION } from '@/lib/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import LandlordApplicationDetailClient from './LandlordApplicationDetailClient';

export default async function LandlordApplicationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUserWithProfile();

  if (!user || user.role !== 'landlord') {
    redirect('/dashboard');
  }

  const { id } = await params;

  let application;
  let dbError = false;

  try {
    application = await prisma.application.findUnique({
      where: { id },
      include: {
        listing: {
          select: {
            id: true,
            title: true,
            propertyId: true,
            address: true,
            area: true,
            state: true,
            price: true,
            pricePeriod: true,
            propertyType: true,
            listingType: true,
            images: { where: { isCover: true }, take: 5, select: { url: true } },
            amenities: true,
          },
        },
        tenant: {
          select: {
            id: true,
            fullName: true,
            email: true,
            phone: true,
            avatarUrl: true,
            employmentStatus: true,
            employerName: true,
            jobTitle: true,
            yearlyIncome: true,
            profileBio: true,
            idVerified: true,
            ninVerified: true,
            createdAt: true,
          },
        },
      },
    });
  } catch (error) {
    console.error('Error loading landlord application:', error);
    dbError = true;
  }

  // redirect() must be called outside any try/catch block — it signals by
  // throwing NEXT_REDIRECT; a catch swallows it and produces an opaque
  // Server Components render error in production (see AGENTS.md).
  if (dbError || !application || application.landlordId !== user.id) {
    redirect('/dashboard/landlord/applications');
  }

  const serialized = {
    ...application,
    stage: application.stage ?? undefined,
    moveInDate: application.moveInDate?.toISOString() ?? null,
    occupants: application.occupants ?? null,
    monthlyBudget: application.monthlyBudget == null ? null : application.monthlyBudget.toString(),
    requestedInfoAt: application.requestedInfoAt?.toISOString() ?? null,
    requestedInfo: application.requestedInfo ?? null,
    requestedInfoDueAt: application.requestedInfoDueAt?.toISOString() ?? null,
    reviewedAt: application.reviewedAt?.toISOString() ?? null,
    createdAt: application.createdAt.toISOString(),
    listing: {
      ...application.listing,
      amenities: Array.isArray(application.listing.amenities)
        ? application.listing.amenities.filter((value): value is string => typeof value === 'string')
        : [],
      price: application.listing.price.toString(),
    },
    tenant: {
      ...application.tenant,
      yearlyIncome: application.tenant.yearlyIncome
        ? application.tenant.yearlyIncome.toString()
        : null,
      createdAt: application.tenant.createdAt.toISOString(),
    },
    ...attachments(application),
  };

  return (
    <DashboardShell
      navigation={LANDLORD_NAVIGATION}
      userRole={user.role}
      userName={user.fullName}
      userAvatar={user.avatarUrl || undefined}
    >
      <LandlordApplicationDetailClient key={id} application={serialized} />
    </DashboardShell>
  );
}
