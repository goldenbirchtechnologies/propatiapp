import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { prisma } from '@/lib/prisma';
import LandlordMaintenanceClient from './LandlordMaintenanceClient';

export const metadata = { title: 'Maintenance requests' };

export default async function LandlordMaintenancePage() {
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'landlord') redirect(getRoleRedirectPath(user.role));
  const properties = await prisma.listing.findMany({
    where: { ownerId: user.id },
    select: { id: true, title: true, area: true },
    orderBy: { title: 'asc' },
  });
  return (
    <ErrorBoundary>
      <LandlordMaintenanceClient properties={properties} />
    </ErrorBoundary>
  );
}
