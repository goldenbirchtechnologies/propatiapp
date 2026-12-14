import { getCurrentUserWithProfile } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { LANDLORD_NAVIGATION } from '@/lib/navigation';
import { prisma } from '@/lib/prisma';
import TenantProfileClient from './TenantProfileClient';

export const metadata = {
  title: 'Tenant Profile – Landlord',
  description: 'Tenant overview, agreements, payments, maintenance, and KYC.',
};

interface TenantAgreement {
  id: string;
  status: string;
  startDate: Date | null;
  endDate: Date | null;
  rentPeriod: string | null;
  rentAmount: number | null;
  cautionDeposit: number | null;
  serviceCharge: number | null;
  listing: { id: string; title: string; area: string; state: string } | null;
}

export default async function LandlordTenantProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUserWithProfile();
  if (!user || user.role !== 'landlord') redirect('/dashboard');

  const { id: tenantId } = await params;

  const tenant = await prisma.user.findUnique({
    where: { id: tenantId },
    select: {
      id: true,
      fullName: true,
      email: true,
      phone: true,
      avatarUrl: true,
      idVerified: true,
      ninVerified: true,
      phoneVerified: true,
      employmentStatus: true,
      employmentType: true,
      employerName: true,
      jobTitle: true,
      yearlyIncome: true,
      incomeVerified: true,
      profileBio: true,
      guarantorName: true,
      guarantorPhone: true,
      guarantorRelationship: true,
      userKyc: {
        select: { id: true, status: true, level: true, dojahRef: true, verifiedAt: true },
      },
      tenantAgreements: {
        where: { landlordId: user.id },
        select: {
          id: true,
          status: true,
          startDate: true,
          endDate: true,
          rentPeriod: true,
          rentAmount: true,
          cautionDeposit: true,
          serviceCharge: true,
          listing: { select: { id: true, title: true, area: true, state: true } },
        },
        orderBy: { createdAt: 'desc' },
      },
      raisedTickets: {
        where: { listing: { ownerId: user.id } },
        select: {
          id: true,
          title: true,
          status: true,
          priority: true,
          category: true,
          createdAt: true,
          resolutionNote: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 20,
      },
    },
  });

  if (!tenant) redirect('/dashboard/landlord');

  const { userKyc, tenantAgreements, raisedTickets, ...profile } = tenant;
  const agreements: TenantAgreement[] = tenantAgreements.map((agr) => ({
    ...agr,
    rentAmount: agr.rentAmount ? Number(agr.rentAmount) : null,
    cautionDeposit: agr.cautionDeposit ? Number(agr.cautionDeposit) : null,
    serviceCharge: agr.serviceCharge ? Number(agr.serviceCharge) : null,
  }));

  const [units, rawInvoices, balance] = await Promise.all([
    prisma.unit.findMany({
      where: { currentTenantId: tenantId, listing: { ownerId: user.id } },
      select: {
        id: true,
        buildingName: true,
        unitNumber: true,
        leaseStartDate: true,
        leaseEndDate: true,
      },
    }),
    prisma.invoice.findMany({
      where: { landlordId: user.id, tenantId },
      select: {
        id: true,
        invoiceNumber: true,
        amount: true,
        type: true,
        status: true,
        dueDate: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    }),
    prisma.invoice.aggregate({
      where: { landlordId: user.id, tenantId, status: { in: ['sent', 'overdue'] } },
      _sum: { amount: true },
    }),
  ]);

  const invoices = rawInvoices.map((inv) => ({
    ...inv,
    amount: Number(inv.amount),
  }));

  if (!agreements.length && !units.length) {
    redirect('/dashboard/landlord');
  }

  const outstanding = Number(balance._sum.amount ?? 0);

  return (
    <DashboardShell
      navigation={LANDLORD_NAVIGATION}
      userRole={user.role}
      userName={user.fullName}
      userAvatar={user.avatarUrl || undefined}
    >
      <ErrorBoundary>
        <TenantProfileClient
          key={tenantId}
          tenant={{
            ...profile,
            yearlyIncome: tenant.yearlyIncome ? String(tenant.yearlyIncome) : null,
          }}
          agreements={agreements}
          invoices={invoices}
          outstanding={outstanding}
          kyc={userKyc}
          units={units}
          tickets={raisedTickets}
        />
      </ErrorBoundary>
    </DashboardShell>
  );
}
