import { canManageTeam, resolveWorkspaceContext } from '@/lib/workspace-context';
import { quotaError } from '@/lib/plans';
import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { paginationSchema, inviteOrgMemberSchema } from '@/lib/validators';
import { prisma } from '@/lib/prisma';
import { getOrganisationPlanLimits } from '@/lib/org-property-access';
import { z } from 'zod';
import { organisationInvitation } from '@/i18n/communication';
import { sendEmail } from '@/lib/email';
import { getAppUrl } from '@/lib/urls';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authResult = await withAuth(request, ['estate_manager', 'landlord', 'admin']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  const { id } = await params;

  try {
    const access = await resolveWorkspaceContext(user, id);
    if (access.allowed && !canManageTeam(access)) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });

    const searchParams = request.nextUrl.searchParams;
    const paramsObj = Object.fromEntries(searchParams.entries());
    const { page, limit, sort, order, ...filters } = paginationSchema.extend({
      status: z.enum(['pending', 'active', 'removed']).optional(),
      role: z.enum(['manager', 'accountant', 'maintenance', 'owner_view']).optional(),
    }).parse(paramsObj);

    const skip = (page - 1) * limit;
    const take = limit;

    const where: Record<string, unknown> = { orgId: id };
    if (filters.status) where.status = filters.status;
    if (filters.role) where.role = filters.role;

    let orderBy: Record<string, string> = { createdAt: 'desc' };
    if (sort) {
      const sortField = sort.replace(/^[-+]/, '');
      const sortOrder = sort.startsWith('-') ? 'desc' : 'asc';
      orderBy = { [sortField]: sortOrder };
    }

    const [members, total] = await Promise.all([
      prisma.orgMember.findMany({
        where,
        orderBy,
        skip,
        take,
        include: {
          user: {
            select: { id: true, fullName: true, email: true, avatarUrl: true, role: true },
          },
        },
      }),
      prisma.orgMember.count({ where }),
    ]);

    return NextResponse.json({
      success: true,
      data: members.map(member => ({ ...member, inviteToken: undefined })),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) {
    console.error('Org Members GET error:', error);
    if (error instanceof Error && error.name === 'ZodError') {
      return NextResponse.json({ error: 'Invalid query parameters', details: error }, { status: 400 });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authResult = await withAuth(request, ['estate_manager', 'landlord', 'admin']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  const { id } = await params;

  try {
    const access = await resolveWorkspaceContext(user, id);
    if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
    if (!canManageTeam(access)) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    const { org } = access;
    const isOwner = access.access === 'owner';

    // Check seat limit
    const activeMembersCount = await prisma.orgMember.count({
      where: { orgId: id, status: 'active' },
    });

    const limits = await getOrganisationPlanLimits(org.ownerId);
    const maxSeats = limits?.maxSeats ?? 0;
    if (maxSeats > 0 && activeMembersCount >= maxSeats) {
      return NextResponse.json({ error: 'Seat limit reached. Upgrade plan to add more members.' }, { status: 400 });
    }

    const body = await request.json();
    const validated = inviteOrgMemberSchema.parse({ ...body, orgId: id });

    if (!isOwner && ['manager', 'accountant'].includes(validated.role)) {
      return NextResponse.json({ error: 'Only the owner can invite managers or accountants.' }, { status: 403 });
    }
    // Check if user already exists and is a member
    const existingUser = await prisma.user.findUnique({ where: { email: validated.email } });

    if (existingUser) {
      const existingMember = await prisma.orgMember.findUnique({
        where: { orgId_userId: { orgId: id, userId: existingUser.id } },
      });

      if (existingMember) {
        if (existingMember.status === 'active') {
          return NextResponse.json({ error: 'User is already an active member' }, { status: 400 });
        }
        if (existingMember.status === 'pending') {
          return NextResponse.json({ error: 'Invite already pending for this user' }, { status: 400 });
        }
        // Reactivate removed member
        const updated = await prisma.orgMember.update({
          where: { id: existingMember.id },
          data: {
            role: validated.role, email: validated.email,
            permissions: [], scope: validated.role === 'accountant' ? 'current' : 'selected', propertyIds: [], includeFutureProperties: false,
            invitationRevokedAt: null, invitationStatus: 'pending', invitationMessage: null,
            invitationExpiresAt: new Date(Date.now() + 30 * 86400000),
            status: 'pending',
            invitedBy: user.id,
            inviteToken: crypto.randomUUID(),
            joinedAt: null,
          },
          include: { user: { select: { id: true, fullName: true, email: true, avatarUrl: true } } },
        });

        const reactAcceptUrl = `${getAppUrl()}/orgs/${id}/invite/accept?token=${updated.inviteToken}`;
        try {
          await sendEmail({
            to: existingUser.email,
            ...await organisationInvitation(existingUser.preferredLanguage, {
              kind: 'rejoin', name: user.fullName, organisation: org.name, url: reactAcceptUrl,
            }),
          });
        } catch (error) {
          console.error('Failed to send reactivation invitation email:', error);
        }

        return NextResponse.json({ success: true, data: { ...updated, inviteToken: undefined } }, { status: 201 });
      }
    }

    // Create invite
    const member = await prisma.orgMember.create({
      data: {
        orgId: id,
        userId: existingUser?.id,
        email: validated.email,
        role: validated.role,
        status: 'pending',
        invitedBy: user.id,
        inviteToken: crypto.randomUUID(), invitationExpiresAt: new Date(Date.now() + 30 * 86400000),
      },
      include: {
        user: { select: { id: true, fullName: true, email: true, avatarUrl: true } },
      },
    });

    const acceptUrl = `${getAppUrl()}/orgs/${id}/invite/accept?token=${member.inviteToken}`;
    try {
      await sendEmail({
        to: validated.email,
        ...await organisationInvitation(existingUser?.preferredLanguage, {
          kind: 'join', name: user.fullName, organisation: org.name, url: acceptUrl,
        }),
      });
    } catch (error) {
      console.error('Failed to send invitation email:', error);
    }

    return NextResponse.json({ success: true, data: { ...member, inviteToken: undefined } }, { status: 201 });
  } catch (error) {
    const limitResponse = quotaError(error);
    if (limitResponse) return limitResponse;
    console.error('Org Members POST error:', error);
    if (error instanceof Error && error.name === 'ZodError') {
      return NextResponse.json({ error: 'Invalid request body', details: error }, { status: 400 });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
