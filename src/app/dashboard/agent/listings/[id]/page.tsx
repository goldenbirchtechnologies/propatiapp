import { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { getCachedAgentEstate } from '@/lib/agent-workspace';

export const metadata: Metadata = {
  title: 'Property workspace | PROPATI',
  description: 'Manage an assigned property, its mandate, media, pricing, inquiries and marketplace activity.',
};

export const dynamic = 'force-dynamic';

export default async function AgentListingWorkspaceRoute({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'agent') redirect(getRoleRedirectPath(user.role));

  const { id } = await params;
  const estate = await getCachedAgentEstate(user.id, id);

  if (!estate) {
    redirect('/dashboard/agent/listings');
  }

  redirect(`/dashboard/agent/properties/${estate.id}/overview`);
}
