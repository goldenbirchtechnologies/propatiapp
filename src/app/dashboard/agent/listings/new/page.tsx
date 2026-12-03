import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { AGENT_NAVIGATION } from '@/lib/navigation';
import AgentMarketingListingForm from './AgentMarketingListingForm';

export default async function NewAgentListingPage({
  searchParams,
}: {
  searchParams: Promise<{ sourceListingId?: string }>;
}) {
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'agent') redirect(getRoleRedirectPath(user.role));

  const assignments = await prisma.agentAssignment.findMany({
    where: {
      agentId: user.id,
      status: 'active',
      OR: [{ effectiveFrom: null }, { effectiveFrom: { lte: new Date() } }],
      AND: [{ OR: [{ effectiveUntil: null }, { effectiveUntil: { gt: new Date() } }] }],
    },
    include: { listing: { include: { units: true } } },
    orderBy: { createdAt: 'desc' },
  });

  const properties = assignments
    .filter((assignment) => Array.isArray(assignment.permissions) && assignment.permissions.includes('create_marketing_listing'))
    .map((assignment) => {
      const unitIds = Array.isArray(assignment.unitIds) ? assignment.unitIds.filter((id): id is string => typeof id === 'string') : [];
      const units = assignment.scope === 'all' ? assignment.listing.units : assignment.listing.units.filter((unit) => unitIds.includes(unit.id));
      return {
        id: assignment.listing.id,
        title: assignment.listing.title,
        address: assignment.listing.address,
        price: Number(assignment.listing.price),
        pricePeriod: assignment.listing.pricePeriod,
        units: units.map((unit) => ({ id: unit.id, label: `${unit.buildingName ? `${unit.buildingName} · ` : ''}${unit.unitNumber}`, rent: Number(unit.rent), occupancy: unit.occupancy, status: unit.status })),
      };
    });

  const { sourceListingId } = await searchParams;

  return <DashboardShell navigation={AGENT_NAVIGATION} userRole={user.role} userName={user.fullName} userAvatar={user.avatarUrl || undefined}><main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-6 lg:px-8"><div><p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">Marketing</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900 dark:text-white">Create listing</h1><p className="mt-2 max-w-2xl text-sm text-zinc-600 dark:text-zinc-400">Turn an assigned landlord property into a public marketing record using only the permissions and source details granted to you.</p></div><AgentMarketingListingForm properties={properties} initialSourceListingId={sourceListingId} /></main></DashboardShell>;
}
