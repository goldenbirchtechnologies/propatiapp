import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { AGENT_NAVIGATION } from '@/lib/navigation';
import AgentAnalyticsClient from './AgentAnalyticsClient';
import {
  getAgentPermissionListingIds,
  getAgentPropertyPermissionListingIds,
} from '@/lib/agent-access';

export const dynamic = 'force-dynamic';

export default async function AgentAnalyticsPage() {
  const user = await getCurrentUserWithProfile();
  if (!user || user.role !== 'agent') redirect('/dashboard');
  const [
    marketingListingIds,
    propertyMarketingListingIds,
    leadListingIds,
    propertyLeadListingIds,
    viewingListingIds,
    propertyViewingListingIds,
  ] = await Promise.all([
    getAgentPermissionListingIds(user.id, 'view_analytics'),
    getAgentPropertyPermissionListingIds(user.id, 'view_analytics'),
    getAgentPermissionListingIds(user.id, 'view_inquiries', 'view_analytics'),
    getAgentPropertyPermissionListingIds(user.id, 'view_inquiries', 'view_analytics'),
    getAgentPermissionListingIds(user.id, 'manage_inspections', 'view_analytics'),
    getAgentPropertyPermissionListingIds(user.id, 'manage_inspections', 'view_analytics'),
  ]);
  const permittedMarketingIds = new Set([
    ...marketingListingIds,
    ...propertyMarketingListingIds,
  ]);
  const permittedLeadIds = new Set([...leadListingIds, ...propertyLeadListingIds]);
  const permittedViewingIds = new Set([
    ...viewingListingIds,
    ...propertyViewingListingIds,
  ]);
  const [listings, leads, viewings, agreements] = await Promise.all([
    prisma.marketingListing.findMany({ where: { agentId: user.id, sourceListingId: { in: [...permittedMarketingIds] } }, select: { id: true, title: true, status: true, approvalStatus: true, updatedAt: true }, orderBy: { updatedAt: 'desc' }, take: 100 }),
    prisma.agentLead.findMany({ where: { agentId: user.id, listingId: { in: [...permittedLeadIds] } }, select: { id: true, stage: true, source: true, createdAt: true }, orderBy: { createdAt: 'desc' }, take: 500 }),
    prisma.agentViewing.findMany({ where: { agentId: user.id, listingId: { in: [...permittedViewingIds] } }, select: { id: true, status: true, startAt: true }, orderBy: { startAt: 'desc' }, take: 500 }),
    prisma.agreement.count({
      where: {
        agentId: user.id,
        listingId: { in: [...permittedMarketingIds] },
      },
    }),
  ]);
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
  const leadsThisMonth = leads.filter((lead) => lead.createdAt >= monthStart).length;
  const completedViewings = viewings.filter((viewing) => viewing.status === 'completed').length;
  return <DashboardShell navigation={AGENT_NAVIGATION} userRole={user.role} userName={user.fullName} userAvatar={user.avatarUrl || undefined}><ErrorBoundary><AgentAnalyticsClient data={{ listings: listings.map((listing) => ({ ...listing, updatedAt: listing.updatedAt.toISOString() })), leads: leads.map((lead) => ({ ...lead, createdAt: lead.createdAt.toISOString() })), viewings: viewings.map((viewing) => ({ ...viewing, startAt: viewing.startAt.toISOString() })), agreements, leadsThisMonth, completedViewings }} /></ErrorBoundary></DashboardShell>;
}
