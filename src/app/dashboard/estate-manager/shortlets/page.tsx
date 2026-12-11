import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { getShortletWorkspaceData } from '@/lib/shortlet-management';
import { ShortletPageShell, ShortletPrimaryLink, ShortletSecondaryLink } from '@/components/shortlets/ShortletPageShell';
import ShortletsOverviewClient from './ShortletsOverviewClient';

export const dynamic = 'force-dynamic';

export default async function ShortletsOverviewPage() {
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'estate_manager' && user.role !== 'admin') redirect(getRoleRedirectPath(user.role));

  const data = await getShortletWorkspaceData(user.id);

  return (
    <ShortletPageShell
      active="overview"
      title="Shortlet management"
      description="Run the accommodation operation from inventory and pricing through arrivals, turnovers, guest service and settlement."
      actions={
        <>
          <ShortletSecondaryLink href="/dashboard/estate-manager/shortlets/reports">Export report</ShortletSecondaryLink>
          <ShortletPrimaryLink href="/dashboard/estate-manager/shortlets/reservations/new">Add reservation</ShortletPrimaryLink>
        </>
      }
    >
      <ShortletsOverviewClient data={data} />
    </ShortletPageShell>
  );
}

