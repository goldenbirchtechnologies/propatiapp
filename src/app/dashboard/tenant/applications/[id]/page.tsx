import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import TenantRailShell from '@/components/layout/TenantRailShell';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { TENANT_NAVIGATION } from '@/lib/navigation';
import { prisma } from '@/lib/prisma';
import TenantApplicationDetailClient from './TenantApplicationDetailClient';

export default async function TenantApplicationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUserWithProfile();

  if (!user || user.role !== 'tenant') {
    redirect('/dashboard');
  }

  const { id } = await params;

  let application: any = null;
  let dbError = false;

  try {
    application = await prisma.application.findUnique({
      where: { id },
      include: {
        listing: {
          include: {
            images: true,
          },
        },
        landlord: {
          select: {
            id: true,
            fullName: true,
            email: true,
            avatarUrl: true,
          },
        },
      },
    });
  } catch (error) {
    console.error('Error loading tenant application:', error);
    dbError = true;
  }

  if (dbError || !application || application.tenantId !== user.id) {
    redirect('/dashboard/tenant/applications');
  }

  const serialized = {
    id: application.id,
    status: application.status,
    stage: (application as any).stage ?? 'submitted',
    moveInDate: (application as any).moveInDate?.toISOString() ?? null,
    occupants: (application as any).occupants ?? null,
    monthlyBudget: (application as any).monthlyBudget == null ? null : (application as any).monthlyBudget.toString(),
    screeningStatus: (application as any).screeningStatus ?? {},
    guarantorData: (application as any).guarantorData ?? {},
    applicantDocuments: (application as any).applicantDocuments ?? [],
    message: application.message,
    landlordNotes: application.landlordNotes,
    rejectionReason: (application as any).rejectionReason ?? null,
    requestedInfoAt: (application as any).requestedInfoAt?.toISOString() ?? null,
    requestedInfo: (application as any).requestedInfo ?? null,
    requestedInfoDueAt: (application as any).requestedInfoDueAt?.toISOString() ?? null,
    reviewedAt: application.reviewedAt?.toISOString() ?? null,
    createdAt: application.createdAt.toISOString(),
    updatedAt: application.updatedAt.toISOString(),
    listing: {
      id: application.listing.id,
      title: application.listing.title,
      address: application.listing.address,
      area: application.listing.area,
      state: application.listing.state,
      price: Number(application.listing.price),
      pricePeriod: application.listing.pricePeriod,
      listingType: application.listing.listingType,
      description: application.listing.description || '',
      images: application.listing.images.map((img: any) => ({
        id: img.id,
        url: img.url,
        isCover: img.isCover,
      })),
    },
    landlord: {
      id: application.landlord.id,
      fullName: application.landlord.fullName,
      email: application.landlord.email,
      avatarUrl: application.landlord.avatarUrl,
    },
  };

  return (
    <TenantRailShell
      navigation={TENANT_NAVIGATION}
      userRole={user.role}
      userName={user.fullName}
      userAvatar={user.avatarUrl || undefined}
    >
      <ErrorBoundary>
        <TenantApplicationDetailClient application={serialized} />
      </ErrorBoundary>
    </TenantRailShell>
  );
}
