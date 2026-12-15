import { getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { getShortletWorkspaceData } from '@/lib/shortlet-management';
import { ShortletPageShell } from '@/components/shortlets/ShortletPageShell';
import NewShortletReservationClient from './NewShortletReservationClient';

export const dynamic = 'force-dynamic';

export default async function NewShortletReservationPage() {
  const copyText = await getTranslations();

  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'estate_manager' && user.role !== 'admin') redirect(getRoleRedirectPath(user.role));
  const data = await getShortletWorkspaceData(user.id);
  return <ShortletPageShell title={copyText('operations.addReservation')} description="Create a manager-recorded reservation request against an available shortlet unit. The guest must already have a Propatibox account so the record remains attributable." ><NewShortletReservationClient listings={data.listings} /></ShortletPageShell>;
}

