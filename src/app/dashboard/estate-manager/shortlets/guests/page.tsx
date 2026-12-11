import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { getShortletWorkspaceData } from '@/lib/shortlet-management';
import { ShortletPageShell } from '@/components/shortlets/ShortletPageShell';
import { ShortletGuestsClient } from '@/components/shortlets/ShortletOperationalClients';

export const dynamic = 'force-dynamic';

export default async function ShortletGuestsPage() {
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'estate_manager' && user.role !== 'admin') redirect(getRoleRedirectPath(user.role));
  const data = await getShortletWorkspaceData(user.id);
  return <ShortletPageShell active="guests" title="Guests" description="Keep shortlet guests separate from long-term tenants, with reservation history and payment context in one place." ><ShortletGuestsClient bookings={data.bookings} /></ShortletPageShell>;
}

