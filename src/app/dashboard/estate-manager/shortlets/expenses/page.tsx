import { getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { getShortletWorkspaceData } from '@/lib/shortlet-management';
import { ShortletPageShell } from '@/components/shortlets/ShortletPageShell';
import { ShortletExpenseClient } from '@/components/shortlets/ShortletOperationalClients';

export const dynamic = 'force-dynamic';

export default async function ShortletExpensesPage() {
  const copyText = await getTranslations();

  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'estate_manager' && user.role !== 'admin') redirect(getRoleRedirectPath(user.role));
  const data = await getShortletWorkspaceData(user.id);
  return <ShortletPageShell title={copyText('common.expenses')} description="Record, review and reconcile shortlet operating costs before they enter an owner settlement." ><ShortletExpenseClient expenses={data.expenses} listings={data.listings} units={data.units} /></ShortletPageShell>;
}

