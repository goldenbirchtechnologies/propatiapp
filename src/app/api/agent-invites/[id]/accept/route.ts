import { quotaError } from '@/lib/plans';
import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { notifyAgentInviteAccepted } from '@/lib/notifications';
import { normalizeAgentPermissions } from '@/lib/agent-permissions';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authResult = await withAuth(request, ['agent']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const { id } = await params;

    const invite = await prisma.agentInvite.findUnique({
      where: { id },
      include: { sender: true },
    });

    if (!invite || invite.status !== 'pending') {
      return NextResponse.json({ error: 'Invite not found or already processed' }, { status: 404 });
    }

    if (invite.effectiveUntil && invite.effectiveUntil <= new Date()) {
      return NextResponse.json({ error: 'This invitation has expired' }, { status: 410 });
    }

    if (!invite.email || invite.email.toLowerCase() !== user.email.toLowerCase()) {
      return NextResponse.json({ error: 'FORBIDDEN: Invite email does not match your account' }, { status: 403 });
    }

    let listingIds: string[] = Array.isArray(invite.listingIds)
      ? invite.listingIds.filter((lid): lid is string => typeof lid === 'string')
      : [];
    let propertyIds: string[] = Array.isArray(invite.propertyIds)
      ? invite.propertyIds.filter((propertyId): propertyId is string => typeof propertyId === 'string')
      : [];

    if ((invite.scope || 'specific') === 'all') {
      const allListings = await prisma.listing.findMany({
        where: { ownerId: invite.landlordId },
        select: { id: true },
      });
      listingIds = allListings.map((l) => l.id);
      const allProperties = await prisma.property.findMany({ where: { ownerId: invite.landlordId }, select: { id: true } });
      propertyIds = allProperties.map((property) => property.id);
    }

    const requestedListingIds = listingIds.filter((listingId) => typeof listingId === 'string' && listingId.length > 0);
    const now = new Date();

    const result = await prisma.$transaction(async (tx) => {
      const ownedListings = await tx.listing.findMany({
        where: { id: { in: requestedListingIds }, ownerId: invite.landlordId },
        select: { id: true },
      });
      const ownedListingIds = ownedListings.map((listing) => listing.id);
      const ownedProperties = await tx.property.findMany({ where: { id: { in: propertyIds }, ownerId: invite.landlordId }, select: { id: true } });
      const ownedPropertyIds = ownedProperties.map((property) => property.id);
      const permissions = normalizeAgentPermissions(invite.permissions);
      const unitIds = Array.isArray(invite.unitIds)
        ? invite.unitIds.filter((value): value is string => typeof value === 'string')
        : [];

      for (const listingId of ownedListingIds) {
        await tx.agentAssignment.upsert({
          where: { agentId_listingId: { agentId: user.id, listingId } },
          create: {
            inviteId: invite.id,
            agentId: user.id,
            listingId,
            permissions,
            scope: invite.scope || 'specific',
            status: 'active',
            unitIds,
            effectiveFrom: invite.effectiveFrom,
            effectiveUntil: invite.effectiveUntil,
            acceptedAt: now,
            commissionTerms: invite.commissionTerms ?? {},
          },
          update: {
            inviteId: invite.id,
            permissions,
            scope: invite.scope || 'specific',
            status: 'active',
            unitIds,
            effectiveFrom: invite.effectiveFrom,
            effectiveUntil: invite.effectiveUntil,
            acceptedAt: now,
            revokedAt: null,
            revokedBy: null,
            commissionTerms: invite.commissionTerms ?? {},
          },
        });
      }

      for (const propertyId of ownedPropertyIds) {
        await tx.agentPropertyAssignment.upsert({
          where: { agentId_propertyId: { agentId: user.id, propertyId } },
          create: {
            inviteId: invite.id,
            agentId: user.id,
            propertyId,
            permissions,
            scope: invite.scope || 'specific',
            status: 'active',
            unitIds,
            effectiveFrom: invite.effectiveFrom,
            effectiveUntil: invite.effectiveUntil,
            acceptedAt: now,
            commissionTerms: invite.commissionTerms ?? {},
          },
          update: {
            inviteId: invite.id,
            permissions,
            scope: invite.scope || 'specific',
            status: 'active',
            unitIds,
            effectiveFrom: invite.effectiveFrom,
            effectiveUntil: invite.effectiveUntil,
            acceptedAt: now,
            revokedAt: null,
            revokedBy: null,
            commissionTerms: invite.commissionTerms ?? {},
          },
        });
      }

      if (ownedListingIds.length > 0) {
        await tx.conversation.updateMany({
          where: { listingId: { in: ownedListingIds }, agentId: null },
          data: { agentId: user.id },
        });
      }

      const org = await tx.organisation.findFirst({ where: { ownerId: invite.landlordId }, select: { id: true } });
      if (org?.id) {
        await tx.orgMember.upsert({
          where: { orgId_userId: { orgId: org.id, userId: user.id } },
          create: { orgId: org.id, userId: user.id, email: user.email, role: 'manager', status: 'active', joinedAt: now },
          update: { status: 'active', joinedAt: now },
        });
      }

      const updated = await tx.agentInvite.update({
        where: { id },
        data: { status: 'accepted', agentId: user.id, acceptedAt: now },
        include: {
          sender: { select: { id: true, fullName: true, email: true } },
          recipient: { select: { id: true, fullName: true, email: true } },
        },
      });
      return { updated, ownedListingIds };
    });

    const { updated, ownedListingIds: safeListingIds } = result;

    try {
      await notifyAgentInviteAccepted({
        landlordId: invite.landlordId,
        agentId: user.id,
        inviteId: invite.id,
        listingIds: safeListingIds,
      });
    } catch {
      // non-blocking notification failure
    }

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    const limitResponse = quotaError(error);
    if (limitResponse) return limitResponse;
    console.error('Agent invite accept error:', error);
    const message = error instanceof Error ? error.message : 'Internal server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
