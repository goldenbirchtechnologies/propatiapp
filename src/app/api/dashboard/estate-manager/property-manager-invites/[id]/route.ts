import { quotaError } from '@/lib/plans';
import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { organisationInvitation, invitationLanguage } from '@/i18n/communication';
import { sendEmail } from '@/lib/email';
import { getAppUrl } from '@/lib/urls';
import { z } from 'zod';

const actionSchema = z.object({ action: z.enum(['revoke', 'resend']) });

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const authResult = await withAuth(request, ['estate_manager', 'admin']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;
  const { id } = await params;

  try {
    const { action } = actionSchema.parse(await request.json());
    const member = await prisma.orgMember.findUnique({ where: { id }, include: { org: { select: { id: true, name: true, ownerId: true } } } });
    if (!member || member.role !== 'manager') return NextResponse.json({ error: 'Invitation not found' }, { status: 404 });
    if (user.role !== 'admin' && member.org.ownerId !== user.id) {
      return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    }

    if (action === 'revoke') {
      if (member.invitationStatus !== 'pending' || member.status !== 'pending') return NextResponse.json({ error: 'Only pending invitations can be revoked.' }, { status: 409 });
      const revoked = await prisma.orgMember.update({ where: { id, orgId: member.orgId, status: 'pending', AND: [{ inviteToken: member.inviteToken }], invitationStatus: member.invitationStatus }, data: { invitationStatus: 'revoked', invitationRevokedAt: new Date(), inviteToken: null }, select: { id: true, invitationStatus: true, invitationRevokedAt: true } });
      return NextResponse.json({ success: true, data: revoked });
    }

    if (member.invitationStatus === 'accepted' || member.status !== 'pending') {
      return NextResponse.json({ error: 'Only pending invitations can be resent.' }, { status: 409 });
    }

    const inviteToken = crypto.randomUUID();
    const resent = await prisma.orgMember.update({ where: { id, orgId: member.orgId, status: 'pending', AND: [{ inviteToken: member.inviteToken }], invitationStatus: member.invitationStatus }, data: { status: 'pending', invitationStatus: 'pending', invitationRevokedAt: null, invitationExpiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), inviteToken }, select: { id: true, email: true, invitationStatus: true, invitationExpiresAt: true } });
    if (resent.email) {
      const acceptUrl = `${getAppUrl()}/orgs/${member.orgId}/invite/accept?token=${inviteToken}`;
      await sendEmail({
        to: resent.email,
        ...await organisationInvitation(await invitationLanguage(resent.email), {
          kind: 'managerReminder', organisation: member.org.name,
          name: user.fullName, url: acceptUrl,
        }),
      });
    }
    return NextResponse.json({ success: true, data: resent });
  } catch (error) {
    if ((error as { code?: string })?.code === 'P2025') return NextResponse.json({ error: 'Invitation changed' }, { status: 409 });
    const limitResponse = quotaError(error);
    if (limitResponse) return limitResponse;
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Invalid invitation action' }, { status: 400 });
    console.error('Property manager invite action error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
