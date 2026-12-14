import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import LandlordAgreementsClient from './LandlordAgreementsClient';

export type View = 'agreements' | 'leases' | 'negotiation' | 'review';

async function records(landlordId: string, view: View) {
  const rows = await prisma.agreement.findMany({
    where: {
      landlordId,
      ...(view === 'leases' || view === 'negotiation'
        ? { listing: { listingType: 'commercial' } }
        : {}),
      ...(view === 'review' ? { status: { in: ['pending_landlord', 'tenant_signed'] } } : {}),
    },
    orderBy: { updatedAt: 'desc' },
    select: {
      id: true,
      status: true,
      type: true,
      rentAmount: true,
      rentPeriod: true,
      cautionDeposit: true,
      serviceCharge: true,
      noticePeriodDays: true,
      startDate: true,
      endDate: true,
      createdAt: true,
      updatedAt: true,
      tenantSignedAt: true,
      landlordSignedAt: true,
      specialClauses: true,
      listing: { select: { id: true, title: true, area: true, state: true, listingType: true } },
      tenant: { select: { id: true, fullName: true, email: true } },
      stampDuty: { select: { status: true } },
    },
  });
  const now = Date.now();
  return rows.map((a) => ({
    ...a,
    rentAmount: a.rentAmount == null ? null : Number(a.rentAmount),
    cautionDeposit: a.cautionDeposit == null ? null : Number(a.cautionDeposit),
    serviceCharge: a.serviceCharge == null ? null : Number(a.serviceCharge),
    startDate: a.startDate?.toISOString(),
    endDate: a.endDate?.toISOString(),
    landlordSignedAt: a.landlordSignedAt?.toISOString(),
    tenantSignedAt: a.tenantSignedAt?.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
    createdAt: a.createdAt.toISOString(),
    expiring:
      a.status === 'fully_signed' &&
      !!a.endDate &&
      a.endDate.getTime() >= now &&
      a.endDate.getTime() <= now + 30 * 86400000,
  }));
}

export type AgreementRow = Awaited<ReturnType<typeof records>>[number];

export default async function AgreementPage({ view }: { view: View }) {
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'landlord') redirect(getRoleRedirectPath(user.role));
  const rows = await records(user.id, view);
  return (
    <ErrorBoundary>
      <LandlordAgreementsClient key={view} rows={rows} view={view} />
    </ErrorBoundary>
  );
}
