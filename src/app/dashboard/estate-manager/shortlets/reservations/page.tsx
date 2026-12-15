import { getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { getShortletWorkspaceData } from '@/lib/shortlet-management';
import { ShortletPageShell, ShortletPrimaryLink } from '@/components/shortlets/ShortletPageShell';
import { ShortletReservationsClient } from '@/components/shortlets/ShortletOperationalClients';

export const dynamic = 'force-dynamic';

export default async function ShortletReservationsPage() {
  const copyText = await getTranslations();

  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'estate_manager' && user.role !== 'admin') redirect(getRoleRedirectPath(user.role));
  const data = await getShortletWorkspaceData(user.id);
  return <ShortletPageShell title={copyText('navigation.reservations')} description="Review requests, protect inventory, verify payment state and move stays through the controlled reservation lifecycle." actions={<ShortletPrimaryLink href="/dashboard/estate-manager/shortlets/reservations/new">{copyText('operations.addReservation')}</ShortletPrimaryLink>}><ShortletReservationsClient bookings={data.bookings} /></ShortletPageShell>;
}

