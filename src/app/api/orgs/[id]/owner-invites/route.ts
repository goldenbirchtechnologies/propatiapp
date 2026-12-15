import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { z } from 'zod';
import { randomBytes } from 'crypto';
import { organisationInvitation, invitationLanguage } from '@/i18n/communication';
import { sendEmail } from '@/lib/email';
import { getAppUrl } from '@/lib/urls';
import { normalizeInvitationPermissions } from '@/lib/estate-invitation-permissions';

const createOwnerInviteSchema = z.object({
  email: z.string().email('Invalid email address'),
  listingId: z.string().cuid('Invalid listing ID'),
  permissions: z.array(z.string()).min(1).optional(),
  message: z.string().trim().max(1000).optional(),
});

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authResult = await withAuth(request, ['estate_manager', 'admin']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const { id: orgId } = await params;

    // Verify the estate manager owns this org or is a member
    const org = await prisma.organisation.findUnique({
      where: { id: orgId },
      select: { ownerId: true, name: true },
    });

    if (!org) {
      return NextResponse.json({ error: 'Organization not found' }, { status: 404 });
    }

    const membership = await prisma.orgMember.findUnique({
      where: { orgId_userId: { orgId, userId: user.id } },
      select: { role: true, status: true },
    });

    const isOwner = org.ownerId === user.id;
    if (!isOwner && (!membership || membership.status !== 'active')) {
      return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    }

    const searchParams = request.nextUrl.searchParams;
    const status = searchParams.get('status');

    const where: { orgId: string; status?: 'pending' | 'accepted' | 'revoked' } = { orgId };
    if (status) where.status = status as 'pending' | 'accepted' | 'revoked';

    const invites = await prisma.ownerInvite.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        listingId: true,
        email: true,
        status: true,
        estateManager: { select: { id: true, fullName: true, email: true } },
        owner: { select: { id: true, fullName: true, email: true } },
        permissions: true,
        message: true,
        createdAt: true,
        acceptedAt: true,
      },
    });

    return NextResponse.json({ success: true, data: invites, orgName: org.name });
  } catch (error) {
    console.error('Owner invites GET error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authResult = await withAuth(request, ['estate_manager', 'admin']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const { id: orgId } = await params;
    const body = await request.json();
    const validated = createOwnerInviteSchema.parse(body);

    // Verify the estate manager owns this org or is a manager member
    const org = await prisma.organisation.findUnique({
      where: { id: orgId },
      select: { ownerId: true, name: true },
    });

    if (!org) {
      return NextResponse.json({ error: 'Organization not found' }, { status: 404 });
    }

    const membership = await prisma.orgMember.findUnique({
      where: { orgId_userId: { orgId, userId: user.id } },
      select: { role: true, status: true },
    });

    const isOwner = org.ownerId === user.id;
    if (!isOwner && (!membership || membership.status !== 'active' || membership.role !== 'manager')) {
      return NextResponse.json({ error: 'FORBIDDEN: Insufficient role' }, { status: 403 });
    }

    // Verify the listing belongs to the org
    const orgListing = await prisma.orgListing.findUnique({
      where: { orgId_listingId: { orgId, listingId: validated.listingId } },
      select: { listing: { select: { title: true, ownerId: true } } },
    });

    if (!orgListing) {
      return NextResponse.json({ error: 'Listing does not belong to this organization' }, { status: 400 });
    }

    const permissions = normalizeInvitationPermissions(validated.permissions ?? [], 'owner');

    // Check if invite already exists (pending or accepted)
    const existingInvite = await prisma.ownerInvite.findFirst({
      where: {
        orgId,
        listingId: validated.listingId,
        email: validated.email.toLowerCase(),
      },
      select: { status: true },
    });

    if (existingInvite && existingInvite.status === 'accepted') {
      return NextResponse.json({ error: 'This property has already been claimed by an owner' }, { status: 409 });
    }

    // Do not silently replace a pending invitation. Resending should be an
    // explicit action so the recipient never receives two competing links.
    if (existingInvite && existingInvite.status === 'pending') {
      return NextResponse.json({ error: 'An ownership invitation is already pending for this property and email address.' }, { status: 409 });
    }

    const token = randomBytes(32).toString('hex');

    const invite = await prisma.ownerInvite.create({
      data: {
        orgId,
        listingId: validated.listingId,
        estateManagerId: user.id,
        email: validated.email.toLowerCase(),
        token,
        permissions,
        message: validated.message || null,
      },
      select: {
        id: true,
        token: true,
        email: true,
        status: true,
        createdAt: true,
      },
    });

    const acceptUrl = `${getAppUrl()}/orgs/${orgId}/owner-invite/accept?token=${token}`;

    try {
      await sendEmail({
        to: validated.email,
        ...await organisationInvitation(await invitationLanguage(validated.email), {
          kind: 'ownership', property: orgListing.listing.title, message: validated.message,
          name: user.fullName, url: acceptUrl,
        }),
      });
    } catch (emailError) {
      console.error('Failed to send owner invite email:', emailError);
    }

    return NextResponse.json({
      success: true,
      data: { id: invite.id, email: invite.email, status: invite.status, createdAt: invite.createdAt },
    }, { status: 201 });
  } catch (error) {
    console.error('Owner invite POST error:', error);
    if (error instanceof Error && error.name === 'ZodError') {
      return NextResponse.json({ error: 'Invalid request body', details: error }, { status: 400 });
    }
    const message = error instanceof Error ? error.message : 'Internal server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
