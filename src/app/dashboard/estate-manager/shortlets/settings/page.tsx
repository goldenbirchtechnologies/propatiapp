import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { ShortletPageShell } from '@/components/shortlets/ShortletPageShell';
import { ShortletSettingsClient } from '@/components/shortlets/ShortletOperationalClients';

export const dynamic = 'force-dynamic';

export default async function ShortletSettingsPage() {
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'estate_manager' && user.role !== 'admin') redirect(getRoleRedirectPath(user.role));
  return <ShortletPageShell active="settings" title="Shortlet settings" description="See the operational controls that are connected today and the records that still need to be implemented before activation." ><ShortletSettingsClient /></ShortletPageShell>;
}

