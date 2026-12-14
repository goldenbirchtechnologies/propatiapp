import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { rentalPayments } from '../_rental/payments';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';

import { prisma } from '@/lib/prisma';
import LandlordRentClient from './LandlordRentClient';

export default async function LandlordRentPage() {
  const user = await getCurrentUserWithProfile();

  if (!user || user.role !== 'landlord') {
    redirect('/dashboard');
  }

  const [payments, schedules] = await Promise.all([
    rentalPayments(user.id),
    prisma.rentSchedule.findMany({
      where: {
        agreement: { landlordId: user.id },
        status: { in: ['upcoming', 'overdue'] },
      },
      orderBy: { dueDate: 'asc' },
      take: 25,
      select: {
        id: true,
        dueDate: true,
        amount: true,
        status: true,
        agreement: {
          select: {
            tenant: { select: { fullName: true } },
            listing: { select: { title: true } },
          },
        },
      },
    }),
  ]);

  const upcomingRent = schedules.map((s) => ({
    id: s.id,
    property: s.agreement.listing.title,
    tenant: s.agreement.tenant.fullName,
    amount: Number(s.amount),
    dueDate: s.dueDate,
    status: s.status,
  }));

  return (
    <ErrorBoundary>
      <LandlordRentClient payments={payments} upcomingRent={upcomingRent} />
    </ErrorBoundary>
  );
}
