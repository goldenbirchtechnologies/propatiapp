import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { z } from 'zod';
import { sendEmail } from '@/lib/email';
import { getAppUrl } from '@/lib/urls';
import { MANAGER_PERMISSION_GROUPS, normalizeInvitationPermissions } from '@/lib/estate-invitation-permissions';

const propertyManagerInviteSchema = z.object({
  email: z.string().email('Invalid email address'),
  permissions: z.array(z.string()).min(1, 'Select at least one permission'),
  scope: z.enum(['current', 'selected', 'future']).default('current'),
  propertyIds: z.array(z.string().cuid()).default([]),
  includeFutureProperties: z.boolean().default(false),
  message: z.string().trim().max(1000, 'Message must be 1,000 characters or fewer').optional(),
});

const INVITE_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;

function escapeHtml(value: string) {
  return value.replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[character] || character);
}

async function getActiveOrgForUser(userId: string, orgId: string | null) {
  return prisma.organisation.findFirst({
    where: { id: orgId ?? undefined, OR: [{ ownerId: userId }, { members: { some: { userId, status: 'active' } } }] },
    select: { id: true, name: true, maxSeats: true, ownerId: true },
    orderBy: { createdAt: 'asc' },
  });
}

async function canManageOrg(orgId: string, userId: string, role: string) {
  if (role === 'admin') return true;
  const org = await prisma.organisation.findUnique({ where: { id: orgId }, select: { ownerId: true } });
  if (!org) return false;
  if (org.ownerId === userId) return true;
  const membership = await prisma.orgMember.findUnique({ where: { orgId_userId: { orgId, userId } }, select: { role: true, status: true } });
  return membership?.status === 'active' && membership.role === 'manager';
}

function invitationEmail({ managerName, organisationName, acceptUrl, message }: { managerName: string; organisationName: string; acceptUrl: string; message?: string }) {
  const safeName = escapeHtml(managerName);
  const safeOrganisation = escapeHtml(organisationName);
  const safeMessage = message ? `<blockquote style="margin:20px 0;padding:12px 16px;border-left:3px solid #10b981;color:#475569">${escapeHtml(message)}</blockquote>` : '';
  return {
    subject: `Invitation to join ${organisationName} on PropatiBox`,
    html: `<div style="font-family:Inter,system-ui,sans-serif;max-width:600px;margin:0 auto;color:#17211d"><p style="color:#087a59;font-weight:700">PropatiBox</p><h1 style="font-size:28px;line-height:1.15">You’re invited to join ${safeOrganisation}</h1><p>${safeName} invited you to join the estate management workspace as a property manager.</p>${safeMessage}<p>Review your access and accept the invitation to continue.</p><a href="${acceptUrl}" style="display:inline-block;background:#087a59;color:#fff;padding:12px 18px;border-radius:8px;text-decoration:none;font-weight:700">Review invitation</a><p style="margin-top:24px;color:#64748b;font-size:13px">This invitation expires in 30 days. If you were not expecting it, you can ignore this email.</p></div>`,
    text: `You’re invited to join ${organisationName} on PropatiBox.\n\n${managerName} invited you to join as a property manager.${message ? `\n\nMessage:\n${message}` : ''}\n\nReview your invitation: ${acceptUrl}\n\nThis invitation expires in 30 days.`,
  };
}

