import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import TenantRailShell from '@/components/layout/TenantRailShell';
import { TENANT_NAVIGATION } from '@/lib/navigation';
import { prisma } from '@/lib/prisma';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import TenantAgreementsClient from './TenantAgreementsClient';

export default async function TenantAgreementsPage() {
  const user = await getCurrentUserWithProfile();

  if (!user || user.role !== 'tenant') {
    redirect('/dashboard');
  }

  let agreementsError: string | null = null;
  let agreements: any[] = [];

  try {
    const rows = await prisma.agreement.findMany({
      where: { tenantId: user.id },
      include: {
        listing: {
          select: {
            id: true,
            title: true,
            address: true,
            area: true,
            state: true,
            images: { where: { isCover: true }, take: 1, select: { url: true, isCover: true } },
          },
        },
        landlord: { select: { id: true, fullName: true, email: true, avatarUrl: true } },
        agent: { select: { id: true, fullName: true, email: true } },
        signatures: { select: { id: true, role: true, signedAt: true } },
        rentSchedule: { select: { id: true, dueDate: true, amount: true, status: true } },
        stampDuty: { select: { id: true, amount: true, status: true, certificateNumber: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    agreements = rows.map((a) => ({
      id: a.id,
      type: a.type,
      status: a.status,
      startDate: a.startDate?.toISOString() ?? null,
      endDate: a.endDate?.toISOString() ?? null,
      rentAmount: a.rentAmount ? Number(a.rentAmount) : 0,
      cautionDeposit: a.cautionDeposit ? Number(a.cautionDeposit) : 0,
      serviceCharge: a.serviceCharge ? Number(a.serviceCharge) : 0,
      rentPeriod: a.rentPeriod,
      createdAt: a.createdAt.toISOString(),
      landlordSignedAt: a.landlordSignedAt?.toISOString() ?? null,
      tenantSignedAt: a.tenantSignedAt?.toISOString() ?? null,
      pdfUrl: a.status==='fully_signed'?'/api/agreements/'+a.id+'/pdf':null,
      listing: a.listing
        ? {
            id: a.listing.id,
            title: a.listing.title,
            address: a.listing.address,
            area: a.listing.area,
            state: a.listing.state,
            images: (a.listing.images ?? []).map((img) => ({ url: img.url, isCover: img.isCover })),
          }
        : null,
      landlord: a.landlord ? { id: a.landlord.id, fullName: a.landlord.fullName, email: a.landlord.email, avatarUrl: a.landlord.avatarUrl } : null,
      agent: a.agent ? { id: a.agent.id, fullName: a.agent.fullName } : null,
      signatures: (a.signatures ?? []).map((s) => ({ id: s.id, role: s.role, signedAt: s.signedAt.toISOString() })),
      rentSchedule: (a.rentSchedule ?? []).map((r) => ({ id: r.id, dueDate: r.dueDate, amount: Number(r.amount), status: r.status })),
      stampDuty: a.stampDuty ? { amount: Number(a.stampDuty.amount), status: a.stampDuty.status, certificateNumber: a.stampDuty.certificateNumber } : null,
    }));
  } catch (e) {
    console.error('[tenant/agreements] load failed', e);
    agreementsError = 'Failed to load agreements';
  }

  if (agreementsError) {
    return (
      <TenantRailShell
        navigation={TENANT_NAVIGATION}
        userRole={user.role}
        userName={user.fullName}
        userAvatar={user.avatarUrl || undefined}
        hideOnboardingOverlay
      >
        <ErrorBoundary>
          <TenantAgreementsClient agreements={[]} loadError="Please try again in a moment." />
        </ErrorBoundary>
      </TenantRailShell>
    );
  }

  return (
    <TenantRailShell
      navigation={TENANT_NAVIGATION}
      userRole={user.role}
      userName={user.fullName}
      userAvatar={user.avatarUrl || undefined}
      hideOnboardingOverlay
    >
      <ErrorBoundary>
        <TenantAgreementsClient agreements={agreements} />
      </ErrorBoundary>
    </TenantRailShell>
  );
}
