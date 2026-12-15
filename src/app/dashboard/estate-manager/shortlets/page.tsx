import { getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { getShortletWorkspaceData } from '@/lib/shortlet-management';
import { ShortletPageShell, ShortletPrimaryLink, ShortletSecondaryLink } from '@/components/shortlets/ShortletPageShell';
import ShortletsOverviewClient from './ShortletsOverviewClient';

export const dynamic = 'force-dynamic';

export default async function ShortletsOverviewPage() {
  const copyText = await getTranslations();

  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'estate_manager' && user.role !== 'admin') redirect(getRoleRedirectPath(user.role));

  const data = await getShortletWorkspaceData(user.id);

  return (
    <ShortletPageShell
      title={copyText('navigation.shortletManagement')}
      description="Run the accommodation operation from inventory and pricing through arrivals, turnovers, guest service and settlement."
      actions={
        <>
          <ShortletSecondaryLink href="/dashboard/estate-manager/shortlets/reports">{copyText('workflow.exportReport')}</ShortletSecondaryLink>
          <ShortletPrimaryLink href="/dashboard/estate-manager/shortlets/reservations/new">{copyText('operations.addReservation')}</ShortletPrimaryLink>
        </>
      }
    >
      <ShortletsOverviewClient data={data} />
    </ShortletPageShell>
  );
}

