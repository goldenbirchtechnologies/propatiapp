import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { getAgentPermissionListingIds } from '@/lib/agent-access';

export async function GET(request: NextRequest) {
  const authResult = await withAuth(request, ['agent']);
  if (authResult instanceof NextResponse) return authResult;
  const q = request.nextUrl.searchParams.get('q')?.trim();
  if (!q || q.length < 2) return NextResponse.json({ success: true, data: [] });

  const listingIds = await getAgentPermissionListingIds(userId(authResult), 'view_listings', 'view_leads', 'manage_leads', 'view_viewings', 'schedule_viewings');
  const [listings, leads, agreements] = await Promise.all([
    prisma.listing.findMany({ where: { id: { in: listingIds }, OR: [{ title: { contains: q, mode: 'insensitive' } }, { address: { contains: q, mode: 'insensitive' } }] }, select: { id: true, title: true, address: true }, take: 8 }),
    prisma.agentLead.findMany({ where: { agentId: userId(authResult), listingId: { in: listingIds }, OR: [{ name: { contains: q, mode: 'insensitive' } }, { email: { contains: q, mode: 'insensitive' } }] }, select: { id: true, name: true, listing: { select: { title: true } } }, take: 8 }),
    prisma.agreement.findMany({ where: { agentId: userId(authResult), OR: [{ id: { contains: q, mode: 'insensitive' } }, { listing: { title: { contains: q, mode: 'insensitive' } } }] }, select: { id: true, listing: { select: { title: true } } }, take: 8 }),
  ]);
  return NextResponse.json({ success: true, data: [
    ...listings.map((item) => ({ type: 'property', id: item.id, label: item.title, detail: item.address, href: `/dashboard/agent/properties/${item.id}` })),
    ...leads.map((item) => ({ type: 'lead', id: item.id, label: item.name, detail: item.listing?.title ?? 'Lead', href: '/dashboard/agent/leads' })),
    ...agreements.map((item) => ({ type: 'agreement', id: item.id, label: item.id, detail: item.listing.title, href: `/dashboard/agent/agreements/${item.id}` })),
  ] });
}

function userId(authResult: { user: { id: string } }) {
  return authResult.user.id;
}
