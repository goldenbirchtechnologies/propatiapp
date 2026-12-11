import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { getShortletWorkspaceData } from '@/lib/shortlet-management';
import { ShortletPageShell } from '@/components/shortlets/ShortletPageShell';
import { ShortletFinanceClient } from '@/components/shortlets/ShortletOperationalClients';

export const dynamic = 'force-dynamic';

export default async function ShortletPaymentsPage() {
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'estate_manager' && user.role !== 'admin') redirect(getRoleRedirectPath(user.role));
  const data = await getShortletWorkspaceData(user.id);
  return <ShortletPageShell active="payments" title="Payments & transactions" description="Separate verified cash collection from reservation value, and keep payment state independent from the stay lifecycle." ><ShortletFinanceClient transactions={data.transactions} bookings={data.bookings} /></ShortletPageShell>;
}

