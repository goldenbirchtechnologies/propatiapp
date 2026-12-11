import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { getShortletWorkspaceData } from '@/lib/shortlet-management';
import { ShortletPageShell } from '@/components/shortlets/ShortletPageShell';
import { ShortletCommissionRuleClient, ShortletDepositClient, ShortletFinanceClient } from '@/components/shortlets/ShortletOperationalClients';

export const dynamic = 'force-dynamic';

export default async function ShortletPaymentsPage() {
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'estate_manager' && user.role !== 'admin') redirect(getRoleRedirectPath(user.role));
  const data = await getShortletWorkspaceData(user.id);
  return <ShortletPageShell active="payments" title="Payments & transactions" description="Separate verified cash collection from reservation value, and calculate owner settlements from approved, connected records." ><ShortletFinanceClient transactions={data.transactions} bookings={data.bookings} expenses={data.expenses} deposits={data.deposits} commissionRules={data.commissionRules} settlements={data.settlements} listings={data.listings} /><div className="mt-5 space-y-5"><ShortletCommissionRuleClient listings={data.listings} /><ShortletDepositClient bookings={data.bookings} /></div></ShortletPageShell>;
}

