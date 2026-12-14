import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import Forecast from './Forecast';

export const metadata = { title: 'Financial forecasting – Landlord' };
export default async function LandlordFinancialForecastingPage() {
  const user = await getCurrentUserWithProfile();
  if (!user || user.role !== 'landlord') redirect('/dashboard');
  return (
    <ErrorBoundary>
      <Forecast />
    </ErrorBoundary>
  );
}
