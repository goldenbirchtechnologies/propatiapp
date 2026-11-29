import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { AGENT_NAVIGATION } from '@/lib/navigation';
import AgentAnalyticsClient from './AgentAnalyticsClient';
import { getAgentPermissionListingIds } from '@/lib/agent-access';

export const dynamic = 'force-dynamic';

export default async function AgentAnalyticsPage() {
  const user = await getCurrentUserWithProfile();
  if (!user || user.role !== 'agent') redirect('/dashboard');
  const [marketingListingIds, leadListingIds, viewingListingIds] = await Promise.all([
    getAgentPermissionListingIds(user.id, 'view_listings', 'create_marketing_listing', 'edit_marketing_content', 'publish_listing', 'publish_listings'),
    getAgentPermissionListingIds(user.id, 'view_leads', 'manage_leads'),
    getAgentPermissionListingIds(user.id, 'view_viewings', 'schedule_viewings'),
  ]);
  const [listings, leads, viewings, agreements] = await Promise.all([
    prisma.marketingListing.findMany({ where: { agentId: user.id, sourceListingId: { in: marketingListingIds } }, select: { id: true, title: true, status: true, approvalStatus: true, updatedAt: true }, orderBy: { updatedAt: 'desc' }, take: 100 }),
    prisma.agentLead.findMany({ where: { agentId: user.id, listingId: { in: leadListingIds } }, select: { id: true, stage: true, source: true, createdAt: true }, orderBy: { createdAt: 'desc' }, take: 500 }),
    prisma.agentViewing.findMany({ where: { agentId: user.id, listingId: { in: viewingListingIds } }, select: { id: true, status: true, startAt: true }, orderBy: { startAt: 'desc' }, take: 500 }),
    prisma.agreement.count({ where: { agentId: user.id } }),
  ]);
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
  const leadsThisMonth = leads.filter((lead) => lead.createdAt >= monthStart).length;
  const completedViewings = viewings.filter((viewing) => viewing.status === 'completed').length;
  return <DashboardShell navigation={AGENT_NAVIGATION} userRole={user.role} userName={user.fullName} userAvatar={user.avatarUrl || undefined}><ErrorBoundary><AgentAnalyticsClient data={{ listings: listings.map((listing) => ({ ...listing, updatedAt: listing.updatedAt.toISOString() })), leads: leads.map((lead) => ({ ...lead, createdAt: lead.createdAt.toISOString() })), viewings: viewings.map((viewing) => ({ ...viewing, startAt: viewing.startAt.toISOString() })), agreements, leadsThisMonth, completedViewings }} /></ErrorBoundary></DashboardShell>;
}
