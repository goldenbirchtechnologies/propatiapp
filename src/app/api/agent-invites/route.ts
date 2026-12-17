import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { z } from 'zod';
import { randomBytes } from 'crypto';
import { Prisma } from '@prisma/client';
import { sendAgentInviteEmail } from '@/lib/email';
import { notifyAgentInviteSent } from '@/lib/notifications';
import { normalizeAgentPermissions } from '@/lib/agent-permissions';
import { requireFeature } from '@/lib/entitlements';

const createAgentInviteSchema = z.object({
  email: z.string().email(),
  permissions: z.array(z.string()).optional(),
  scope: z.enum(['all', 'specific']).optional(),
  listingIds: z.array(z.string()).optional(),
  propertyIds: z.array(z.string()).optional(),
  unitIds: z.array(z.string()).optional(),
  effectiveFrom: z.coerce.date().nullable().optional(),
  effectiveUntil: z.coerce.date().nullable().optional(),
  commissionTerms: z.record(z.unknown()).optional(),
  message: z.string().optional(),
}).superRefine((value, ctx) => {
  if (value.effectiveFrom && value.effectiveUntil && value.effectiveUntil <= value.effectiveFrom) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['effectiveUntil'], message: 'Expiry must be after the start date' });
  }
});

export async function GET(request: NextRequest) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const searchParams = request.nextUrl.searchParams;
    const page = Number(searchParams.get('page')) || 1;
    const limit = Number(searchParams.get('limit')) || 20;
    const skip = (page - 1) * limit;

    if (user.role === 'landlord' || user.role === 'admin') {
      if (user.role === 'landlord') {
        const denied = await requireFeature(user.id, 'landlord.delegated_management');
        if (denied) return denied;
      }
      const [invites, total] = await Promise.all([
        prisma.agentInvite.findMany({
          where: { landlordId: user.id },
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
          include: {
            recipient: { select: { id: true, fullName: true, email: true, role: true } },
          },
        }),
        prisma.agentInvite.count({ where: { landlordId: user.id } }),
      ]);

      return NextResponse.json({
        success: true,
        data: invites,
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit), hasNext: page * limit < total, hasPrev: page > 1 },
      });
    }

    if (user.role === 'agent') {
      const [invites, total] = await Promise.all([
        prisma.agentInvite.findMany({
          where: { email: user.email, status: 'pending' },
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
          include: {
            sender: { select: { id: true, fullName: true, email: true } },
          },
        }),
        prisma.agentInvite.count({ where: { email: user.email, status: 'pending' } }),
      ]);

      return NextResponse.json({
        success: true,
        data: invites,
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit), hasNext: page * limit < total, hasPrev: page > 1 },
      });
    }

    return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
  } catch (error) {
    console.error('Agent invites GET error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const authResult = await withAuth(request, ['landlord', 'admin']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const denied = await requireFeature(user.id, 'landlord.delegated_management');
    if (denied) return denied;
    const body = await request.json();
    const validated = createAgentInviteSchema.parse(body);
    const permissions = normalizeAgentPermissions(validated.permissions ?? []);

    // Server-side guard: only admins and landlords can grant manage_team permission
    // (non-admin agents cannot manage team permissions)
    if (permissions.includes('manage_team') && user.role !== 'admin' && user.role !== 'landlord') {
      return NextResponse.json(
        { error: 'Only admins and landlords can grant manage_team permission' },
        { status: 403 }
      );
    }

    const token = randomBytes(16).toString('hex');
    const requestedListingIds = [...new Set(validated.listingIds || [])];
    const requestedPropertyIds = [...new Set(validated.propertyIds || [])];
    const ownedListings = validated.scope === 'all' || requestedListingIds.length === 0
      ? []
      : await prisma.listing.findMany({
          where: { ownerId: user.id, id: { in: requestedListingIds } },
          select: { id: true },
        });
    const listingIds = ownedListings.map((listing) => listing.id);
    const ownedProperties = validated.scope === 'all' || requestedPropertyIds.length === 0
      ? []
      : await prisma.property.findMany({ where: { ownerId: user.id, id: { in: requestedPropertyIds } }, select: { id: true } });
    const propertyIds = ownedProperties.map((property) => property.id);

    if (validated.scope === 'specific' && requestedListingIds.length > 0 && listingIds.length !== requestedListingIds.length) {
      return NextResponse.json({ error: 'One or more selected properties no longer exist' }, { status: 400 });
    }
    if (validated.scope === 'specific' && requestedPropertyIds.length > 0 && propertyIds.length !== requestedPropertyIds.length) {
      return NextResponse.json({ error: 'One or more selected properties no longer exist' }, { status: 400 });
    }

    const invite = await prisma.agentInvite.create({
      data: {
        landlordId: user.id,
        email: validated.email.toLowerCase(),
        token,
        status: 'pending',
        permissions,
        scope: validated.scope || 'specific',
        listingIds,
        propertyIds,
        unitIds: validated.unitIds || [],
        effectiveFrom: validated.effectiveFrom || null,
        effectiveUntil: validated.effectiveUntil || null,
        commissionTerms: (validated.commissionTerms ?? {}) as Prisma.InputJsonValue,
        message: validated.message || null,
      },
      include: {
        sender: { select: { id: true, fullName: true, email: true } },
      },
    });

    const acceptUrl = `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/dashboard/agent/invites/accept?token=${token}`;
    await sendAgentInviteEmail({
      to: validated.email,
      landlordName: user.fullName,
      acceptUrl,
      message: validated.message,
    });

    await notifyAgentInviteSent({
      landlordId: user.id,
      agentEmail: validated.email,
      inviteId: invite.id,
    });

    return NextResponse.json({ success: true, data: invite }, { status: 201 });
  } catch (error) {
    console.error('Agent invites POST error:', error);
    if (error instanceof Error && error.name === 'ZodError') {
      return NextResponse.json({ error: 'Invalid request body', details: error }, { status: 400 });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
