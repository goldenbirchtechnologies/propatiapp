import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { sendEmail } from '@/lib/email';
import { getAppUrl } from '@/lib/urls';
import { randomBytes } from 'crypto';
import { z } from 'zod';

const actionSchema = z.object({ action: z.enum(['revoke', 'resend']) });

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string; inviteId: string }> }) {
  const authResult = await withAuth(request, ['estate_manager', 'admin']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;
  const { id: orgId, inviteId } = await params;

  try {
    const { action } = actionSchema.parse(await request.json());
    const [org, invite] = await Promise.all([
      prisma.organisation.findUnique({ where: { id: orgId }, select: { id: true, name: true, ownerId: true } }),
      prisma.ownerInvite.findUnique({ where: { id: inviteId }, include: { listing: { select: { title: true } } } }),
    ]);
    if (!org || !invite || invite.orgId !== orgId) return NextResponse.json({ error: 'Invitation not found' }, { status: 404 });
    if (user.role !== 'admin' && org.ownerId !== user.id) {
      const membership = await prisma.orgMember.findUnique({ where: { orgId_userId: { orgId, userId: user.id } }, select: { role: true, status: true } });
      if (membership?.status !== 'active' || membership.role !== 'manager') return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    }
    if (action === 'revoke') {
      if (invite.status !== 'pending') return NextResponse.json({ error: 'Only pending invitations can be revoked.' }, { status: 409 });
      const revoked = await prisma.ownerInvite.update({ where: { id: inviteId }, data: { status: 'revoked', revokedAt: new Date() }, select: { id: true, status: true, revokedAt: true } });
      return NextResponse.json({ success: true, data: revoked });
    }
    if (invite.status !== 'pending') return NextResponse.json({ error: 'Only pending invitations can be resent.' }, { status: 409 });
    const token = randomBytes(32).toString('hex');
    const updated = await prisma.ownerInvite.update({ where: { id: inviteId }, data: { token }, select: { id: true, email: true, status: true } });
    const acceptUrl = `${getAppUrl()}/orgs/${orgId}/owner-invite/accept?token=${token}`;
    await sendEmail({ to: updated.email, subject: `Reminder: property ownership invitation from ${user.fullName}`, html: `<p>${user.fullName} sent you a reminder to review the ownership invitation for ${invite.listing.title}.</p><p><a href="${acceptUrl}">Review invitation</a></p>`, text: `Review your property ownership invitation: ${acceptUrl}` });
    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Invalid invitation action' }, { status: 400 });
    console.error('Owner invite action error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
