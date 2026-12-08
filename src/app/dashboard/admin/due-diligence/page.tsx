import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { ADMIN_NAVIGATION } from '@/lib/navigation';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { DueDiligenceQueue } from './queue';

export default async function DueDiligencePage() {
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'admin') redirect(getRoleRedirectPath(user.role));
  const requests = await prisma.dueDiligenceRequest.findMany({ orderBy: { createdAt: 'desc' }, take: 100 });
  const listingIds = Array.from(new Set(requests.map(request => request.listingId)));
  const requesterIds = Array.from(new Set(requests.map(request => request.requesterId)));
  const [listings, users] = await Promise.all([
    prisma.listing.findMany({ where: { id: { in: listingIds } }, select: { id: true, title: true } }),
    prisma.user.findMany({ where: { id: { in: requesterIds } }, select: { id: true, fullName: true } }),
  ]);
  const listingNames = Object.fromEntries(listings.map(listing => [listing.id, listing.title]));
  const requesterNames = Object.fromEntries(users.map(requester => [requester.id, requester.fullName]));
  const data = requests.map(request => ({ id: request.id, listingId: request.listingId, listingName: listingNames[request.listingId] || request.listingId, requesterName: requesterNames[request.requesterId] || 'Unknown requester', service: request.service, status: request.status, quoteAmount: request.quoteAmount == null ? null : Number(request.quoteAmount), estimatedDays: request.estimatedDays, requiredDocuments: Array.isArray(request.requiredDocuments) ? request.requiredDocuments.filter((value): value is string => typeof value === 'string') : [], responseNote: request.responseNote, createdAt: request.createdAt.toISOString() }));
  return <DashboardShell navigation={ADMIN_NAVIGATION} userRole="admin" userName={user.fullName || 'Admin'} userAvatar={user.avatarUrl || undefined}><DueDiligenceQueue initial={data}/></DashboardShell>;
}