export async function GET(request: NextRequest) {
  const authResult = await withAuth(request, ['estate_manager', 'admin']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const activeOrg = await getActiveOrgForUser(user.id, request.nextUrl.searchParams.get('orgId'));
    if (!activeOrg || !(await canManageOrg(activeOrg.id, user.id, user.role))) return NextResponse.json({ error: 'Organization not found' }, { status: 404 });

    const email = request.nextUrl.searchParams.get('email')?.trim().toLowerCase();
    if (email) {
      const existingUser = await prisma.user.findUnique({ where: { email }, select: { id: true } });
      const member = await prisma.orgMember.findFirst({
        where: { orgId: activeOrg.id, OR: [{ email }, ...(existingUser ? [{ userId: existingUser.id }] : [])] },
        select: { status: true, invitationStatus: true, invitationExpiresAt: true },
      });
      const isExpired = Boolean(member?.invitationExpiresAt && member.invitationExpiresAt < new Date() && member.invitationStatus === 'pending');
      return NextResponse.json({ success: true, data: { status: isExpired ? 'expired' : member?.status === 'active' ? 'active' : member?.invitationStatus === 'pending' ? 'pending' : existingUser ? 'registered' : 'available', registered: Boolean(existingUser) } });
    }

    const invitees = await prisma.orgMember.findMany({
      where: { orgId: activeOrg.id, role: 'manager', invitationStatus: { in: ['pending', 'accepted', 'expired', 'revoked'] } },
      select: { id: true, email: true, status: true, invitationStatus: true, invitationExpiresAt: true, permissions: true, scope: true, propertyIds: true, includeFutureProperties: true, invitedBy: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    });
    return NextResponse.json({ success: true, data: invitees, orgName: activeOrg.name, orgId: activeOrg.id });
  } catch (error) {
    console.error('Property manager invites GET error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const authResult = await withAuth(request, ['estate_manager', 'admin']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const validated = propertyManagerInviteSchema.parse(await request.json());
    const email = validated.email.trim().toLowerCase();
    const permissions = normalizeInvitationPermissions(validated.permissions, 'manager');
    if (!permissions.length || permissions.some((permission) => !MANAGER_PERMISSION_GROUPS.some((group) => group.permissions.some((item) => item.id === permission)))) return NextResponse.json({ error: 'One or more permissions are not valid for a property manager' }, { status: 400 });

    const activeOrg = await getActiveOrgForUser(user.id, request.nextUrl.searchParams.get('orgId'));
    if (!activeOrg || !(await canManageOrg(activeOrg.id, user.id, user.role))) return NextResponse.json({ error: 'FORBIDDEN: You cannot invite members to this organization' }, { status: 403 });

    const activeMembersCount = await prisma.orgMember.count({ where: { orgId: activeOrg.id, status: 'active' } });
    if (activeOrg.maxSeats > 0 && activeMembersCount >= activeOrg.maxSeats) return NextResponse.json({ error: 'Seat limit reached. Upgrade plan to add more members.' }, { status: 400 });

    const existingUser = await prisma.user.findUnique({ where: { email }, select: { id: true, fullName: true, email: true, avatarUrl: true } });
    const existingMember = await prisma.orgMember.findFirst({ where: { orgId: activeOrg.id, OR: [{ email }, ...(existingUser ? [{ userId: existingUser.id }] : [])] } });
    if (existingMember?.status === 'active' && existingMember.invitationStatus !== 'revoked') return NextResponse.json({ error: 'This person is already an active member of the workspace.' }, { status: 409 });
    if (existingMember?.invitationStatus === 'pending' && existingMember.status === 'pending' && (!existingMember.invitationExpiresAt || existingMember.invitationExpiresAt > new Date())) return NextResponse.json({ error: 'An invitation is already pending for this email address.' }, { status: 409 });

    const requestedPropertyIds = [...new Set(validated.propertyIds)];
    const currentProperties = await prisma.orgListing.findMany({ where: { orgId: activeOrg.id }, select: { listingId: true } });
    const currentPropertyIds = currentProperties.map((item) => item.listingId);
    const propertyIds = validated.scope === 'selected' ? requestedPropertyIds : currentPropertyIds;
    if (validated.scope === 'selected') {
      if (!requestedPropertyIds.length) return NextResponse.json({ error: 'Select at least one property for a selected-property invite.' }, { status: 400 });
      const validSelected = await prisma.orgListing.count({ where: { orgId: activeOrg.id, listingId: { in: requestedPropertyIds } } });
      if (validSelected !== requestedPropertyIds.length) return NextResponse.json({ error: 'One or more selected properties are not in this portfolio.' }, { status: 400 });
    }

    const invitationExpiresAt = new Date(Date.now() + INVITE_LIFETIME_MS);
    const memberData = {
      orgId: activeOrg.id,
      userId: existingUser?.id,
      email,
      role: 'manager' as const,
      status: 'pending' as const,
      invitedBy: user.id,
      inviteToken: crypto.randomUUID(),
      permissions,
      scope: validated.scope,
      propertyIds,
      includeFutureProperties: validated.scope === 'future' || validated.includeFutureProperties,
      invitationMessage: validated.message || null,
      invitationStatus: 'pending',
      invitationExpiresAt,
      invitationRevokedAt: null,
      joinedAt: null,
    };

    const member = existingMember
      ? await prisma.orgMember.update({ where: { id: existingMember.id }, data: memberData, include: { user: { select: { id: true, fullName: true, email: true, avatarUrl: true } } } })
      : await prisma.orgMember.create({ data: memberData, include: { user: { select: { id: true, fullName: true, email: true, avatarUrl: true } } } });

    const acceptUrl = `${getAppUrl()}/orgs/${activeOrg.id}/invite/accept?token=${member.inviteToken}`;
    try {
      const emailContent = invitationEmail({ managerName: user.fullName, organisationName: activeOrg.name, acceptUrl, message: validated.message });
      await sendEmail({ to: email, subject: emailContent.subject, html: emailContent.html, text: emailContent.text });
    } catch (error) {
      console.error('Failed to send property manager invitation email:', error);
    }

    return NextResponse.json({ success: true, data: { ...member, inviteToken: undefined }, permissions, scope: validated.scope, propertyIds }, { status: 201 });
  } catch (error) {
    console.error('Property manager invite POST error:', error);
    if (error instanceof z.ZodError) return NextResponse.json({ error: error.issues[0]?.message || 'Invalid request body' }, { status: 400 });
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
