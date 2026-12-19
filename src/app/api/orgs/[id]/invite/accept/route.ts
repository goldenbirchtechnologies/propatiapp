import { quotaError } from '@/lib/plans';
import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';

const INVITE_EXPIRY_CODE = 'INVITE_EXPIRED';

async function findInvite(orgId: string, token: string) {
  return prisma.orgMember.findFirst({
    where: { orgId, inviteToken: token, status: 'pending', invitationStatus: 'pending', invitationRevokedAt: null },
    include: {
      org: { select: { id: true, name: true } },
      user: { select: { id: true, fullName: true, email: true } },
    },
  });
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id: orgId } = await params;
  const token = request.nextUrl.searchParams.get('token');
  if (!token) return NextResponse.json({ error: 'Invitation token is required' }, { status: 400 });

  try {
    const invite = await findInvite(orgId, token);
    if (!invite) return NextResponse.json({ error: 'Invitation not found or already processed' }, { status: 404 });
    if (invite.invitationExpiresAt && invite.invitationExpiresAt <= new Date()) {
      await prisma.orgMember.updateMany({ where: { id: invite.id, orgId, inviteToken: token, status: 'pending', invitationRevokedAt: null }, data: { invitationStatus: 'expired' } });
      return NextResponse.json({ error: INVITE_EXPIRY_CODE, message: 'This invitation has expired. Ask the estate manager to send a new one.' }, { status: 410 });
    }

    return NextResponse.json({ success: true, data: { id: invite.id, email: invite.email, role: invite.role, organisationName: invite.org.name, permissions: invite.permissions, scope: invite.scope, propertyIds: invite.propertyIds, includeFutureProperties: invite.includeFutureProperties, message: invite.invitationMessage, expiresAt: invite.invitationExpiresAt } });
  } catch (error) {
    const limitResponse = quotaError(error);
    if (limitResponse) return limitResponse;
    console.error('Organization invitation GET error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id: orgId } = await params;
  const token = request.nextUrl.searchParams.get('token');
  if (!token) return NextResponse.json({ error: 'Invitation token is required' }, { status: 400 });
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const invite = await findInvite(orgId, token);
    if (!invite) return NextResponse.json({ error: 'Invitation not found or already processed' }, { status: 404 });
    if (invite.invitationExpiresAt && invite.invitationExpiresAt <= new Date()) {
      await prisma.orgMember.updateMany({ where: { id: invite.id, orgId, inviteToken: token, status: 'pending', invitationRevokedAt: null }, data: { invitationStatus: 'expired' } });
      return NextResponse.json({ error: INVITE_EXPIRY_CODE, message: 'This invitation has expired. Ask the estate manager to send a new one.' }, { status: 410 });
    }
    if ((!invite.userId && !invite.email) || (invite.userId && invite.userId !== user.id) ||
        (invite.email && invite.email.toLowerCase() !== user.email.toLowerCase())) return NextResponse.json({ error: 'FORBIDDEN: This invitation was sent to a different email address.' }, { status: 403 });

    const updated = await prisma.orgMember.update({
      where: {
        id: invite.id, orgId, inviteToken: token, status: 'pending', invitationStatus: 'pending',
        invitationRevokedAt: null, userId: invite.userId, email: invite.email,
        OR: [{ invitationExpiresAt: null }, { invitationExpiresAt: { gt: new Date() } }],
      },
      data: { userId: user.id, status: 'active', invitationStatus: 'accepted', inviteToken: null, joinedAt: new Date() },
      select: { id: true, orgId: true, role: true, status: true, invitationStatus: true, permissions: true, scope: true, propertyIds: true, includeFutureProperties: true },
    });
    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    const limitResponse = quotaError(error);
    if (limitResponse) return limitResponse;
    if (['P2025', 'P2002'].includes((error as { code?: string })?.code ?? '')) {
      return NextResponse.json({ error: 'Invitation changed or already processed' }, { status: 409 });
    }
    console.error('Organization invitation accept error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
