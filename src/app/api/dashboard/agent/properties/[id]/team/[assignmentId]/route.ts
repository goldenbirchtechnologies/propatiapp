import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { estateListingIds, loadAgentEstate } from '@/lib/agent-workspace';
import { prisma } from '@/lib/prisma';
import { requireFeature } from '@/lib/entitlements';

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; assignmentId: string }> },
) {
  const auth = await withAuth(request, ['agent']);
  if (auth instanceof NextResponse) return auth;
  const { id, assignmentId } = await params;

  const estate = await loadAgentEstate(auth.user.id, id);
  if (!estate) {
    return NextResponse.json({ error: 'This property is not assigned to you' }, { status: 403 });
  }
  if (!estate.permissions.can('manage_team')) {
    return NextResponse.json(
      { error: 'Team management is not delegated in your mandate' },
      { status: 403 },
    );
  }
  const denied = await requireFeature(auth.user.id, 'agent.delegated_team');
  if (denied) return denied;

  const listingIds = estateListingIds(estate);
  const listingAssignment = await prisma.agentAssignment.findFirst({
    where: {
      id: assignmentId,
      listingId: { in: listingIds },
      agentId: { not: auth.user.id },
    },
    select: { id: true, listingId: true, agentId: true },
  });
  const propertyAssignment = !listingAssignment && estate.propertyId
    ? await prisma.agentPropertyAssignment.findFirst({
      where: {
        id: assignmentId,
        propertyId: estate.propertyId,
        agentId: { not: auth.user.id },
      },
      select: { id: true, agentId: true },
    })
    : null;

  const targetAgentId = listingAssignment?.agentId ?? propertyAssignment?.agentId;
  if (!targetAgentId) {
    return NextResponse.json(
      { error: 'Team member not found, or you cannot remove your own access' },
      { status: 404 },
    );
  }

  const revokedAt = new Date();
  await prisma.$transaction([
    prisma.agentAssignment.updateMany({
      where: {
        listingId: { in: listingIds },
        agentId: targetAgentId,
        status: { not: 'revoked' },
      },
      data: { status: 'revoked', revokedAt, revokedBy: auth.user.id },
    }),
    ...(estate.propertyId
      ? [
          prisma.agentPropertyAssignment.updateMany({
            where: {
              propertyId: estate.propertyId,
              agentId: targetAgentId,
              status: { not: 'revoked' },
            },
            data: { status: 'revoked', revokedAt, revokedBy: auth.user.id },
          }),
        ]
      : []),
    prisma.listing.updateMany({
      where: { id: { in: listingIds }, agentId: targetAgentId },
      data: { agentId: null },
    }),
  ]);

  return NextResponse.json({ success: true });
}
