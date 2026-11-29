import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { hasAgentPermission } from '@/lib/agent-access';

export async function GET(request: NextRequest) {
  const authResult = await withAuth(request, ['agent']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;
  const now = new Date();
  const assignments = await prisma.agentAssignment.findMany({
    where: { agentId: user.id, status: 'active', OR: [{ effectiveFrom: null }, { effectiveFrom: { lte: now } }], AND: [{ OR: [{ effectiveUntil: null }, { effectiveUntil: { gt: now } }] }] },
    select: { listingId: true, permissions: true },
  });
  const permittedListingIds = assignments.filter((assignment) => hasAgentPermission(assignment.permissions, 'view_property_documents', 'download_permitted_documents')).map((assignment) => assignment.listingId);
  const documents = await prisma.document.findMany({
    where: { OR: [{ uploadedById: user.id }, { listingId: { in: permittedListingIds } }] },
    select: { id: true, listingId: true, type: true, version: true, name: true, url: true, mimeType: true, createdAt: true, listing: { select: { id: true, title: true, address: true } } },
    orderBy: { createdAt: 'desc' },
    take: 200,
  });
  return NextResponse.json({ success: true, documents });
}
