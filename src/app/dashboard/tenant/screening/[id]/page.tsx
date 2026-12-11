import { redirect, notFound } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import ScreeningDetailClient from '@/components/screening/ScreeningDetailClient';

export const dynamic = 'force-dynamic';

export default async function ScreeningDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUserWithProfile();
  if (!user || user.role !== 'tenant') redirect('/dashboard');
  const { id } = await params;
  const screening = await prisma.screeningCall.findFirst({ where: { id, tenantId: user.id }, include: { listing: { select: { id: true, title: true, address: true, area: true, state: true } }, landlord: { select: { id: true, fullName: true } }, tenant: { select: { id: true, fullName: true } } } });
  if (!screening) notFound();
  return <ScreeningDetailClient screening={{ ...screening, scheduledAt: screening.scheduledAt.toISOString(), createdAt: screening.createdAt.toISOString(), updatedAt: screening.updatedAt.toISOString() }} />;
}
