import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { rentalPayments } from '../_rental/payments';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';

import LandlordRentsClient from './LandlordRentsClient';

export default async function LandlordRentsPage() {
  const user = await getCurrentUserWithProfile();

  if (!user || user.role !== 'landlord') {
    redirect('/dashboard');
  }

  const payments = await rentalPayments(user.id);
  return (
    <ErrorBoundary>
      <LandlordRentsClient payments={payments} />
    </ErrorBoundary>
  );
}
