import { canManageTeam, resolveWorkspaceContext } from '@/lib/workspace-context';
import { quotaError } from '@/lib/plans';
import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { z } from 'zod';

const updateMemberSchema = z.object({
  role: z.enum(['manager', 'accountant', 'maintenance', 'owner_view']).optional(),
  status: z.enum(['active', 'removed']).optional(),
});

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; memberId: string }> }
) {
  const authResult = await withAuth(request, ['estate_manager', 'landlord', 'admin']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  const { id, memberId } = await params;

  try {
    const access = await resolveWorkspaceContext(user, id);
    if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
    if (!canManageTeam(access)) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    const { org } = access;
    const isOwner = access.access === 'owner';

    const targetMember = await prisma.orgMember.findUnique({
      where: { id: memberId },
      select: { id: true, orgId: true, userId: true, role: true, status: true, joinedAt: true },
    });

    if (!targetMember || targetMember.orgId !== id) {
      return NextResponse.json({ error: 'Member not found' }, { status: 404 });
    }

    // Cannot modify owner's membership
    if (targetMember.userId === org.ownerId) {
      return NextResponse.json({ error: 'Cannot modify owner membership' }, { status: 400 });
    }

    if (!isOwner && ['manager', 'accountant'].includes(targetMember.role)) {
      return NextResponse.json({ error: 'Only the owner can change manager or accountant access' }, { status: 403 });
    }

    const body = await request.json();
    const validated = updateMemberSchema.parse(body);

    if (!isOwner && validated.role && ['manager', 'accountant'].includes(validated.role)) {
      return NextResponse.json({ error: 'Only the owner can change manager or accountant access' }, { status: 403 });
    }

    if (validated.status === 'active' && targetMember.status !== 'active') {
      return NextResponse.json({ error: 'Send a new invitation to restore membership.' }, { status: 409 });
    }
    const updated = await prisma.orgMember.update({
      where: { id: memberId },
      data: {
        ...(validated.role && validated.role !== targetMember.role && {
          role: validated.role, permissions: [], propertyIds: [], scope: validated.role === 'accountant' ? 'current' : 'selected', includeFutureProperties: false,
        }),
        ...(validated.status && { status: validated.status }),
        ...(validated.status === 'removed' && { inviteToken: null, invitationRevokedAt: new Date(), invitationStatus: 'revoked' }),
      },
      include: {
        user: { select: { id: true, fullName: true, email: true, avatarUrl: true, role: true } },
      },
    });

    return NextResponse.json({ success: true, data: { ...updated, inviteToken: undefined } });
  } catch (error) {
    const limitResponse = quotaError(error);
    if (limitResponse) return limitResponse;
    console.error('Org Member PATCH error:', error);
    if (error instanceof Error && error.name === 'ZodError') {
      return NextResponse.json({ error: 'Invalid request body', details: error }, { status: 400 });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; memberId: string }> }
) {
  const authResult = await withAuth(request, ['estate_manager', 'landlord', 'admin']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  const { id, memberId } = await params;

  try {
    const access = await resolveWorkspaceContext(user, id);
    if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
    if (!canManageTeam(access)) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    const { org } = access;
    const isOwner = access.access === 'owner';

    const targetMember = await prisma.orgMember.findUnique({
      where: { id: memberId },
      select: { id: true, orgId: true, userId: true, role: true, status: true },
    });

    if (!targetMember || targetMember.orgId !== id) {
      return NextResponse.json({ error: 'Member not found' }, { status: 404 });
    }

    // Cannot remove owner
    if (targetMember.userId === org.ownerId) {
      return NextResponse.json({ error: 'Cannot remove owner' }, { status: 400 });
    }

    if (!isOwner && ['manager', 'accountant'].includes(targetMember.role)) {
      return NextResponse.json({ error: 'Only the owner can change manager or accountant access' }, { status: 403 });
    }

    // Soft delete - set status to removed
    await prisma.orgMember.update({
      where: { id: memberId },
      data: { status: 'removed', inviteToken: null, invitationRevokedAt: new Date(), invitationStatus: 'revoked' },
    });

    return NextResponse.json({ success: true, message: 'Member removed' });
  } catch (error) {
    const limitResponse = quotaError(error);
    if (limitResponse) return limitResponse;
    console.error('Org Member DELETE error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
